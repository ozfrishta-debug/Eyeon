import { validLatLng } from "./validate";

export type GeocodeLang = "he" | "en";

export type GeocodeHit = {
  label: string;
  lat: number;
  lng: number;
  zoom: number;
  kind: "city" | "address";
};

type CacheEntry = { at: number; ttl: number; hits: GeocodeHit[] };

const cache = new Map<string, CacheEntry>();
const USER_AGENT = "SpotPeek/1.0 (https://eyeon.apps.grok.bot)";
let nominatimChain = Promise.resolve();
let lastNominatimAt = 0;
const CITY_TYPES = new Set([
  "city",
  "town",
  "village",
  "municipality",
  "county",
  "state",
  "country",
  "administrative",
  "district",
  "suburb",
  "hamlet",
  "locality",
]);

export function isGeocodeLang(value: unknown): value is GeocodeLang {
  return value === "he" || value === "en";
}

export async function searchPlaces(query: string, lang: GeocodeLang): Promise<GeocodeHit[]> {
  const key = `${lang}:${query.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < cached.ttl) return cached.hits;

  let hits = await nominatimSearch(query, lang);
  if (!hits.length) hits = await photonSearch(query, lang);
  if (!hits.length) hits = await openMeteoSearch(query, lang);

  cache.set(key, { at: Date.now(), ttl: hits.length ? 10 * 60_000 : 20_000, hits });
  return hits;
}

export async function reversePlace(lat: number, lng: number, lang: GeocodeLang): Promise<{ label: string; city: string }> {
  const key = `rev:${lang}:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < cached.ttl && cached.hits[0]) {
    return { label: cached.hits[0].label, city: cached.hits[0].label.split(",").slice(-2, -1)[0]?.trim() || "" };
  }

  const nominatim = await nominatimReverse(lat, lng, lang);
  if (nominatim) {
    cache.set(key, {
      at: Date.now(),
      ttl: 10 * 60_000,
      hits: [{ label: nominatim.label, lat, lng, zoom: 16, kind: "address" }],
    });
    return nominatim;
  }

  const photon = await photonReverse(lat, lng, lang);
  if (photon) return photon;
  return { label: `${lat.toFixed(4)}, ${lng.toFixed(4)}`, city: "" };
}

function enqueueNominatim<T>(task: () => Promise<T>): Promise<T> {
  const run = nominatimChain.then(task, task);
  nominatimChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function waitForNominatimSlot() {
  const wait = 1100 - (Date.now() - lastNominatimAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastNominatimAt = Date.now();
}

async function nominatimSearch(query: string, lang: GeocodeLang): Promise<GeocodeHit[]> {
  return enqueueNominatim(async () => {
    await waitForNominatimSlot();
    const url =
      "https://nominatim.openstreetmap.org/search?" +
      new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        limit: "6",
        "accept-language": lang,
        q: query,
      });
    const data = await fetchJson(url, lang, 7000);
    if (!Array.isArray(data)) return [];
    return dedupe(
      data
        .map((item) => nominatimHit(item))
        .filter((item): item is GeocodeHit => item != null),
    );
  });
}

async function nominatimReverse(lat: number, lng: number, lang: GeocodeLang) {
  return enqueueNominatim(async () => {
    await waitForNominatimSlot();
    const url =
      "https://nominatim.openstreetmap.org/reverse?" +
      new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        namedetails: "1",
        "accept-language": lang,
        lat: String(lat),
        lon: String(lng),
      });
    const data = await fetchJson(url, lang, 7000);
    if (!data || typeof data !== "object") return null;
    const hit = nominatimHit({ ...(data as Record<string, unknown>), lat: String(lat), lon: String(lng) });
    if (!hit) return null;
    const address = ((data as { address?: Record<string, string> }).address ?? {}) as Record<string, string>;
    const city = address.city || address.town || address.village || address.municipality || address.suburb || "";
    return { label: hit.label, city };
  });
}

async function photonSearch(query: string, lang: GeocodeLang): Promise<GeocodeHit[]> {
  const url =
    "https://photon.komoot.io/api/?" +
    new URLSearchParams({
      q: query,
      limit: "6",
      lang: lang === "en" ? "en" : "default",
    });
  const data = await fetchJson(url, lang, 6000);
  const features = data && typeof data === "object" ? (data as { features?: unknown }).features : null;
  if (!Array.isArray(features)) return [];
  return dedupe(
    features
      .map((feature) => photonHit(feature))
      .filter((item): item is GeocodeHit => item != null),
  );
}

async function photonReverse(lat: number, lng: number, lang: GeocodeLang) {
  const url =
    "https://photon.komoot.io/reverse?" +
    new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      lang: lang === "en" ? "en" : "default",
    });
  const data = await fetchJson(url, lang, 6000);
  const features = data && typeof data === "object" ? (data as { features?: unknown }).features : null;
  if (!Array.isArray(features) || !features[0]) return null;
  const hit = photonHit(features[0]);
  if (!hit) return null;
  return { label: hit.label, city: hit.label.split(",").slice(-2, -1)[0]?.trim() || "" };
}

async function openMeteoSearch(query: string, lang: GeocodeLang): Promise<GeocodeHit[]> {
  const url =
    "https://geocoding-api.open-meteo.com/v1/search?" +
    new URLSearchParams({
      name: query,
      count: "5",
      language: lang,
      format: "json",
    });
  const data = await fetchJson(url, lang, 6000);
  const results = data && typeof data === "object" ? (data as { results?: unknown }).results : null;
  if (!Array.isArray(results)) return [];
  return dedupe(
    results
      .map((item) => openMeteoHit(item))
      .filter((item): item is GeocodeHit => item != null),
  );
}

async function fetchJson(url: string, lang: GeocodeLang, timeoutMs: number): Promise<unknown> {
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
        "Accept-Language": lang === "he" ? "he,en;q=0.8" : "en,he;q=0.5",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const text = await response.text();
    if (!text.trim().startsWith("{") && !text.trim().startsWith("[")) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function nominatimHit(value: unknown): GeocodeHit | null {
  if (!value || typeof value !== "object") return null;
  const item = value as {
    display_name?: string;
    lat?: string;
    lon?: string;
    name?: string;
    type?: string;
    addresstype?: string;
    category?: string;
    address?: Record<string, string>;
  };
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!validLatLng(lat, lng)) return null;
  const address = item.address ?? {};
  const street = [address.road || address.pedestrian || address.square, address.house_number].filter(Boolean).join(" ");
  const city = address.city || address.town || address.village || address.municipality || address.suburb || "";
  const country = address.country || "";
  const name = (item.name || "").trim();
  const parts = [name && name !== street ? name : "", street, city, country].filter(Boolean);
  const label = clip(parts.length ? parts.join(", ") : item.display_name, 2, 90);
  if (!label) return null;
  const kind = placeKind(item.addresstype || item.type || item.category || "");
  return { label, lat, lng, zoom: kind === "city" ? 13 : 16, kind };
}

function photonHit(value: unknown): GeocodeHit | null {
  if (!value || typeof value !== "object") return null;
  const feature = value as {
    geometry?: { coordinates?: number[] };
    properties?: Record<string, string>;
  };
  const coords = feature.geometry?.coordinates;
  const lng = Number(coords?.[0]);
  const lat = Number(coords?.[1]);
  if (!validLatLng(lat, lng)) return null;
  const props = feature.properties ?? {};
  const street = [props.street, props.housenumber].filter(Boolean).join(" ");
  const parts = [props.name, street && street !== props.name ? street : "", props.city || props.town || props.village, props.country].filter(Boolean);
  const label = clip(parts.join(", "), 2, 90);
  if (!label) return null;
  const kind = placeKind(props.osm_value || props.type || "");
  return { label, lat, lng, zoom: kind === "city" ? 13 : 16, kind };
}

function openMeteoHit(value: unknown): GeocodeHit | null {
  if (!value || typeof value !== "object") return null;
  const item = value as { name?: string; latitude?: number; longitude?: number; country?: string; admin1?: string; feature_code?: string };
  const lat = Number(item.latitude);
  const lng = Number(item.longitude);
  if (!validLatLng(lat, lng)) return null;
  const label = clip([item.name, item.admin1, item.country].filter(Boolean).join(", "), 2, 90);
  if (!label) return null;
  const kind = placeKind(item.feature_code || "city");
  return { label, lat, lng, zoom: kind === "city" ? 13 : 16, kind };
}

function placeKind(value: string): "city" | "address" {
  const type = value.toLowerCase();
  if (CITY_TYPES.has(type) || type.startsWith("ppl") || type.startsWith("adm")) return "city";
  return "address";
}

function dedupe(hits: GeocodeHit[]) {
  const kept: GeocodeHit[] = [];
  for (const hit of hits) {
    if (kept.some((item) => item.label === hit.label || (Math.abs(item.lat - hit.lat) < 0.0004 && Math.abs(item.lng - hit.lng) < 0.0004))) continue;
    kept.push(hit);
    if (kept.length >= 6) break;
  }
  return kept;
}

function clip(value: unknown, min: number, max: number) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < min) return null;
  return text.slice(0, max);
}
