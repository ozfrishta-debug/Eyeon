import { json, error, rateLimit, assertMutationOrigin } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { loadHotels, parseHotelQuery, parseHotelSnapshot, persistHotel } from "@/lib/hotels";
import { emitEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const { user, cookie } = await resolveUser();
  const url = new URL(request.url);
  const query = parseHotelQuery(url.searchParams);
  const lang = url.searchParams.get("lang") === "he" ? "he" : "en";

  if (!rateLimit(`hotels:${user.id}`, 80, 60_000)) {
    const fallback = await loadHotels({
      south: 29.4,
      west: 34.2,
      north: 33.4,
      east: 35.9,
      zoom: 7,
      lang,
    }).catch(() => ({ hotels: [], zoomHint: true }));
    return withSessionCookie(json({ hotels: fallback.hotels, zoomHint: true }), cookie);
  }

  try {
    const result = await loadHotels(
      query ?? { south: -60, west: -180, north: 75, east: 180, zoom: 2, lang },
    );
    return withSessionCookie(json(result), cookie);
  } catch {
    const fallback = await loadHotels({
      south: query?.south ?? -60,
      west: query?.west ?? -180,
      north: query?.north ?? 75,
      east: query?.east ?? 180,
      zoom: 2,
      lang: query?.lang ?? lang,
    }).catch(() => ({ hotels: [], zoomHint: true }));
    return withSessionCookie(json({ hotels: fallback.hotels, zoomHint: true }), cookie);
  }
}

export async function POST(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`hotel-save:${user.id}`, 20, 60_000)) return error("Too many new places, try again shortly", 429);
  const body = await request.json().catch(() => null);
  const snapshot = parseHotelSnapshot(body?.hotel ?? body);
  if (!snapshot) return error("Not found", 404);
  const business = await persistHotel(snapshot, user.id);
  if (!business) return error("Not found", 404);
  await emitEvent("business", { id: business.id });
  return withSessionCookie(json({ business }), cookie);
}
