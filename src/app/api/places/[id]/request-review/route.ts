import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { withTransaction } from "@/lib/db";
import { newId } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { getRequest } from "@/lib/queries";
import { getPlace, openReviewRequestId, readPlaceInput, upsertPlaces } from "@/lib/places";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`review-request:${user.id}`, 8, 10 * 60_000)) return error("Too many requests, try again shortly", 429);

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  let place = await getPlace(id);
  if (!place) {
    const incoming = readPlaceInput(id, body ?? {});
    if (!incoming) return error("Not found", 404);
    await upsertPlaces([incoming]);
    place = incoming;
  }

  const existing = await openReviewRequestId(place.id);
  if (existing) {
    const item = await getRequest(existing);
    return withSessionCookie(json({ request: item, alreadyOpen: true }), cookie);
  }

  const requestId = newId("req");
  const prompt = "חוות דעת מהמקום";
  await withTransaction(async (query) => {
    await query(
      `insert into requests (
         id, requester_id, business_id, lat, lng, place_name, prompt, bounty_cents, request_type, media_kind, status, expires_at, heading_deg, spots_json, place_id, place_kind
       ) values ($1,$2,null,$3,$4,$5,$6,0,'free_photo','photo','open', now() + interval '24 hours', null, $7, $8, $9)`,
      [
        requestId,
        user.id,
        place.lat,
        place.lng,
        place.name,
        prompt,
        JSON.stringify([{ lat: place.lat, lng: place.lng, headingDeg: null }]),
        place.id,
        place.kind,
      ],
    );
  });

  await emitEvent("request", { id: requestId });
  const item = await getRequest(requestId);
  return withSessionCookie(json({ request: item }), cookie);
}
