import { json, error, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { asNumber, validLatLng } from "@/lib/validate";

export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; data: unknown }>();

function latinOrEmpty(value: string) {
  return /[^\u0000-\u024F]/.test(value) ? "" : value;
}

function englishSearchLabel(displayName: string) {
  const parts = displayName
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && latinOrEmpty(part));
  return parts.length ? parts.join(", ") : displayName;
}

function englishPlaceLabel(
  data: { display_name?: string; namedetails?: Record<string, string>; address?: Record<string, string> },
  lat: number,
  lng: number,
) {
  const address = data.address ?? {};
  const englishName = data.namedetails?.["name:en"] || data.namedetails?.["name:en-US"] || "";
  const parts = [
    englishName,
    address.city,
    address.town,
    address.village,
    address.municipality,
    address.county,
    address.state,
    address.country,
  ]
    .map((part) => (part ?? "").trim())
    .filter((part) => part && latinOrEmpty(part));
  const unique = [...new Set(parts)];
  if (unique.length) return unique.slice(0, 3).join(", ");
  const fallback = (data.display_name ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && latinOrEmpty(part));
  if (fallback.length) return fallback.slice(0, 3).join(", ");
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}
const NOMINATIM = "https://nominatim.openstreetmap.org";

async function nominatim(path: string) {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.data;
  const response = await fetch(`${NOMINATIM}${path}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "LiveSpot/1.0 (demo photo-request app)",
      "Accept-Language": "en",
    },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Geocoder unavailable");
  const data = await response.json();
  cache.set(path, { at: Date.now(), data });
  return data;
}

export async function GET(request: Request) {
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`geo:${user.id}`, 30, 60_000)) return error("Search is cooling down", 429);

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const lat = asNumber(url.searchParams.get("lat"));
  const lng = asNumber(url.searchParams.get("lng"));

  try {
    if (q) {
      if (q.length < 2 || q.length > 80) return error("Search for a place name");
      const data = (await nominatim(
        `/search?format=jsonv2&limit=5&accept-language=en&q=${encodeURIComponent(q)}`,
      )) as Array<{ display_name: string; lat: string; lon: string }>;
      const seen = new Set<string>();
      const results = [];
      for (const item of data) {
        const key = `${Number(item.lat).toFixed(3)},${Number(item.lon).toFixed(3)}`;
        const labelKey = item.display_name.split(",").slice(0, 2).join(",").trim().toLowerCase();
        if (seen.has(key) || seen.has(labelKey)) continue;
        seen.add(key);
        seen.add(labelKey);
        results.push({
          label: englishSearchLabel(item.display_name),
          lat: Number(item.lat),
          lng: Number(item.lon),
        });
        if (results.length >= 5) break;
      }
      return withSessionCookie(json({ results }), cookie);
    }
    if (lat != null && lng != null && validLatLng(lat, lng)) {
      const data = (await nominatim(
        `/reverse?format=jsonv2&accept-language=en&namedetails=1&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`,
      )) as {
        display_name?: string;
        name?: string;
        namedetails?: Record<string, string>;
        address?: Record<string, string>;
      };
      const city = data.address?.city || data.address?.town || data.address?.village || data.address?.municipality || "";
      return withSessionCookie(
        json({
          label: englishPlaceLabel(data, lat, lng),
          city: latinOrEmpty(city),
        }),
        cookie,
      );
    }
    return error("Provide a search or coordinates");
  } catch {
    return error("Place search is unavailable right now", 502);
  }
}
