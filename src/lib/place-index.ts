import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql, withTransaction } from "./db";
import { haversineKm, validLatLng } from "./validate";
import { isPlaceKind, type MapPlace, type PlaceKind } from "./overpass";
import { cleanPlaceName, normalizeSearch } from "./place-normalize";

export type IndexedPlace = {
  id: string;
  kind: PlaceKind;
  name: string;
  nameHe: string;
  nameEn: string;
  nameAr: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  source: "osm" | "fsq";
};

export type PlaceSearchHit = {
  id: string;
  kind: PlaceKind;
  name: string;
  city: string;
  lat: number;
  lng: number;
};

export type PlaceIndexSnapshot = {
  refreshedAt: string;
  source: string;
  restaurants: number;
  hotels: number;
  osmRestaurants: number;
  osmHotels: number;
  fsqRestaurants: number;
  fsqHotels: number;
  places: IndexedPlace[];
};

type LoadedIndex = {
  refreshedAt: number;
  places: IndexedPlace[];
  restaurants: number;
  hotels: number;
};

const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const SNAPSHOT_PATH = path.join(process.cwd(), "data", "israel-places.json");

const cache = globalThis as unknown as {
  placeIndex?: LoadedIndex;
  placeIndexLoad?: Promise<LoadedIndex | null>;
  placeIndexRefresh?: Promise<void>;
  placeIndexTimer?: ReturnType<typeof setInterval>;
};

export function displayPlaceName(place: IndexedPlace, locale: "he" | "en") {
  if (locale === "he") return place.nameHe || place.name || place.nameEn || place.nameAr;
  return place.nameEn || place.name || place.nameHe || place.nameAr;
}

export function toMapPlace(place: IndexedPlace, locale: "he" | "en" = "he"): MapPlace {
  return {
    id: place.id,
    kind: place.kind,
    name: displayPlaceName(place, locale) || place.name,
    lat: place.lat,
    lng: place.lng,
  };
}

function snapshotCounts(places: IndexedPlace[]) {
  return {
    restaurants: places.filter((place) => place.kind === "restaurant").length,
    hotels: places.filter((place) => place.kind === "hotel").length,
  };
}

function readSnapshotPlace(value: unknown): IndexedPlace | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : "";
  const kind = typeof row.kind === "string" && isPlaceKind(row.kind) ? row.kind : null;
  const name = cleanPlaceName(row.name);
  const lat = typeof row.lat === "number" ? row.lat : Number(row.lat);
  const lng = typeof row.lng === "number" ? row.lng : Number(row.lng);
  if (!id || !kind || name.length < 2 || !validLatLng(lat, lng)) return null;
  return {
    id,
    kind,
    name,
    nameHe: cleanPlaceName(row.nameHe),
    nameEn: cleanPlaceName(row.nameEn),
    nameAr: cleanPlaceName(row.nameAr),
    city: cleanPlaceName(row.city),
    address: typeof row.address === "string" ? row.address.replace(/\s+/g, " ").trim().slice(0, 120) : "",
    lat,
    lng,
    source: row.source === "fsq" ? "fsq" : "osm",
  };
}

async function loadSnapshotFile(): Promise<LoadedIndex | null> {
  try {
    const raw = JSON.parse(await readFile(SNAPSHOT_PATH, "utf8")) as PlaceIndexSnapshot;
    const places = (raw.places ?? []).map(readSnapshotPlace).filter((place): place is IndexedPlace => place != null);
    if (places.length === 0) return null;
    const counts = snapshotCounts(places);
    const refreshedAt = Date.parse(raw.refreshedAt);
    return {
      refreshedAt: Number.isFinite(refreshedAt) ? refreshedAt : 0,
      places,
      ...counts,
    };
  } catch {
    return null;
  }
}

async function loadDatabaseIndex(): Promise<LoadedIndex | null> {
  try {
    const meta = await sql<{ refreshed_at: string | Date | null }>(
      `select refreshed_at from place_index_meta where id = 1`,
    );
    const rows = await sql<{
      id: string;
      kind: string;
      name: string;
      name_he: string;
      name_en: string;
      name_ar: string;
      city: string;
      address: string;
      lat: number;
      lng: number;
      source: string;
    }>(`select id, kind, name, name_he, name_en, name_ar, city, address, lat, lng, source from place_index`);
    const places = rows
      .map((row) => readSnapshotPlace({
        id: row.id,
        kind: row.kind,
        name: row.name,
        nameHe: row.name_he,
        nameEn: row.name_en,
        nameAr: row.name_ar,
        city: row.city,
        address: row.address,
        lat: Number(row.lat),
        lng: Number(row.lng),
        source: row.source,
      }))
      .filter((place): place is IndexedPlace => place != null);
    if (places.length === 0) return null;
    const refreshed = meta[0]?.refreshed_at ? new Date(meta[0].refreshed_at).getTime() : 0;
    return { refreshedAt: Number.isFinite(refreshed) ? refreshed : 0, places, ...snapshotCounts(places) };
  } catch {
    return null;
  }
}

async function loadIndex(): Promise<LoadedIndex | null> {
  const [fromDb, fromFile] = await Promise.all([loadDatabaseIndex(), loadSnapshotFile()]);
  if (fromDb && fromFile) return fromDb.refreshedAt >= fromFile.refreshedAt ? fromDb : fromFile;
  return fromDb ?? fromFile;
}

function scheduleRefresh(current: LoadedIndex | null) {
  const stale = !current || Date.now() - current.refreshedAt > STALE_MS;
  if (!stale || cache.placeIndexRefresh) return;
  cache.placeIndexRefresh = import("./place-refresh")
    .then((mod) => mod.refreshPlaceIndex())
    .then((snapshot) => {
      if (!snapshot) return;
      cache.placeIndex = {
        refreshedAt: Date.parse(snapshot.refreshedAt) || Date.now(),
        places: snapshot.places,
        restaurants: snapshot.restaurants,
        hotels: snapshot.hotels,
      };
    })
    .catch(() => undefined)
    .finally(() => {
      cache.placeIndexRefresh = undefined;
    });
  if (!cache.placeIndexTimer) {
    cache.placeIndexTimer = setInterval(() => {
      scheduleRefresh(cache.placeIndex ?? null);
    }, STALE_MS);
    cache.placeIndexTimer.unref?.();
  }
}

export async function ensurePlaceIndex() {
  if (cache.placeIndex) {
    scheduleRefresh(cache.placeIndex);
    return cache.placeIndex;
  }
  cache.placeIndexLoad ??= loadIndex()
    .then((loaded) => {
      if (loaded) cache.placeIndex = loaded;
      scheduleRefresh(loaded);
      return loaded;
    })
    .finally(() => {
      cache.placeIndexLoad = undefined;
    });
  return cache.placeIndexLoad;
}

export async function savePlaceIndex(snapshot: PlaceIndexSnapshot) {
  await withTransaction(async (query) => {
    await query(`delete from place_index`);
    for (let offset = 0; offset < snapshot.places.length; offset += 200) {
      const batch = snapshot.places.slice(offset, offset + 200);
      const values: unknown[] = [];
      const rows = batch.map((place, index) => {
        const base = index * 11;
        values.push(
          place.id,
          place.kind,
          place.name,
          place.nameHe,
          place.nameEn,
          place.nameAr,
          place.city,
          place.address,
          place.lat,
          place.lng,
          place.source,
        );
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11})`;
      });
      await query(
        `insert into place_index (id, kind, name, name_he, name_en, name_ar, city, address, lat, lng, source)
         values ${rows.join(",")}`,
        values,
      );
    }
    await query(
      `insert into place_index_meta (
         id, refreshed_at, restaurant_count, hotel_count, osm_restaurants, osm_hotels, fsq_restaurants, fsq_hotels, source, last_error
       ) values (1, $1, $2, $3, $4, $5, $6, $7, $8, '')
       on conflict (id) do update set
         refreshed_at = excluded.refreshed_at,
         restaurant_count = excluded.restaurant_count,
         hotel_count = excluded.hotel_count,
         osm_restaurants = excluded.osm_restaurants,
         osm_hotels = excluded.osm_hotels,
         fsq_restaurants = excluded.fsq_restaurants,
         fsq_hotels = excluded.fsq_hotels,
         source = excluded.source,
         last_error = ''`,
      [
        snapshot.refreshedAt,
        snapshot.restaurants,
        snapshot.hotels,
        snapshot.osmRestaurants,
        snapshot.osmHotels,
        snapshot.fsqRestaurants,
        snapshot.fsqHotels,
        snapshot.source,
      ],
    );
  });
  cache.placeIndex = {
    refreshedAt: Date.parse(snapshot.refreshedAt) || Date.now(),
    places: snapshot.places,
    restaurants: snapshot.restaurants,
    hotels: snapshot.hotels,
  };
}

export async function notePlaceIndexError(message: string) {
  try {
    await sql(
      `insert into place_index_meta (id, last_error) values (1, $1)
       on conflict (id) do update set last_error = excluded.last_error`,
      [message.slice(0, 300)],
    );
  } catch {
    // Keep serving the last good index even if the error note cannot be stored.
  }
}

function matchScore(query: string, place: IndexedPlace) {
  const names = [place.name, place.nameHe, place.nameEn, place.nameAr, place.city]
    .map(normalizeSearch)
    .filter(Boolean);
  let best = 0;
  for (const name of names) {
    if (name === query) best = Math.max(best, 100);
    else if (name.startsWith(query)) best = Math.max(best, 82);
    else if (name.split(" ").some((word) => word.startsWith(query))) best = Math.max(best, 68);
    else if (name.includes(query)) best = Math.max(best, 46);
  }
  return best;
}

export async function searchIndexedPlaces(
  query: string,
  origin: { lat: number; lng: number } | null,
  locale: "he" | "en",
  limit = 10,
): Promise<PlaceSearchHit[]> {
  const index = await ensurePlaceIndex();
  if (!index) return [];
  const needle = normalizeSearch(query);
  if (needle.length < 2) return [];
  const ranked = [];
  for (const place of index.places) {
    const score = matchScore(needle, place);
    if (!score) continue;
    const distance = origin ? haversineKm(origin.lat, origin.lng, place.lat, place.lng) : 40;
    ranked.push({ place, score, distance });
  }
  ranked.sort((a, b) => b.score - a.score || a.distance - b.distance || a.place.name.localeCompare(b.place.name, "he"));
  return ranked.slice(0, limit).map(({ place }) => ({
    id: place.id,
    kind: place.kind,
    name: displayPlaceName(place, locale) || place.name,
    city: place.city,
    lat: place.lat,
    lng: place.lng,
  }));
}

export async function indexedPlaceById(id: string) {
  const index = await ensurePlaceIndex();
  return index?.places.find((place) => place.id === id) ?? null;
}

export async function listIndexedPlacesInBounds(bounds: {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
}): Promise<MapPlace[] | null> {
  if (bounds.zoom < 15) return [];
  const index = await ensurePlaceIndex();
  if (!index || index.places.length === 0) return null;
  const places = index.places.filter((place) => (
    place.lat >= bounds.south && place.lat <= bounds.north && place.lng >= bounds.west && place.lng <= bounds.east
  ));
  const centerLat = (bounds.south + bounds.north) / 2;
  const centerLng = (bounds.west + bounds.east) / 2;
  const byDistance = (a: IndexedPlace, b: IndexedPlace) => {
    const da = (a.lat - centerLat) ** 2 + (a.lng - centerLng) ** 2;
    const db = (b.lat - centerLat) ** 2 + (b.lng - centerLng) ** 2;
    return da - db;
  };
  const restaurants = places.filter((place) => place.kind === "restaurant").sort(byDistance);
  const hotels = places.filter((place) => place.kind === "hotel").sort(byDistance);
  const hotelSlots = Math.min(hotels.length, Math.max(24, Math.floor(160 / 4)));
  const restaurantSlots = Math.min(restaurants.length, 160 - hotelSlots);
  return [...restaurants.slice(0, restaurantSlots), ...hotels.slice(0, hotelSlots)]
    .sort(byDistance)
    .map((place) => toMapPlace(place));
}
