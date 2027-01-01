import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { withTransaction } from "@/lib/db";
import { getRequest, listRequests } from "@/lib/queries";
import { asNumber, cleanText, newId, validLatLng } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { PAYMENTS_ENABLED, isFreeLaunchType, paymentsOffError } from "@/lib/config";
import { EXPIRY_OPTIONS, isRequestType, mediaKindFor, priceForType } from "@/lib/types";
import { normalizeHeading } from "@/lib/heading";
import { parseShotSpots } from "@/lib/spots";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const { user, cookie } = await resolveUser();
  const requests = await listRequests();
  return withSessionCookie(json({ me: user, requests }), cookie);
}

export async function POST(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`req:${user.id}`, 12, 60_000)) return error("Too many requests, try again shortly", 429);

  const body = await request.json().catch(() => null);
  const prompt = cleanText(body?.prompt, 8, 180);
  const placeName = cleanText(body?.placeName, 2, 80);
  const lat = asNumber(body?.lat);
  const lng = asNumber(body?.lng);
  const requestType = isRequestType(body?.requestType) ? body.requestType : null;
  const customCents = asNumber(body?.bountyCents);
  const expiryId = typeof body?.expiryId === "string" ? body.expiryId : "";
  const expiry = EXPIRY_OPTIONS.find((item) => item.id === expiryId);
  const headingRaw = body?.headingDeg ?? body?.directionDeg ?? body?.heading;
  const headingDeg = headingRaw == null || headingRaw === "" ? null : normalizeHeading(headingRaw);
  const parsedSpots = body?.spots == null && body?.markers == null ? null : parseShotSpots(body?.spots ?? body?.markers);
  const spots = parsedSpots ?? (
    lat != null && lng != null && validLatLng(lat, lng)
      ? [{ lat, lng, headingDeg }]
      : null
  );
  const bountyCents = requestType && spots ? priceForType(requestType, customCents, spots.length, PAYMENTS_ENABLED) : null;

  if (!prompt || !placeName || !spots) {
    return error("Add a place and a short description of what you want to see");
  }
  if ((body?.spots != null || body?.markers != null) && parsedSpots == null) {
    return error("Add between 1 and 8 valid shot spots");
  }
  if (!PAYMENTS_ENABLED && requestType && (!isFreeLaunchType(requestType) || (customCents != null && customCents > 0))) {
    return error(paymentsOffError());
  }
  if (!requestType || bountyCents == null) {
    return error("Choose a request type and a valid price");
  }
  if (!PAYMENTS_ENABLED && bountyCents > 0) {
    return error(paymentsOffError());
  }
  const mediaKind = mediaKindFor(requestType);
  if (!expiry) return error("Pick an expiration window");
  if (headingRaw != null && headingRaw !== "" && headingDeg == null && parsedSpots == null) {
    return error("Choose a camera direction from 0 to 359 degrees");
  }
  const primary = spots[0];

  const id = newId("req");
  try {
    await withTransaction(async (query) => {
      if (bountyCents > 0) {
        const wallet = await query<{ wallet_cents: number }>(
          `update users set wallet_cents = wallet_cents - $1
           where id = $2 and wallet_cents >= $1
           returning wallet_cents`,
          [bountyCents, user.id],
        );
        if (!wallet[0]) throw new Error("FUNDS");
      }
      await query(
        `insert into requests (
           id, requester_id, business_id, lat, lng, place_name, prompt, bounty_cents, request_type, media_kind, status, expires_at, heading_deg, spots_json
         ) values ($1,$2,null,$3,$4,$5,$6,$7,$8,$9,'open', now() + ($10 || ' milliseconds')::interval, $11, $12)`,
        [id, user.id, primary.lat, primary.lng, placeName, prompt, bountyCents, requestType, mediaKind, String(expiry.ms), primary.headingDeg, JSON.stringify(spots)],
      );
      if (bountyCents > 0) {
        await query(
          `insert into ledger (id, user_id, amount_cents, kind, request_id) values ($1,$2,$3,'hold',$4)`,
          [newId("led"), user.id, -bountyCents, id],
        );
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FUNDS") {
      return error("Not enough demo credits for that bounty");
    }
    throw err;
  }

  await emitEvent("request", { id });
  const created = await getRequest(id);
  const requests = await listRequests();
  return withSessionCookie(json({
    request: created,
    requests,
    me: { ...user, walletCents: PAYMENTS_ENABLED ? user.walletCents - bountyCents : user.walletCents },
  }), cookie);
}
