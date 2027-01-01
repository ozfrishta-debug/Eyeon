import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql, withTransaction } from "@/lib/db";
import { asNumber, cleanText, detectImageMime, haversineKm, newId, validLatLng } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import {
  ON_SITE_METERS,
  REVIEW_TEXT_MAX,
  getPlace,
  listTodayReviews,
  openReviewRequestId,
  readDayWindow,
  readPlaceInput,
  reviewSummary,
  upsertPlaces,
} from "@/lib/places";

export const dynamic = "force-dynamic";

const MAX_PHOTO_BYTES = 3_000_000;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { user, cookie } = await resolveUser();
  const { id } = await context.params;
  const url = new URL(request.url);
  const day = readDayWindow(url.searchParams.get("dayStart"), url.searchParams.get("dayEnd"));
  if (!day) return error("Provide the local day");

  let place = await getPlace(id);
  if (!place) {
    const incoming = readPlaceInput(id, {
      kind: url.searchParams.get("kind"),
      name: url.searchParams.get("name"),
      lat: url.searchParams.get("lat"),
      lng: url.searchParams.get("lng"),
    });
    if (!incoming) return error("Not found", 404);
    await upsertPlaces([incoming]);
    place = incoming;
  }

  const reviews = await listTodayReviews(place.id, day.dayStart, day.dayEnd);
  return withSessionCookie(
    json({
      place,
      ...reviewSummary(reviews),
      reviews,
      openRequestId: await openReviewRequestId(place.id),
      me: user.id,
    }),
    cookie,
  );
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`review:${user.id}`, 8, 10 * 60_000)) return error("Too many reviews, try again shortly", 429);

  const { id } = await context.params;
  const form = await request.formData().catch(() => null);
  const day = readDayWindow(form?.get("dayStart"), form?.get("dayEnd"));
  if (!day) return error("Provide the local day");

  let place = await getPlace(id);
  if (!place) {
    const incoming = readPlaceInput(id, {
      kind: form?.get("kind"),
      name: form?.get("name"),
      lat: form?.get("lat"),
      lng: form?.get("lng"),
    });
    if (!incoming) return error("Not found", 404);
    await upsertPlaces([incoming]);
    place = incoming;
  }

  const stars = asNumber(form?.get("stars"));
  if (stars == null || !Number.isInteger(stars) || stars < 1 || stars > 5) return error("Choose a rating from 1 to 5");
  const body = cleanText(form?.get("body"), 2, REVIEW_TEXT_MAX);
  if (!body) return error("Write a short review of up to 200 characters");

  const file = form?.get("photo");
  if (!(file instanceof File) || file.size <= 0) return error("Add a photo to the review");
  if (file.size > MAX_PHOTO_BYTES) return error("Photo must be under 3 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectImageMime(bytes);
  if (!mime) return error("Upload a JPEG, PNG, or WebP photo");

  const lat = asNumber(form?.get("reviewLat"));
  const lng = asNumber(form?.get("reviewLng"));
  let onSite = false;
  let storedLat: number | null = null;
  let storedLng: number | null = null;
  if (lat != null && lng != null && validLatLng(lat, lng)) {
    storedLat = Math.round(lat * 10000) / 10000;
    storedLng = Math.round(lng * 10000) / 10000;
    onSite = haversineKm(place.lat, place.lng, lat, lng) * 1000 <= ON_SITE_METERS;
  }

  const existing = await sql<{ id: string }>(
    `select id from place_reviews
     where place_id = $1 and user_id = $2 and created_at >= $3 and created_at < $4
     limit 1`,
    [place.id, user.id, day.dayStart, day.dayEnd],
  );
  if (existing[0]) return error("You already reviewed this place today");

  const photoId = newId("pho");
  const reviewId = newId("prv");
  const photoUrl = `/api/photos/${photoId}`;
  const placeId = place.id;

  await withTransaction(async (query) => {
    await query(`insert into photos (id, mime, bytes) values ($1, $2, $3)`, [photoId, mime, Buffer.from(bytes)]);
    await query(
      `insert into place_reviews (id, place_id, user_id, stars, body, photo_id, photo_url, lat, lng, on_site)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [reviewId, placeId, user.id, stars, body, photoId, photoUrl, storedLat, storedLng, onSite],
    );
    const open = await query<{ id: string }>(
      `select id from requests
       where place_id = $1 and status = 'open' and expires_at > now()
       order by created_at asc
       limit 1
       for update`,
      [placeId],
    );
    if (open[0]) {
      await query(
        `update requests
         set status = 'fulfilled',
             fulfilled_at = now(),
             photographer_id = $2,
             photo_id = $3,
             photo_url = $4,
             media_kind = 'photo',
             capture_lat = $5,
             capture_lng = $6,
             location_mode = $7,
             captured_at = now()
         where id = $1 and status = 'open'`,
        [open[0].id, user.id, photoId, photoUrl, storedLat, storedLng, onSite ? "gps" : "demo"],
      );
    }
  });

  await emitEvent("review", { id: reviewId, placeId });
  const reviews = await listTodayReviews(placeId, day.dayStart, day.dayEnd);
  return withSessionCookie(
    json({
      place,
      ...reviewSummary(reviews),
      reviews,
      openRequestId: await openReviewRequestId(placeId),
    }),
    cookie,
  );
}
