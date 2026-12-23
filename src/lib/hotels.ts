import { sql } from "./db";
import { getBusiness } from "./queries";
import type { Business } from "./types";
import { asNumber, validLatLng } from "./validate";

export type HotelLang = "he" | "en";

export type HotelQuery = {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
  lang: HotelLang;
};

export type HotelSnapshot = {
  id: string;
  name: string;
  city: string;
  address: string;
  description: string;
  lat: number;
  lng: number;
};

type CuratedHotel = {
  id: string;
  name: string;
  nameHe: string;
  city: string;
  cityHe: string;
  address: string;
  addressHe: string;
  lat: number;
  lng: number;
};

const LOCAL_ZOOM = 11;
const HOTEL_CAP = 180;
const CACHE_TTL_MS = 10 * 60_000;
const OVERPASS_TIMEOUT_MS = 15_000;
const USER_AGENT = "SpotPeek/1.0 (hotel map; https://eyeon.apps.grok.bot)";
const OVERPASS_HOSTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
] as const;

const cache = new Map<string, { at: number; ttl: number; hotels: Business[]; zoomHint: boolean }>();

const CURATED: CuratedHotel[] = [
  { id: "biz_hotel_dan_tlv", name: "Dan Tel Aviv", nameHe: "מלון דן תל אביב", city: "Tel Aviv", cityHe: "תל אביב", address: "Hayarkon Street", addressHe: "רחוב הירקון", lat: 32.0793541, lng: 34.7673441 },
  { id: "biz_hotel_hilton_tlv", name: "Hilton Tel Aviv", nameHe: "הילטון תל אביב", city: "Tel Aviv", cityHe: "תל אביב", address: "205 HaYarkon Street", addressHe: "הירקון 205", lat: 32.0895867, lng: 34.770817 },
  { id: "biz_hotel_david_tlv", name: "David InterContinental Tel Aviv", nameHe: "מלון דייויד אינטרקונטיננטל", city: "Tel Aviv", cityHe: "תל אביב", address: "12 Kaufman Street", addressHe: "רחוב קויפמן 12", lat: 32.0653939, lng: 34.7636824 },
  { id: "biz_hotel_dan_panorama_tlv", name: "Dan Panorama Tel Aviv", nameHe: "מלון דן פנורמה תל אביב", city: "Tel Aviv", cityHe: "תל אביב", address: "Kaufman Street", addressHe: "רחוב קויפמן", lat: 32.064731, lng: 34.7632536 },
  { id: "biz_hotel_royal_beach_tlv", name: "Royal Beach Tel Aviv", nameHe: "רויאל ביץ' תל אביב", city: "Tel Aviv", cityHe: "תל אביב", address: "Hayarkon Street", addressHe: "רחוב הירקון", lat: 32.0703892, lng: 34.7643659 },
  { id: "biz_hotel_setai_tlv", name: "The Setai Tel Aviv", nameHe: "סטאי תל אביב", city: "Tel Aviv", cityHe: "תל אביב", address: "Jaffa", addressHe: "יפו", lat: 32.0554233, lng: 34.755636 },
  { id: "biz_hotel_montefiore", name: "Hotel Montefiore", nameHe: "מלון מונטיפיורי", city: "Tel Aviv", cityHe: "תל אביב", address: "Montefiore Street", addressHe: "רחוב מונטיפיורי", lat: 32.0654916, lng: 34.7734464 },
  { id: "biz_hotel_brown_tlv", name: "Brown TLV Hotel", nameHe: "בראון תל אביב", city: "Tel Aviv", cityHe: "תל אביב", address: "Kalisher Street", addressHe: "רחוב קלישר", lat: 32.065452, lng: 34.7701108 },
  { id: "biz_hotel_king_david", name: "King David Hotel", nameHe: "מלון המלך דוד", city: "Jerusalem", cityHe: "ירושלים", address: "23 King David Street", addressHe: "רחוב המלך דוד 23", lat: 31.7743481, lng: 35.2225163 },
  { id: "biz_hotel_waldorf_jlm", name: "Waldorf Astoria Jerusalem", nameHe: "וולדורף אסטוריה ירושלים", city: "Jerusalem", cityHe: "ירושלים", address: "26-28 Agron Street", addressHe: "רחוב אגרון 26-28", lat: 31.7775819, lng: 35.2219188 },
  { id: "biz_hotel_dan_jlm", name: "Dan Jerusalem", nameHe: "דן ירושלים", city: "Jerusalem", cityHe: "ירושלים", address: "Mount Scopus", addressHe: "הר הצופים", lat: 31.7975733, lng: 35.2357072 },
  { id: "biz_hotel_dan_carmel", name: "Dan Carmel Haifa", nameHe: "דן כרמל", city: "Haifa", cityHe: "חיפה", address: "Hanassi Boulevard", addressHe: "שדרות הנשיא", lat: 32.8100043, lng: 34.984995 },
  { id: "biz_hotel_leonardo_haifa", name: "Leonardo Plaza Haifa", nameHe: "מלון לאונרדו פלאזה חיפה", city: "Haifa", cityHe: "חיפה", address: "Carmel Beach", addressHe: "חוף הכרמל", lat: 32.8048843, lng: 34.9567336 },
  { id: "biz_hotel_dan_eilat", name: "Dan Eilat", nameHe: "מלון דן אילת", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.5486357, lng: 34.9651927 },
  { id: "biz_hotel_herods_eilat", name: "Herods Palace Eilat", nameHe: "הרודס פאלאס", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.5482278, lng: 34.9668785 },
  { id: "biz_hotel_sheba_eilat", name: "Hilton Queen of Sheba Eilat", nameHe: "הילטון אילת מלכת שבא", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.5502238, lng: 34.961403 },
  { id: "biz_hotel_king_solomon", name: "Isrotel King Solomon", nameHe: "ישרוטל המלך שלמה", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.5524738, lng: 34.9620179 },
  { id: "biz_hotel_dan_panorama_eilat", name: "Dan Panorama Eilat", nameHe: "דן פנורמה אילת", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.5527202, lng: 34.958583 },
  { id: "biz_hotel_leonardo_eilat", name: "Leonardo Plaza Eilat", nameHe: "לאונרדו פלזה אילת", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.550242, lng: 34.9583942 },
  { id: "biz_hotel_royal_beach_eilat", name: "Royal Beach Eilat", nameHe: "רויאל ביץ' אילת", city: "Eilat", cityHe: "אילת", address: "North Beach", addressHe: "החוף הצפוני", lat: 29.5494057, lng: 34.963315 },
  { id: "biz_plaza", name: "The Plaza Hotel", nameHe: "מלון דה פלאזה", city: "New York", cityHe: "ניו יורק", address: "768 5th Ave", addressHe: "השדרה החמישית 768", lat: 40.7644598, lng: -73.9744941 },
  { id: "biz_hotel_waldorf_nyc", name: "Waldorf Astoria New York", nameHe: "וולדורף אסטוריה ניו יורק", city: "New York", cityHe: "ניו יורק", address: "301 Park Avenue", addressHe: "פארק אווניו 301", lat: 40.756502, lng: -73.9733616 },
  { id: "biz_hotel_ritz_london", name: "The Ritz London", nameHe: "הריץ לונדון", city: "London", cityHe: "לונדון", address: "150 Piccadilly", addressHe: "פיקדילי 150", lat: 51.5071911, lng: -0.1414246 },
  { id: "biz_hotel_ritz_paris", name: "Ritz Paris", nameHe: "ריץ פריז", city: "Paris", cityHe: "פריז", address: "15 Place Vendome", addressHe: "כיכר ונדום 15", lat: 48.8679688, lng: 2.3288445 },
  { id: "biz_hotel_george_v", name: "Four Seasons Hotel George V", nameHe: "פור סיזנס ג'ורג' החמישי", city: "Paris", cityHe: "פריז", address: "31 Avenue George V", addressHe: "שדרות ג'ורג' החמישי 31", lat: 48.868784, lng: 2.3006774 },
  { id: "biz_hotel_burj", name: "Burj Al Arab", nameHe: "בורג' אל ערב", city: "Dubai", cityHe: "דובאי", address: "Jumeirah Street", addressHe: "רחוב ג'ומיירה", lat: 25.1414332, lng: 55.1851505 },
  { id: "biz_hotel_marina_bay", name: "Marina Bay Sands", nameHe: "מרינה ביי סנדס", city: "Singapore", cityHe: "סינגפור", address: "10 Bayfront Avenue", addressHe: "בייפרונט אווניו 10", lat: 1.2836965, lng: 103.8607226 },
  { id: "biz_hotel_raffles", name: "Raffles Singapore", nameHe: "ראפלס סינגפור", city: "Singapore", cityHe: "סינגפור", address: "1 Beach Road", addressHe: "ביץ' רואד 1", lat: 1.2946815, lng: 103.8546412 },
  { id: "biz_hotel_peninsula_tokyo", name: "The Peninsula Tokyo", nameHe: "הפנינסולה טוקיו", city: "Tokyo", cityHe: "טוקיו", address: "1-8-1 Yurakucho", addressHe: "יוראקוצ'ו", lat: 35.6745325, lng: 139.7607169 },
  { id: "biz_hotel_park_hyatt_tokyo", name: "Park Hyatt Tokyo", nameHe: "פארק היאט טוקיו", city: "Tokyo", cityHe: "טוקיו", address: "Shinjuku", addressHe: "שינג'וקו", lat: 35.6851358, lng: 139.6909607 },
  { id: "biz_hotel_peninsula_hk", name: "The Peninsula Hong Kong", nameHe: "הפנינסולה הונג קונג", city: "Hong Kong", cityHe: "הונג קונג", address: "Salisbury Road", addressHe: "סולסברי רואד", lat: 22.295066, lng: 114.1717888 },
  { id: "biz_hotel_arts_bcn", name: "Hotel Arts Barcelona", nameHe: "הוטל ארטס ברצלונה", city: "Barcelona", cityHe: "ברצלונה", address: "Marina 19-21", addressHe: "מרינה 19-21", lat: 41.3868915, lng: 2.1962221 },
  { id: "biz_hotel_w_bcn", name: "W Barcelona", nameHe: "W ברצלונה", city: "Barcelona", cityHe: "ברצלונה", address: "Placa de la Rosa dels Vents", addressHe: "ברצלונטה", lat: 41.3687888, lng: 2.1900468 },
  { id: "biz_hotel_paris_monaco", name: "Hotel de Paris Monte-Carlo", nameHe: "אוטל דה פארי מונקו", city: "Monaco", cityHe: "מונקו", address: "Place du Casino", addressHe: "כיכר הקזינו", lat: 43.7390094, lng: 7.4274682 },
  { id: "biz_hotel_bellagio", name: "Bellagio", nameHe: "בלאג'יו", city: "Las Vegas", cityHe: "לאס וגאס", address: "3600 Las Vegas Boulevard", addressHe: "לאס וגאס בולווארד 3600", lat: 36.1131149, lng: -115.1770065 },
  { id: "biz_hotel_fontainebleau", name: "Fontainebleau Miami Beach", nameHe: "פונטנבלו מיאמי ביץ'", city: "Miami", cityHe: "מיאמי", address: "4441 Collins Avenue", addressHe: "קולינס אווניו 4441", lat: 25.8180847, lng: -80.1220423 },
  { id: "biz_hotel_copacabana", name: "Copacabana Palace", nameHe: "קופקבנה פאלאס", city: "Rio de Janeiro", cityHe: "ריו דה ז'ניירו", address: "Avenida Atlantica 1702", addressHe: "אוונידה אטלנטיקה 1702", lat: -22.9670132, lng: -43.1791849 },
];

export function isHotelLang(value: unknown): value is HotelLang {
  return value === "he" || value === "en";
}

export function isPersistableHotelId(id: string) {
  return /^biz_(plaza|hotel_[a-z0-9_]+|osm_[nwr]_[0-9]+)$/.test(id);
}

export function parseHotelQuery(params: URLSearchParams): HotelQuery | null {
  const south = asNumber(params.get("south"));
  const west = asNumber(params.get("west"));
  const north = asNumber(params.get("north"));
  const east = asNumber(params.get("east"));
  const zoom = asNumber(params.get("zoom")) ?? 2;
  const lang = isHotelLang(params.get("lang")) ? params.get("lang") : "en";
  if (south == null || west == null || north == null || east == null) return null;
  if (!validLatLng(south, west) || !validLatLng(north, east)) return null;
  if (south >= north || west >= east) return null;
  if (zoom < 0 || zoom > 22) return null;
  return { south, west, north, east, zoom, lang: lang as HotelLang };
}

export function parseHotelSnapshot(value: unknown): HotelSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  if (!isPersistableHotelId(id)) return null;
  const name = clip(body.name, 2, 80);
  const city = clip(body.city, 2, 40) ?? "Nearby";
  const address = clip(body.address, 2, 80) ?? city;
  const description = clip(body.description, 8, 180) ?? "Hotel listed from OpenStreetMap.";
  const lat = asNumber(body.lat);
  const lng = asNumber(body.lng);
  if (!name || lat == null || lng == null || !validLatLng(lat, lng)) return null;
  return { id, name: name.slice(0, 60), city, address, description, lat, lng };
}

export async function loadHotels(query: HotelQuery): Promise<{ hotels: Business[]; zoomHint: boolean }> {
  const key = cacheKey(query);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < cached.ttl) {
    return { hotels: await withSavedRatings(cached.hotels, query.lang), zoomHint: cached.zoomHint };
  }

  const wide = query.zoom < LOCAL_ZOOM || spanTooWide(query);
  let hotels: Business[] = [];
  let zoomHint = wide;
  let ttl = CACHE_TTL_MS;

  if (!wide) {
    const osm = await fetchOverpassHotels(query);
    if (osm.length) hotels = osm;
    else {
      hotels = curatedInBox(query, true);
      zoomHint = hotels.length === 0;
      ttl = 0;
    }
  } else {
    hotels = curatedHotels(query.lang);
  }

  hotels = await mergeSavedHotels(hotels, query, wide);
  hotels = hotels.slice(0, HOTEL_CAP).map((hotel) => unratedIfNeeded(hotel));
  cache.set(key, { at: Date.now(), ttl, hotels, zoomHint });
  return { hotels: await withSavedRatings(hotels, query.lang), zoomHint };
}

export async function persistHotel(snapshot: HotelSnapshot, userId: string): Promise<Business | null> {
  const existing = await getBusiness(snapshot.id);
  if (existing) return existing;
  await sql(
    `insert into businesses (id, name, category, city, address, description, lat, lng, created_by)
     values ($1,$2,'Hotels',$3,$4,$5,$6,$7,$8)
     on conflict (id) do nothing`,
    [snapshot.id, snapshot.name, snapshot.city, snapshot.address, snapshot.description, snapshot.lat, snapshot.lng, userId],
  );
  return getBusiness(snapshot.id);
}

export async function ensureHotelPersisted(id: string, snapshot: unknown, userId: string): Promise<Business | null> {
  const existing = await getBusiness(id);
  if (existing) return existing;
  const parsed = parseHotelSnapshot(snapshot);
  if (!parsed || parsed.id !== id) return null;
  return persistHotel(parsed, userId);
}

function curatedHotels(lang: HotelLang): Business[] {
  return CURATED.map((hotel) => curatedToBusiness(hotel, lang));
}

function curatedInBox(query: HotelQuery, pad: boolean): Business[] {
  const south = pad ? query.south - 0.08 : query.south;
  const west = pad ? query.west - 0.08 : query.west;
  const north = pad ? query.north + 0.08 : query.north;
  const east = pad ? query.east + 0.08 : query.east;
  return curatedHotels(query.lang).filter(
    (hotel) => hotel.lat >= south && hotel.lat <= north && hotel.lng >= west && hotel.lng <= east,
  );
}

function curatedToBusiness(hotel: CuratedHotel, lang: HotelLang): Business {
  return {
    id: hotel.id,
    name: lang === "he" ? hotel.nameHe : hotel.name,
    category: "Hotels",
    city: lang === "he" ? hotel.cityHe : hotel.city,
    address: lang === "he" ? hotel.addressHe : hotel.address,
    description: lang === "he" ? "מלון אמיתי. עדיין אין דירוג ב-SpotPeek." : "Real hotel. No SpotPeek rating yet.",
    lat: hotel.lat,
    lng: hotel.lng,
    createdBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    avgRating: 0,
    reviewCount: 0,
  };
}

async function fetchOverpassHotels(query: HotelQuery): Promise<Business[]> {
  const bbox = `${query.south},${query.west},${query.north},${query.east}`;
  const overpass = `[out:json][timeout:8];
(
  node["tourism"~"^(hotel|resort|motel)$"]["name"](${bbox});
  way["tourism"~"^(hotel|resort|motel)$"]["name"](${bbox});
  relation["tourism"~"^(hotel|resort|motel)$"]["name"](${bbox});
);
out center tags ${HOTEL_CAP + 40};`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const hosts = OVERPASS_HOSTS.map((host) => queryOverpassHost(host, overpass, query.lang));
    try {
      return await Promise.any(hosts);
    } catch {
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return [];
}

async function queryOverpassHost(host: string, overpass: string, lang: HotelLang): Promise<Business[]> {
  const response = await fetch(host, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "User-Agent": USER_AGENT,
    },
    body: new URLSearchParams({ data: overpass }),
    cache: "no-store",
    signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Overpass unavailable");
  const text = await response.text();
  if (!text.trim().startsWith("{")) throw new Error("Overpass unavailable");
  const data = JSON.parse(text) as { elements?: OverpassElement[] };
  const hotels = (data.elements ?? [])
    .map((element) => overpassToBusiness(element, lang))
    .filter((hotel): hotel is Business => hotel != null);
  if (!hotels.length) throw new Error("Overpass empty");
  return dedupe(hotels).slice(0, HOTEL_CAP);
}

type OverpassElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

function overpassToBusiness(element: OverpassElement, lang: HotelLang): Business | null {
  const tags = element.tags ?? {};
  const type = element.type === "way" || element.type === "relation" ? element.type[0] : "n";
  if (!element.id || (type !== "n" && type !== "w" && type !== "r")) return null;
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (lat == null || lng == null || !validLatLng(lat, lng)) return null;
  const name = hotelName(tags, lang);
  if (!name) return null;
  const city = clip(tags["addr:city"] || tags["addr:town"] || tags["addr:suburb"] || tags["is_in:city"], 2, 40) ?? (lang === "he" ? "באזור" : "Nearby");
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const address = clip(street || tags["addr:full"] || city, 2, 80) ?? city;
  const kind = tags.tourism === "resort" ? (lang === "he" ? "אתר נופש" : "Resort") : tags.tourism === "motel" ? (lang === "he" ? "מוטל" : "Motel") : lang === "he" ? "מלון" : "Hotel";
  return {
    id: `biz_osm_${type}_${element.id}`,
    name,
    category: "Hotels",
    city,
    address,
    description: lang === "he" ? `${kind} ממפת OpenStreetMap. עדיין אין דירוג.` : `${kind} from OpenStreetMap. No SpotPeek rating yet.`,
    lat,
    lng,
    createdBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    avgRating: 0,
    reviewCount: 0,
  };
}

function hotelName(tags: Record<string, string>, lang: HotelLang) {
  const raw = lang === "he" ? tags["name:he"] || tags.name || tags["name:en"] : tags["name:en"] || tags.name || tags["name:he"];
  return clip(raw, 2, 80);
}

async function mergeSavedHotels(hotels: Business[], query: HotelQuery, wide: boolean) {
  const saved = await listSavedHotels();
  const merged = [...hotels];
  for (const hotel of saved) {
    const inView = wide || (hotel.lat >= query.south && hotel.lat <= query.north && hotel.lng >= query.west && hotel.lng <= query.east);
    if (!inView) continue;
    const index = merged.findIndex((item) => item.id === hotel.id || nearby(item, hotel));
    if (index >= 0) merged[index] = { ...merged[index], ...pickSaved(hotel, merged[index], query.lang) };
    else merged.push(localizeSaved(hotel, query.lang));
  }
  return dedupe(merged);
}

async function withSavedRatings(hotels: Business[], lang: HotelLang) {
  const saved = await listSavedHotels();
  return hotels.map((hotel) => {
    const match = saved.find((item) => item.id === hotel.id || nearby(item, hotel));
    if (!match) return unratedIfNeeded(hotel);
    return { ...hotel, ...pickSaved(match, hotel, lang) };
  });
}

function pickSaved(saved: Business, current: Business, lang: HotelLang): Partial<Business> {
  return {
    id: saved.reviewCount > 0 || saved.id === current.id ? saved.id : current.id,
    avgRating: saved.avgRating,
    reviewCount: saved.reviewCount,
    name: current.name || localizeSaved(saved, lang).name,
  };
}

function localizeSaved(hotel: Business, lang: HotelLang) {
  const curated = CURATED.find((item) => item.id === hotel.id);
  if (!curated) return hotel;
  return { ...hotel, ...curatedToBusiness(curated, lang), avgRating: hotel.avgRating, reviewCount: hotel.reviewCount };
}

async function listSavedHotels(): Promise<Business[]> {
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
     where b.category = 'Hotels'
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

function unratedIfNeeded(hotel: Business): Business {
  if (hotel.reviewCount > 0) return hotel;
  return { ...hotel, avgRating: 0, reviewCount: 0 };
}

function dedupe(hotels: Business[]) {
  const kept: Business[] = [];
  for (const hotel of hotels) {
    if (kept.some((item) => item.id === hotel.id || nearby(item, hotel))) continue;
    kept.push(hotel);
  }
  return kept;
}

function nearby(a: Business, b: Business) {
  return Math.abs(a.lat - b.lat) < 0.0008 && Math.abs(a.lng - b.lng) < 0.0008;
}

function spanTooWide(query: HotelQuery) {
  return query.north - query.south > 1.6 || query.east - query.west > 1.6;
}

function cacheKey(query: HotelQuery) {
  const round = (value: number) => value.toFixed(3);
  return [round(query.south), round(query.west), round(query.north), round(query.east), Math.floor(query.zoom), query.lang].join(":");
}

function clip(value: unknown, min: number, max: number) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < min) return null;
  return text.slice(0, max);
}
