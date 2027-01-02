import { sql } from "./db";
import { isPlaceId, isPlaceKind, type MapPlace } from "./overpass";
import { indexedPlaceById, toMapPlace } from "./place-index";
import type { PlaceReview } from "./place-types";
import { asNumber, cleanText, validLatLng } from "./validate";

export type { PlaceReview };
export { placeKindLabel } from "./place-types";

export const REVIEW_TEXT_MAX = 200;
export const REVIEW_HIDE_AFTER = 3;
export const ON_SITE_METERS = 150;

function iso(value: string | Date) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function upsertPlaces(places: MapPlace[]) {
  for (const place of places) {
    await sql(
      `insert into places (id, kind, name, lat, lng, updated_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (id) do update set kind = excluded.kind, name = excluded.name, lat = excluded.lat, lng = excluded.lng, updated_at = now()`,
      [place.id, place.kind, place.name, place.lat, place.lng],
    );
  }
}

export async function listStoredPlacesInBounds(bounds: {
  south: number;
  west: number;
  north: number;
  east: number;
}): Promise<MapPlace[]> {
  const rows = await sql<{ id: string; kind: string; name: string; lat: number; lng: number }>(
    `select id, kind, name, lat, lng from places
     where lat >= $1 and lat <= $2 and lng >= $3 and lng <= $4
     order by updated_at desc
     limit 160`,
    [bounds.south, bounds.north, bounds.west, bounds.east],
  );
  return rows
    .filter((row) => isPlaceKind(row.kind))
    .map((row) => ({
      id: row.id,
      kind: row.kind as MapPlace["kind"],
      name: row.name,
      lat: Number(row.lat),
      lng: Number(row.lng),
    }));
}

export async function getPlace(id: string): Promise<MapPlace | null> {
  if (!isPlaceId(id)) return null;
  const rows = await sql<{ id: string; kind: string; name: string; lat: number; lng: number }>(
    `select id, kind, name, lat, lng from places where id = $1`,
    [id],
  );
  const row = rows[0];
  if (row && isPlaceKind(row.kind)) {
    return { id: row.id, kind: row.kind, name: row.name, lat: Number(row.lat), lng: Number(row.lng) };
  }
  const indexed = await indexedPlaceById(id);
  if (!indexed) return null;
  const place = toMapPlace(indexed);
  await upsertPlaces([place]);
  return place;
}

export function readPlaceInput(id: string, input: { kind?: unknown; name?: unknown; lat?: unknown; lng?: unknown }): MapPlace | null {
  if (!isPlaceId(id) || !isPlaceKind(input.kind)) return null;
  const name = cleanText(input.name, 2, 80);
  const lat = asNumber(input.lat);
  const lng = asNumber(input.lng);
  if (!name || lat == null || lng == null || !validLatLng(lat, lng)) return null;
  return { id, kind: input.kind, name, lat, lng };
}

export function readDayWindow(dayStartRaw: unknown, dayEndRaw: unknown) {
  if (typeof dayStartRaw !== "string" || typeof dayEndRaw !== "string") return null;
  const dayStart = new Date(dayStartRaw);
  const dayEnd = new Date(dayEndRaw);
  if (Number.isNaN(dayStart.getTime()) || Number.isNaN(dayEnd.getTime())) return null;
  const span = dayEnd.getTime() - dayStart.getTime();
  if (span < 20 * 60 * 60 * 1000 || span > 30 * 60 * 60 * 1000) return null;
  const now = Date.now();
  if (now < dayStart.getTime() - 60 * 60 * 1000 || now > dayEnd.getTime() + 60 * 60 * 1000) return null;
  return { dayStart: dayStart.toISOString(), dayEnd: dayEnd.toISOString() };
}

export async function listTodayReviews(placeId: string, dayStart: string, dayEnd: string): Promise<PlaceReview[]> {
  const rows = await sql<{
    id: string;
    place_id: string;
    author_name: string;
    stars: number;
    body: string;
    photo_url: string;
    on_site: boolean;
    created_at: string | Date;
  }>(
    `select r.id, r.place_id, u.display_name as author_name, r.stars, r.body, r.photo_url, r.on_site, r.created_at
     from place_reviews r
     join users u on u.id = r.user_id
     where r.place_id = $1
       and r.hidden = false
       and r.created_at >= $2
       and r.created_at < $3
     order by r.created_at desc`,
    [placeId, dayStart, dayEnd],
  );
  return rows.map((row) => ({
    id: row.id,
    placeId: row.place_id,
    authorName: row.author_name,
    stars: Number(row.stars),
    body: row.body,
    photoUrl: row.photo_url,
    onSite: Boolean(row.on_site),
    createdAt: iso(row.created_at),
  }));
}

export function reviewSummary(reviews: PlaceReview[]) {
  if (reviews.length === 0) return { average: null as number | null, count: 0 };
  const total = reviews.reduce((sum, review) => sum + review.stars, 0);
  return { average: Math.round((total / reviews.length) * 10) / 10, count: reviews.length };
}

export async function openReviewRequestId(placeId: string) {
  const rows = await sql<{ id: string }>(
    `select id from requests
     where place_id = $1 and status = 'open' and expires_at > now()
     order by created_at asc
     limit 1`,
    [placeId],
  );
  return rows[0]?.id ?? null;
}
