import { json, error, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { asNumber } from "@/lib/validate";
import { loadPlacesInBounds } from "@/lib/overpass";
import { listIndexedPlacesInBounds } from "@/lib/place-index";
import { listStoredPlacesInBounds, upsertPlaces } from "@/lib/places";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`places:${user.id}`, 40, 60_000)) return error("Too many place lookups, try again shortly", 429);

  const url = new URL(request.url);
  const south = asNumber(url.searchParams.get("south"));
  const west = asNumber(url.searchParams.get("west"));
  const north = asNumber(url.searchParams.get("north"));
  const east = asNumber(url.searchParams.get("east"));
  const zoom = asNumber(url.searchParams.get("zoom"));
  if (south == null || west == null || north == null || east == null || zoom == null) {
    return error("Provide the visible map area");
  }

  try {
    const indexed = await listIndexedPlacesInBounds({ south, west, north, east, zoom });
    const places = indexed ?? await loadPlacesInBounds({ south, west, north, east, zoom });
    if (places.length > 0) await upsertPlaces(places);
    return withSessionCookie(json({ places }), cookie);
  } catch {
    const stored = await listStoredPlacesInBounds({ south, west, north, east });
    if (stored.length > 0) return withSessionCookie(json({ places: stored }), cookie);
    return error("Could not load places right now", 502);
  }
}
