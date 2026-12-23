import { json, error, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { asNumber, validLatLng } from "@/lib/validate";
import { isGeocodeLang, reversePlace, searchPlaces } from "@/lib/geocode";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`geo:${user.id}`, 60, 60_000)) return error("Search is cooling down", 429);

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const lat = asNumber(url.searchParams.get("lat"));
  const lng = asNumber(url.searchParams.get("lng"));
  const langParam = url.searchParams.get("lang");
  const lang = isGeocodeLang(langParam) ? langParam : "en";

  try {
    if (q) {
      if (q.length < 2 || q.length > 80) return error("Search for a place name");
      const results = await searchPlaces(q, lang);
      return withSessionCookie(json({ results }), cookie);
    }
    if (lat != null && lng != null && validLatLng(lat, lng)) {
      const place = await reversePlace(lat, lng, lang);
      return withSessionCookie(json(place), cookie);
    }
    return error("Provide a search or coordinates");
  } catch {
    if (q) return withSessionCookie(json({ results: [] }), cookie);
    if (lat != null && lng != null) {
      return withSessionCookie(json({ label: `${lat.toFixed(4)}, ${lng.toFixed(4)}`, city: "" }), cookie);
    }
    return error("Place search is unavailable right now", 502);
  }
}
