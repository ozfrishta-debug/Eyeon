import { json, error, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { asNumber, validLatLng } from "@/lib/validate";
import { searchIndexedPlaces } from "@/lib/place-index";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`place-search:${user.id}`, 80, 60_000)) return error("Search is cooling down", 429);

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 80) return error("Search for a place name");
  const lat = asNumber(url.searchParams.get("lat"));
  const lng = asNumber(url.searchParams.get("lng"));
  const origin = lat != null && lng != null && validLatLng(lat, lng) ? { lat, lng } : null;
  const lang = url.searchParams.get("lang") === "en" ? "en" : "he";
  const places = await searchIndexedPlaces(q, origin, lang, 10);
  return withSessionCookie(json({ places }), cookie);
}
