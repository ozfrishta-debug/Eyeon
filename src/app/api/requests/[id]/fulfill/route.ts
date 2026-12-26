import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql, withTransaction } from "@/lib/db";
import { getRequest } from "@/lib/queries";
import { asNumber, detectImageMime, detectVideoMime, haversineKm, newId, validLatLng } from "@/lib/validate";
import { emitEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

const MAX_PHOTO_BYTES = 3_000_000;
const MAX_VIDEO_BYTES = 12_000_000;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`fulfill:${user.id}`, 10, 60_000)) return error("Too many uploads, try again shortly", 429);

  const { id } = await context.params;
  if (!/^req_[a-zA-Z0-9_]+$/.test(id)) return error("Not found", 404);

  const current = await getRequest(id);
  if (!current) return error("Not found", 404);
  if (current.status !== "open") return error("This request is no longer open");
  if (current.requesterId === user.id) return error("You cannot fulfill your own request");

  const form = await request.formData().catch(() => null);
  const file = form?.get("media") ?? form?.get("photo");
  if (!(file instanceof File) || file.size <= 0) {
    return error(current.mediaKind === "video" ? "Add a live video to submit" : "Add a live photo to submit");
  }

  const wantsVideo = current.mediaKind === "video";
  const maxBytes = wantsVideo ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES;
  if (file.size > maxBytes) {
    return error(wantsVideo ? "Video must be under 12 MB" : "Photo must be under 3 MB");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = wantsVideo ? detectVideoMime(bytes) : detectImageMime(bytes);
  if (!mime) {
    return error(wantsVideo ? "Upload an MP4, WebM, or MOV video" : "Upload a JPEG, PNG, or WebP photo");
  }
  const mediaKind = mime.startsWith("video/") ? "video" : "photo";

  const lat = asNumber(form?.get("lat"));
  const lng = asNumber(form?.get("lng"));
  const requestedMode = form?.get("locationMode") === "gps" ? "gps" : "demo";
  const capturedAtRaw = typeof form?.get("capturedAt") === "string" ? String(form.get("capturedAt")) : "";
  const capturedAt = capturedAtRaw ? new Date(capturedAtRaw) : new Date();
  if (Number.isNaN(capturedAt.getTime())) return error("Capture time is invalid");

  let locationMode: "gps" | "demo" = "demo";
  let captureLat = current.lat;
  let captureLng = current.lng;
  if (lat != null && lng != null && validLatLng(lat, lng)) {
    captureLat = lat;
    captureLng = lng;
    const distance = haversineKm(current.lat, current.lng, lat, lng);
    locationMode = requestedMode === "gps" && distance <= 25 ? "gps" : "demo";
  }

  const photoId = newId("pho");
  const photoUrl = `/api/photos/${photoId}`;
  try {
    await withTransaction(async (query) => {
      const locked = await query<{ status: string; bounty_cents: number; requester_id: string }>(
        `select status, bounty_cents, requester_id from requests where id = $1 for update`,
        [id],
      );
      if (!locked[0] || locked[0].status !== "open") throw new Error("CLOSED");
      if (locked[0].requester_id === user.id) throw new Error("SELF");
      await query(`insert into photos (id, mime, bytes) values ($1, $2, $3)`, [photoId, mime, Buffer.from(bytes)]);
      const updated = await query(
        `update requests
         set status = 'fulfilled',
             fulfilled_at = now(),
             photographer_id = $2,
             photo_id = $3,
             photo_url = $4,
             media_kind = $5,
             capture_lat = $6,
             capture_lng = $7,
             location_mode = $8,
             captured_at = $9,
             review_stars = null,
             review_body = null
         where id = $1 and status = 'open'
         returning id`,
        [
          id,
          user.id,
          photoId,
          photoUrl,
          mediaKind,
          captureLat,
          captureLng,
          locationMode,
          capturedAt.toISOString(),
        ],
      );
      if (!updated[0]) throw new Error("CLOSED");
      if (locked[0].bounty_cents > 0) {
        await query(`update users set wallet_cents = wallet_cents + $1 where id = $2`, [
          locked[0].bounty_cents,
          user.id,
        ]);
        await query(
          `insert into ledger (id, user_id, amount_cents, kind, request_id) values ($1,$2,$3,'earn',$4)`,
          [newId("led"), user.id, locked[0].bounty_cents, id],
        );
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message === "CLOSED") return error("This request is no longer open");
    if (err instanceof Error && err.message === "SELF") return error("You cannot fulfill your own request");
    throw err;
  }

  await emitEvent("fulfill", { id });
  const item = await getRequest(id);
  const wallet = await sql<{ wallet_cents: number }>(`select wallet_cents from users where id = $1`, [user.id]);
  return withSessionCookie(
    json({ request: item, me: { ...user, walletCents: Number(wallet[0]?.wallet_cents ?? user.walletCents) } }),
    cookie,
  );
}
