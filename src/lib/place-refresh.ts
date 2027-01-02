import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { validLatLng } from "./validate";
import { cleanPlaceName } from "./place-normalize";
import {
  notePlaceIndexError,
  savePlaceIndex,
  type IndexedPlace,
  type PlaceIndexSnapshot,
} from "./place-index";

const USER_AGENT = "PeekSpot/1.0 (https://eyeon.apps.grok.bot)";
const ENDPOINTS = [
  "https://maps.vk.com/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

// Israel, including a small margin so coastal and border places stay inside a tile.
const SOUTH = 29.45;
const WEST = 34.17;
const NORTH = 33.36;
const EAST = 35.92;
const STEP = 0.4;

function tileQuery(south: number, west: number, north: number, east: number) {
  const box = `${south.toFixed(3)},${west.toFixed(3)},${north.toFixed(3)},${east.toFixed(3)}`;
  return `[out:json][timeout:55];
area["ISO3166-1"="IL"]["admin_level"="2"]->.il;
(
  nwr["amenity"="restaurant"](area.il)(${box});
  nwr["amenity"="fast_food"](area.il)(${box});
  nwr["tourism"="hotel"](area.il)(${box});
  nwr["tourism"="motel"](area.il)(${box});
  nwr["tourism"="hostel"](area.il)(${box});
  nwr["tourism"="guest_house"](area.il)(${box});
);
out center tags;`;
}

function tiles() {
  const boxes: Array<{ south: number; west: number; north: number; east: number }> = [];
  for (let south = SOUTH; south < NORTH; south += STEP) {
    for (let west = WEST; west < EAST; west += STEP) {
      boxes.push({
        south,
        west,
        north: Math.min(NORTH, south + STEP),
        east: Math.min(EAST, west + STEP),
      });
    }
  }
  return boxes;
}

function kindFromTags(tags: Record<string, string> | undefined) {
  if (tags?.amenity === "restaurant" || tags?.amenity === "fast_food") return "restaurant" as const;
  if (tags?.tourism === "hotel" || tags?.tourism === "motel" || tags?.tourism === "hostel" || tags?.tourism === "guest_house") {
    return "hotel" as const;
  }
  return null;
}

function placeFromElement(element: Record<string, unknown>): IndexedPlace | null {
  const type = element.type === "node" || element.type === "way" || element.type === "relation" ? element.type : null;
  const osmId = typeof element.id === "number" ? element.id : null;
  const tags = element.tags && typeof element.tags === "object" ? element.tags as Record<string, string> : undefined;
  const kind = kindFromTags(tags);
  const nameHe = cleanPlaceName(tags?.["name:he"]);
  const nameEn = cleanPlaceName(tags?.["name:en"]);
  const nameAr = cleanPlaceName(tags?.["name:ar"]);
  const name = cleanPlaceName(tags?.name) || nameHe || nameEn || nameAr;
  const center = element.center && typeof element.center === "object" ? element.center as { lat?: number; lon?: number } : undefined;
  const lat = typeof element.lat === "number" ? element.lat : center?.lat;
  const lng = typeof element.lon === "number" ? element.lon : center?.lon;
  if (!type || osmId == null || !kind || name.length < 2 || lat == null || lng == null || !validLatLng(lat, lng)) return null;
  const street = [tags?.["addr:street"], tags?.["addr:housenumber"]].filter(Boolean).join(" ");
  return {
    id: `${type}-${osmId}`,
    kind,
    name,
    nameHe,
    nameEn,
    nameAr,
    city: cleanPlaceName(tags?.["addr:city"] || tags?.["addr:city:he"] || tags?.["addr:place"] || ""),
    address: street.slice(0, 120),
    lat,
    lng,
    source: "osm",
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOverpass(query: string) {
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
        signal: AbortSignal.timeout(70_000),
      });
      if (!response.ok) {
        lastError = new Error(`Overpass ${response.status}`);
        continue;
      }
      const data = await response.json() as { elements?: Array<Record<string, unknown>>; remark?: string };
      if (data.remark && !data.elements?.length) {
        lastError = new Error(data.remark);
        continue;
      }
      return data.elements ?? [];
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Overpass unavailable");
}

async function fetchTile(query: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await fetchOverpass(query);
    } catch (error) {
      lastError = error;
      await sleep(800 * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Overpass tile failed");
}

async function fetchOverpassIsrael() {
  const elements: Array<Record<string, unknown>> = [];
  const boxes = tiles();
  for (let index = 0; index < boxes.length; index += 1) {
    const box = boxes[index];
    const chunk = await fetchTile(tileQuery(box.south, box.west, box.north, box.east));
    elements.push(...chunk);
    console.log(`overpass tile ${index + 1}/${boxes.length}: ${chunk.length}`);
    if (index + 1 < boxes.length) await sleep(250);
  }
  return elements;
}

function dedupePlaces(places: IndexedPlace[]) {
  const kept = new Map<string, IndexedPlace>();
  for (const place of places) {
    if (!kept.has(place.id)) kept.set(place.id, place);
  }
  return [...kept.values()];
}

export async function buildOsmPlaceIndex(): Promise<PlaceIndexSnapshot> {
  const elements = await fetchOverpassIsrael();
  const places = dedupePlaces(elements.map(placeFromElement).filter((place): place is IndexedPlace => place != null));
  const restaurants = places.filter((place) => place.kind === "restaurant").length;
  const hotels = places.filter((place) => place.kind === "hotel").length;
  if (restaurants < 500 || hotels < 50) {
    throw new Error(`Israel place refresh looked incomplete (${restaurants} restaurants, ${hotels} hotels)`);
  }
  return {
    refreshedAt: new Date().toISOString(),
    source: "openstreetmap-overpass",
    restaurants,
    hotels,
    osmRestaurants: restaurants,
    osmHotels: hotels,
    fsqRestaurants: 0,
    fsqHotels: 0,
    places,
  };
}

export async function writePlaceSnapshot(snapshot: PlaceIndexSnapshot) {
  const dir = path.join(process.cwd(), "data");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "israel-places.json"), JSON.stringify(snapshot));
}

export async function refreshPlaceIndex() {
  try {
    const snapshot = await buildOsmPlaceIndex();
    await writePlaceSnapshot(snapshot).catch(() => undefined);
    await savePlaceIndex(snapshot).catch(() => undefined);
    return snapshot;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Place index refresh failed";
    await notePlaceIndexError(message);
    return null;
  }
}
