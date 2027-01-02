import { validLatLng } from "./validate";

export type PlaceKind = "restaurant" | "hotel";

export type MapPlace = {
  id: string;
  kind: PlaceKind;
  name: string;
  lat: number;
  lng: number;
};

type CacheEntry = { at: number; places: MapPlace[] };

const cache = new Map<string, CacheEntry>();
const TTL_MS = 10 * 60 * 1000;
const USER_AGENT = "PeekSpot/1.0 (https://eyeon.apps.grok.bot)";
const ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.vk.com/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

export const PLACE_MIN_ZOOM = 15;
const MAX_SPAN = 0.55;
const MAX_PLACES = 160;

export function isPlaceKind(value: unknown): value is PlaceKind {
  return value === "restaurant" || value === "hotel";
}

export function isPlaceId(value: string) {
  return /^(node|way|relation)-\d+$/.test(value);
}

function roundCoord(value: number) {
  return Math.round(value * 1000) / 1000;
}

function placeName(tags: Record<string, string> | undefined) {
  const name = tags?.["name:he"] || tags?.name || tags?.["name:en"] || "";
  return name.replace(/\s+/g, " ").trim().slice(0, 80);
}

function kindFromTags(tags: Record<string, string> | undefined): PlaceKind | null {
  if (tags?.amenity === "restaurant") return "restaurant";
  if (tags?.tourism === "hotel") return "hotel";
  return null;
}

let overpassQueue: Promise<unknown> = Promise.resolve();

function enqueueOverpass<T>(task: () => Promise<T>): Promise<T> {
  const run = overpassQueue.then(task, task);
  overpassQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function fetchOverpass(query: string) {
  return enqueueOverpass(async () => {
    let lastError: unknown;
    for (const endpoint of ENDPOINTS) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
            "user-agent": USER_AGENT,
          },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) {
          lastError = new Error(`Overpass ${response.status}`);
          continue;
        }
        return (await response.json()) as { elements?: Array<Record<string, unknown>> };
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Overpass unavailable");
  });
}

async function fetchNominatimAmenity(
  amenity: "restaurant" | "hotel",
  south: number,
  west: number,
  north: number,
  east: number,
): Promise<MapPlace[]> {
  const url =
    "https://nominatim.openstreetmap.org/search?" +
    new URLSearchParams({
      format: "jsonv2",
      limit: "50",
      bounded: "1",
      addressdetails: "0",
      "accept-language": "he",
      amenity,
      viewbox: `${west},${north},${east},${south}`,
    });
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const data = (await response.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(data)) return [];
  const places: MapPlace[] = [];
  for (const item of data) {
    const osmType = item.osm_type === "way" ? "way" : item.osm_type === "node" ? "node" : null;
    const osmId = typeof item.osm_id === "number" ? item.osm_id : Number(item.osm_id);
    const name = typeof item.name === "string" ? item.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    const lat = typeof item.lat === "string" ? Number(item.lat) : typeof item.lat === "number" ? item.lat : NaN;
    const lng = typeof item.lon === "string" ? Number(item.lon) : typeof item.lon === "number" ? item.lon : NaN;
    if (!osmType || !Number.isFinite(osmId) || name.length < 2 || !validLatLng(lat, lng)) continue;
    places.push({ id: `${osmType}-${osmId}`, kind: amenity, name, lat, lng });
  }
  return places;
}

async function loadFromNominatim(south: number, west: number, north: number, east: number) {
  const restaurants = await fetchNominatimAmenity("restaurant", south, west, north, east);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const hotels = await fetchNominatimAmenity("hotel", south, west, north, east);
  return [...restaurants, ...hotels];
}

function trimPlaces(places: MapPlace[], south: number, west: number, north: number, east: number) {
  const centerLat = (south + north) / 2;
  const centerLng = (west + east) / 2;
  const byDistance = (a: MapPlace, b: MapPlace) => {
    const da = (a.lat - centerLat) ** 2 + (a.lng - centerLng) ** 2;
    const db = (b.lat - centerLat) ** 2 + (b.lng - centerLng) ** 2;
    return da - db;
  };
  const restaurants = places.filter((place) => place.kind === "restaurant").sort(byDistance);
  const hotels = places.filter((place) => place.kind === "hotel").sort(byDistance);
  const hotelSlots = Math.min(hotels.length, Math.max(24, Math.floor(MAX_PLACES / 4)));
  const restaurantSlots = Math.min(restaurants.length, MAX_PLACES - hotelSlots);
  return [...restaurants.slice(0, restaurantSlots), ...hotels.slice(0, hotelSlots)].sort(byDistance);
}

export async function loadPlacesInBounds(bounds: {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
}): Promise<MapPlace[]> {
  const { south, west, north, east, zoom } = bounds;
  if (zoom < PLACE_MIN_ZOOM) return [];
  if (![south, west, north, east].every(Number.isFinite)) return [];
  if (north <= south || east <= west) return [];
  if (north - south > MAX_SPAN || east - west > MAX_SPAN) return [];
  if (!validLatLng(south, west) || !validLatLng(north, east)) return [];

  const key = [roundCoord(south), roundCoord(west), roundCoord(north), roundCoord(east)].join(",");
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.places;
  if (cached) {
    try {
      return await loadFreshPlaces(key, south, west, north, east);
    } catch {
      return cached.places;
    }
  }
  return loadFreshPlaces(key, south, west, north, east);
}

async function loadFreshPlaces(
  key: string,
  south: number,
  west: number,
  north: number,
  east: number,
): Promise<MapPlace[]> {

  const bbox = `${south},${west},${north},${east}`;
  const query = `[out:json][timeout:8];(
    node["amenity"="restaurant"](${bbox});
    way["amenity"="restaurant"](${bbox});
    node["tourism"="hotel"](${bbox});
    way["tourism"="hotel"](${bbox});
  );out center tags;`;
  let places: MapPlace[] = [];
  try {
    const data = await fetchOverpass(query);
    for (const element of data.elements ?? []) {
      const type = element.type === "way" ? "way" : element.type === "node" ? "node" : null;
      const osmId = typeof element.id === "number" ? element.id : null;
      const tags = element.tags as Record<string, string> | undefined;
      const kind = kindFromTags(tags);
      const name = placeName(tags);
      const center = element.center as { lat?: number; lon?: number } | undefined;
      const lat = typeof element.lat === "number" ? element.lat : center?.lat;
      const lng = typeof element.lon === "number" ? element.lon : center?.lon;
      if (!type || osmId == null || !kind || name.length < 2 || lat == null || lng == null || !validLatLng(lat, lng)) continue;
      places.push({ id: `${type}-${osmId}`, kind, name, lat, lng });
    }
  } catch {
    places = await loadFromNominatim(south, west, north, east);
  }
  const trimmed = trimPlaces(places, south, west, north, east);
  cache.set(key, { at: Date.now(), places: trimmed });
  return trimmed;
}
