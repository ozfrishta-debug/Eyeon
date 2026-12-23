import { sql } from "./db";
import { fetchOverpassElements, type OverpassElement } from "./overpass";
import { getBusiness } from "./queries";
import { CURATED_RESTAURANTS, type CuratedRestaurant } from "./restaurant-catalog";
import type { Business } from "./types";
import { asNumber, validLatLng } from "./validate";

export type RestaurantLang = "he" | "en";

export type RestaurantQuery = {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
  lang: RestaurantLang;
};

export type RestaurantSnapshot = {
  id: string;
  name: string;
  city: string;
  address: string;
  description: string;
  lat: number;
  lng: number;
};

const LOCAL_ZOOM = 11;
const RESTAURANT_CAP = 180;
const CACHE_TTL_MS = 10 * 60_000;
const OSM_RETRY_TTL_MS = 45_000;

const cache = new Map<string, { at: number; ttl: number; restaurants: Business[]; zoomHint: boolean }>();
const CURATED = CURATED_RESTAURANTS;

export function isRestaurantLang(value: unknown): value is RestaurantLang {
  return value === "he" || value === "en";
}

export function isPersistableRestaurantId(id: string) {
  return /^biz_(ichiran|katz|carmel|miznon|claro|machneyuda|douzan|pescado|peter_luger|septime|dishoom|disfrutar|rest_[a-z0-9_]+)$/.test(id);
}

export function parseRestaurantQuery(params: URLSearchParams): RestaurantQuery | null {
  const south = asNumber(params.get("south"));
  const west = asNumber(params.get("west"));
  const north = asNumber(params.get("north"));
  const east = asNumber(params.get("east"));
  const zoom = asNumber(params.get("zoom")) ?? 2;
  const lang = isRestaurantLang(params.get("lang")) ? params.get("lang") : "en";
  if (south == null || west == null || north == null || east == null) return null;
  if (!validLatLng(south, west) || !validLatLng(north, east)) return null;
  if (south >= north || west >= east) return null;
  if (zoom < 0 || zoom > 22) return null;
  return { south, west, north, east, zoom, lang: lang as RestaurantLang };
}

export function parseRestaurantSnapshot(value: unknown): RestaurantSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  if (!isPersistableRestaurantId(id)) return null;
  const name = clip(body.name, 2, 80);
  const city = clip(body.city, 2, 40) ?? "Nearby";
  const address = clip(body.address, 2, 80) ?? city;
  const description = clip(body.description, 8, 180) ?? "Restaurant listed from OpenStreetMap.";
  const lat = asNumber(body.lat);
  const lng = asNumber(body.lng);
  if (!name || lat == null || lng == null || !validLatLng(lat, lng)) return null;
  return { id, name: name.slice(0, 60), city, address, description, lat, lng };
}

export async function loadRestaurants(query: RestaurantQuery): Promise<{ restaurants: Business[]; zoomHint: boolean }> {
  const key = cacheKey(query);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < cached.ttl) {
    return { restaurants: await withSavedRatings(cached.restaurants, query.lang), zoomHint: cached.zoomHint };
  }

  const wide = query.zoom < LOCAL_ZOOM || spanTooWide(query);
  let restaurants: Business[] = wide ? curatedRestaurants(query.lang) : curatedInBox(query, true);
  let zoomHint = wide;
  let ttl = CACHE_TTL_MS;

  if (!wide) {
    const osm = await fetchOverpassRestaurants(query);
    restaurants = dedupe([...restaurants, ...osm]);
    zoomHint = restaurants.length === 0;
    if (!osm.length) ttl = OSM_RETRY_TTL_MS;
  }

  restaurants = await mergeSavedRestaurants(restaurants, query, wide);
  restaurants = restaurants.slice(0, RESTAURANT_CAP).map((restaurant) => unratedIfNeeded(restaurant));
  cache.set(key, { at: Date.now(), ttl, restaurants, zoomHint });
  return { restaurants: await withSavedRatings(restaurants, query.lang), zoomHint };
}

export async function persistRestaurant(snapshot: RestaurantSnapshot, userId: string): Promise<Business | null> {
  const existing = await getBusiness(snapshot.id);
  if (existing) return existing;
  await sql(
    `insert into businesses (id, name, category, city, address, description, lat, lng, created_by)
     values ($1,$2,'Restaurants',$3,$4,$5,$6,$7,$8)
     on conflict (id) do nothing`,
    [snapshot.id, snapshot.name, snapshot.city, snapshot.address, snapshot.description, snapshot.lat, snapshot.lng, userId],
  );
  return getBusiness(snapshot.id);
}

export async function ensureRestaurantPersisted(id: string, snapshot: unknown, userId: string): Promise<Business | null> {
  const existing = await getBusiness(id);
  if (existing) return existing;
  const parsed = parseRestaurantSnapshot(snapshot);
  if (!parsed || parsed.id !== id) return null;
  return persistRestaurant(parsed, userId);
}

function curatedRestaurants(lang: RestaurantLang): Business[] {
  return CURATED.map((restaurant) => curatedToBusiness(restaurant, lang));
}

function curatedInBox(query: RestaurantQuery, pad: boolean): Business[] {
  const south = pad ? query.south - 0.08 : query.south;
  const west = pad ? query.west - 0.08 : query.west;
  const north = pad ? query.north + 0.08 : query.north;
  const east = pad ? query.east + 0.08 : query.east;
  return curatedRestaurants(query.lang).filter(
    (restaurant) => restaurant.lat >= south && restaurant.lat <= north && restaurant.lng >= west && restaurant.lng <= east,
  );
}

function curatedToBusiness(restaurant: CuratedRestaurant, lang: RestaurantLang): Business {
  const cuisine = lang === "he" ? restaurant.cuisineHe : restaurant.cuisine;
  return {
    id: restaurant.id,
    name: lang === "he" ? restaurant.nameHe : restaurant.name,
    category: "Restaurants",
    city: lang === "he" ? restaurant.cityHe : restaurant.city,
    address: lang === "he" ? restaurant.addressHe : restaurant.address,
    description: lang === "he" ? `${cuisine}. מסעדה אמיתית. עדיין אין דירוג ב-SpotPeek.` : `${cuisine} restaurant. No SpotPeek rating yet.`,
    lat: restaurant.lat,
    lng: restaurant.lng,
    createdBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    avgRating: 0,
    reviewCount: 0,
  };
}

async function fetchOverpassRestaurants(query: RestaurantQuery): Promise<Business[]> {
  const bbox = `${query.south},${query.west},${query.north},${query.east}`;
  const overpass = `[out:json][timeout:8];
(
  node["amenity"="restaurant"]["name"](${bbox});
  way["amenity"="restaurant"]["name"](${bbox});
  relation["amenity"="restaurant"]["name"](${bbox});
);
out center tags ${RESTAURANT_CAP + 40};`;

  const elements = await fetchOverpassElements(overpass);
  const restaurants = elements
    .map((element) => overpassToBusiness(element, query.lang))
    .filter((restaurant): restaurant is Business => restaurant != null);
  return dedupe(restaurants).slice(0, RESTAURANT_CAP);
}

function overpassToBusiness(element: OverpassElement, lang: RestaurantLang): Business | null {
  const tags = element.tags ?? {};
  const type = element.type === "way" || element.type === "relation" ? element.type[0] : "n";
  if (!element.id || (type !== "n" && type !== "w" && type !== "r")) return null;
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (lat == null || lng == null || !validLatLng(lat, lng)) return null;
  const name = restaurantName(tags, lang);
  if (!name) return null;
  const city = clip(tags["addr:city"] || tags["addr:town"] || tags["addr:suburb"] || tags["is_in:city"], 2, 40) ?? (lang === "he" ? "באזור" : "Nearby");
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const address = clip(street || tags["addr:full"] || city, 2, 80) ?? city;
  const cuisine = cuisineLabel(tags.cuisine, lang);
  return {
    id: `biz_rest_osm_${type}_${element.id}`,
    name,
    category: "Restaurants",
    city,
    address,
    description:
      lang === "he"
        ? `${cuisine} ממפת OpenStreetMap. עדיין אין דירוג.`
        : `${cuisine} from OpenStreetMap. No SpotPeek rating yet.`,
    lat,
    lng,
    createdBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    avgRating: 0,
    reviewCount: 0,
  };
}

function restaurantName(tags: Record<string, string>, lang: RestaurantLang) {
  const raw = lang === "he" ? tags["name:he"] || tags.name || tags["name:en"] : tags["name:en"] || tags.name || tags["name:he"];
  return clip(raw, 2, 80);
}

function cuisineLabel(value: string | undefined, lang: RestaurantLang) {
  const raw = clip(value?.split(";")[0]?.replace(/_/g, " "), 2, 40);
  if (!raw) return lang === "he" ? "מסעדה" : "Restaurant";
  return lang === "he" ? `מסעדת ${raw}` : `${raw} restaurant`;
}

async function mergeSavedRestaurants(restaurants: Business[], query: RestaurantQuery, wide: boolean) {
  const saved = await listSavedRestaurants();
  const merged = [...restaurants];
  for (const restaurant of saved) {
    const inView = wide || (restaurant.lat >= query.south && restaurant.lat <= query.north && restaurant.lng >= query.west && restaurant.lng <= query.east);
    if (!inView) continue;
    const index = merged.findIndex((item) => item.id === restaurant.id || sameSpot(item, restaurant));
    if (index >= 0) merged[index] = { ...merged[index], ...pickSaved(restaurant, merged[index], query.lang) };
    else merged.push(localizeSaved(restaurant, query.lang));
  }
  return dedupe(merged);
}

async function withSavedRatings(restaurants: Business[], lang: RestaurantLang) {
  const saved = await listSavedRestaurants();
  return restaurants.map((restaurant) => {
    const match = saved.find((item) => item.id === restaurant.id || sameSpot(item, restaurant));
    if (!match) return unratedIfNeeded(restaurant);
    return { ...restaurant, ...pickSaved(match, restaurant, lang) };
  });
}

function pickSaved(saved: Business, current: Business, lang: RestaurantLang): Partial<Business> {
  return {
    id: saved.reviewCount > 0 || saved.id === current.id ? saved.id : current.id,
    avgRating: saved.avgRating,
    reviewCount: saved.reviewCount,
    name: current.name || localizeSaved(saved, lang).name,
  };
}

function localizeSaved(restaurant: Business, lang: RestaurantLang) {
  const curated = CURATED.find((item) => item.id === restaurant.id);
  if (!curated) return restaurant;
  return { ...restaurant, ...curatedToBusiness(curated, lang), avgRating: restaurant.avgRating, reviewCount: restaurant.reviewCount };
}

async function listSavedRestaurants(): Promise<Business[]> {
  const rows = await sql<{
    id: string;
    name: string;
    category: string;
    city: string;
    address: string;
    description: string;
    lat: number;
    lng: number;
    created_by: string | null;
    created_at: string | Date;
    avg_rating: string | number | null;
    review_count: string | number;
  }>(
    `select b.*,
            coalesce(avg(rv.stars), 0) as avg_rating,
            count(rv.id) as review_count
     from businesses b
     left join reviews rv on rv.business_id = b.id
     where b.category = 'Restaurants'
     group by b.id
     order by b.created_at desc
     limit 400`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    city: row.city,
    address: row.address,
    description: row.description,
    lat: Number(row.lat),
    lng: Number(row.lng),
    createdBy: row.created_by,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    avgRating: Number(row.avg_rating ?? 0),
    reviewCount: Number(row.review_count ?? 0),
  }));
}

function unratedIfNeeded(restaurant: Business): Business {
  if (restaurant.reviewCount > 0) return restaurant;
  return { ...restaurant, avgRating: 0, reviewCount: 0 };
}

function dedupe(restaurants: Business[]) {
  const kept: Business[] = [];
  for (const restaurant of restaurants) {
    if (kept.some((item) => item.id === restaurant.id || sameSpot(item, restaurant))) continue;
    kept.push(restaurant);
  }
  return kept;
}

function sameSpot(a: Business, b: Business) {
  if (!nearby(a, b)) return false;
  return isOsmRestaurant(a) || isOsmRestaurant(b);
}

function isOsmRestaurant(restaurant: Business) {
  return restaurant.id.startsWith("biz_rest_osm_");
}

function nearby(a: Business, b: Business) {
  return Math.abs(a.lat - b.lat) < 0.0008 && Math.abs(a.lng - b.lng) < 0.0008;
}

function spanTooWide(query: RestaurantQuery) {
  return query.north - query.south > 1.6 || query.east - query.west > 1.6;
}

function cacheKey(query: RestaurantQuery) {
  const round = (value: number) => value.toFixed(3);
  return [round(query.south), round(query.west), round(query.north), round(query.east), Math.floor(query.zoom), query.lang].join(":");
}

function clip(value: unknown, min: number, max: number) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < min) return null;
  return text.slice(0, max);
}
