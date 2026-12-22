import { sql } from "./db";
import type { MediaKind, RequestType } from "./types";

const SEED_USERS = [
  { id: "usr_seed_aiko", name: "Aiko M." },
  { id: "usr_seed_noah", name: "Noah R." },
  { id: "usr_seed_lea", name: "Lea B." },
  { id: "usr_seed_omar", name: "Omar K." },
  { id: "usr_seed_mia", name: "Mia C." },
  { id: "usr_seed_jonas", name: "Jonas P." },
];

const BUSINESSES = [
  {
    id: "biz_ichiran",
    name: "Ichiran Shibuya",
    category: "Restaurants",
    city: "Tokyo",
    address: "1-22-7 Jinnan, Shibuya",
    description: "Solo ramen booths just off the scramble. Famous for the line out the door at dinner.",
    lat: 35.6612,
    lng: 139.6984,
  },
  {
    id: "biz_shibuya_sky",
    name: "Shibuya Sky Deck Cafe",
    category: "Cafes",
    city: "Tokyo",
    address: "Shibuya Scramble Square, 2-24-12",
    description: "Rooftop coffee with a full view of the crossing and the evening neon.",
    lat: 35.6585,
    lng: 139.7022,
  },
  {
    id: "biz_katz",
    name: "Katz's Delicatessen",
    category: "Restaurants",
    city: "New York",
    address: "205 E Houston St",
    description: "Classic Lower East Side deli. Pastrami counter, ticket system, usually a wait.",
    lat: 40.7223,
    lng: -73.9874,
  },
  {
    id: "biz_plaza",
    name: "The Plaza Hotel",
    category: "Hotels",
    city: "New York",
    address: "768 5th Ave",
    description: "Landmark hotel facing Central Park. Lobby tea and Fifth Avenue arrivals.",
    lat: 40.7645,
    lng: -73.9744,
  },
  {
    id: "biz_flore",
    name: "Café de Flore",
    category: "Cafes",
    city: "Paris",
    address: "172 Boulevard Saint-Germain",
    description: "Historic Left Bank terrace. Watch the sidewalk crowd and whether tables are open.",
    lat: 48.8541,
    lng: 2.3326,
  },
  {
    id: "biz_shakespeare",
    name: "Shakespeare and Company",
    category: "Shops",
    city: "Paris",
    address: "37 Rue de la Bûcherie",
    description: "English-language bookstore facing Notre-Dame. Often a queue on the cobbles.",
    lat: 48.8526,
    lng: 2.3471,
  },
  {
    id: "biz_borough",
    name: "Borough Market",
    category: "Attractions",
    city: "London",
    address: "8 Southwark St",
    description: "Covered food market by London Bridge. Lunch crowds peak hard on weekdays.",
    lat: 51.5055,
    lng: -0.091,
  },
  {
    id: "biz_carmel",
    name: "Carmel Market Hummus Bar",
    category: "Restaurants",
    city: "Tel Aviv",
    address: "Carmel Market, HaCarmel St",
    description: "Market counter for warm hummus and tehina. Busy from late morning through sunset.",
    lat: 32.0684,
    lng: 34.769,
  },
  {
    id: "biz_opera_bar",
    name: "Opera Bar",
    category: "Restaurants",
    city: "Sydney",
    address: "Sydney Opera House, Lower Concourse",
    description: "Harbour-side drinks under the Opera House sails. Golden hour fills the terrace.",
    lat: -33.858,
    lng: 151.2145,
  },
  {
    id: "biz_icebergs",
    name: "Bondi Icebergs",
    category: "Attractions",
    city: "Sydney",
    address: "1 Notts Ave, Bondi Beach",
    description: "Ocean pool and club on the south end of Bondi. Check swell, crowds, and wind.",
    lat: -33.8946,
    lng: 151.2743,
  },
];

const REVIEWS = [
  { id: "rev_1", businessId: "biz_ichiran", userId: "usr_seed_aiko", stars: 5, body: "Broth was perfect and the booths kept things calm even with a line." },
  { id: "rev_2", businessId: "biz_ichiran", userId: "usr_seed_noah", stars: 4, body: "Worth it, but expect 20 minutes after 7pm." },
  { id: "rev_3", businessId: "biz_flore", userId: "usr_seed_lea", stars: 4, body: "Terrace people-watching is the whole point. Coffee is fine." },
  { id: "rev_4", businessId: "biz_flore", userId: "usr_seed_mia", stars: 5, body: "Sunny tables opened up after 4. Great light." },
  { id: "rev_5", businessId: "biz_katz", userId: "usr_seed_noah", stars: 5, body: "Pastrami still lives up to the hype. Ticket line moved fast." },
  { id: "rev_6", businessId: "biz_borough", userId: "usr_seed_jonas", stars: 4, body: "Packed at noon, easier after 2. Great produce stalls." },
  { id: "rev_7", businessId: "biz_opera_bar", userId: "usr_seed_mia", stars: 5, body: "Harbour view at sunset is unbeatable." },
  { id: "rev_8", businessId: "biz_carmel", userId: "usr_seed_omar", stars: 5, body: "Warm hummus, fast counter, market energy all around." },
  { id: "rev_9", businessId: "biz_shakespeare", userId: "usr_seed_lea", stars: 5, body: "Tiny, charming, and the upstairs reading nook is quiet." },
  { id: "rev_10", businessId: "biz_icebergs", userId: "usr_seed_jonas", stars: 4, body: "Pool was open, wind picked up after lunch." },
  { id: "rev_11", businessId: "biz_plaza", userId: "usr_seed_noah", stars: 4, body: "Lobby is gorgeous. Fifth Avenue entrance was busy." },
  { id: "rev_12", businessId: "biz_shibuya_sky", userId: "usr_seed_aiko", stars: 4, body: "Best rain view of the scramble if you can get a window seat." },
];

type SeedRequest = {
  id: string;
  requesterId: string;
  businessId: string | null;
  lat: number;
  lng: number;
  placeName: string;
  prompt: string;
  bounty: number;
  requestType?: RequestType;
  mediaKind?: MediaKind;
  status: "open" | "fulfilled";
  photographerId?: string;
  photoUrl?: string;
  posterUrl?: string;
  locationMode?: "gps" | "demo";
  ageMinutes?: number;
  reviewStars?: number;
  reviewBody?: string;
};

const REQUESTS: SeedRequest[] = [
  {
    id: "req_tokyo_crowd",
    requesterId: "usr_seed_noah",
    businessId: null,
    lat: 35.6595,
    lng: 139.7005,
    placeName: "Shibuya Crossing, Tokyo",
    prompt: "How packed is the scramble right now?",
    bounty: 500,
    requestType: "special_request",
    mediaKind: "photo",
    status: "open",
  },
  {
    id: "req_ichiran_line",
    requesterId: "usr_seed_mia",
    businessId: "biz_ichiran",
    lat: 35.6612,
    lng: 139.6984,
    placeName: "Ichiran Shibuya, Tokyo",
    prompt: "Is there a line right now?",
    bounty: 300,
    status: "open",
  },
  {
    id: "req_nyc_times",
    requesterId: "usr_seed_lea",
    businessId: null,
    lat: 40.758,
    lng: -73.9855,
    placeName: "Times Square, New York",
    prompt: "Show the evening crowd and billboard glow.",
    bounty: 1000,
    status: "open",
  },
  {
    id: "req_flore_patio",
    requesterId: "usr_seed_jonas",
    businessId: "biz_flore",
    lat: 48.8541,
    lng: 2.3326,
    placeName: "Café de Flore, Paris",
    prompt: "How full is the patio?",
    bounty: 500,
    requestType: "special_request",
    mediaKind: "photo",
    status: "open",
  },
  {
    id: "req_london_bridge",
    requesterId: "usr_seed_aiko",
    businessId: null,
    lat: 51.5055,
    lng: -0.0754,
    placeName: "Tower Bridge, London",
    prompt: "What's the weather over the Thames right now?",
    bounty: 300,
    status: "open",
  },
  {
    id: "req_tlv_beach",
    requesterId: "usr_seed_omar",
    businessId: null,
    lat: 32.0809,
    lng: 34.767,
    placeName: "Gordon Beach, Tel Aviv",
    prompt: "Is the beach busy before sunset?",
    bounty: 500,
    requestType: "special_request",
    mediaKind: "photo",
    status: "open",
  },
  {
    id: "req_sydney_opera",
    requesterId: "usr_seed_mia",
    businessId: "biz_opera_bar",
    lat: -33.8568,
    lng: 151.2153,
    placeName: "Sydney Opera House",
    prompt: "How crowded is the harbour forecourt?",
    bounty: 1000,
    status: "open",
  },
  {
    id: "req_rio",
    requesterId: "usr_seed_lea",
    businessId: null,
    lat: -22.9711,
    lng: -43.1822,
    placeName: "Copacabana, Rio de Janeiro",
    prompt: "Show the beach and sky this afternoon.",
    bounty: 300,
    status: "open",
  },
  {
    id: "req_tokyo_rain",
    requesterId: "usr_seed_noah",
    businessId: "biz_shibuya_sky",
    lat: 35.6595,
    lng: 139.7005,
    placeName: "Shibuya Crossing, Tokyo",
    prompt: "Is it raining on the scramble?",
    bounty: 500,
    status: "fulfilled",
    photographerId: "usr_seed_aiko",
    photoUrl: "/seed/tokyo-rain.jpg",
    locationMode: "gps",
  },
  {
    id: "req_paris_cafe",
    requesterId: "usr_seed_jonas",
    businessId: "biz_flore",
    lat: 48.8541,
    lng: 2.3326,
    placeName: "Café de Flore, Paris",
    prompt: "Show the terrace this afternoon.",
    bounty: 300,
    status: "fulfilled",
    photographerId: "usr_seed_lea",
    photoUrl: "/seed/paris-cafe.jpg",
    locationMode: "gps",
  },
  {
    id: "req_nyc_park",
    requesterId: "usr_seed_mia",
    businessId: "biz_plaza",
    lat: 40.7829,
    lng: -73.9654,
    placeName: "Central Park, New York",
    prompt: "How busy is the park path this morning?",
    bounty: 500,
    status: "fulfilled",
    photographerId: "usr_seed_noah",
    photoUrl: "/seed/nyc-park.jpg",
    locationMode: "gps",
  },
  {
    id: "req_sydney_harbour",
    requesterId: "usr_seed_lea",
    businessId: "biz_opera_bar",
    lat: -33.8568,
    lng: 151.2153,
    placeName: "Sydney Harbour",
    prompt: "Capture the harbour light right now.",
    bounty: 1000,
    status: "fulfilled",
    photographerId: "usr_seed_mia",
    photoUrl: "/seed/sydney-harbour.jpg",
    locationMode: "gps",
  },
  {
    id: "req_london_market",
    requesterId: "usr_seed_aiko",
    businessId: "biz_borough",
    lat: 51.5055,
    lng: -0.091,
    placeName: "Borough Market, London",
    prompt: "How packed is the market hall?",
    bounty: 500,
    status: "fulfilled",
    photographerId: "usr_seed_jonas",
    photoUrl: "/seed/london-market.jpg",
    locationMode: "gps",
  },
  {
    id: "req_tlv_sunset",
    requesterId: "usr_seed_omar",
    businessId: null,
    lat: 32.0809,
    lng: 34.767,
    placeName: "Tel Aviv Promenade",
    prompt: "Show the sunset on the promenade.",
    bounty: 500,
    status: "fulfilled",
    photographerId: "usr_seed_omar",
    photoUrl: "/seed/telaviv-sunset.jpg",
    locationMode: "demo",
  },
];

let seeding: Promise<void> | null = null;

export async function ensureSeeded() {
  if (!seeding) {
    seeding = seed().catch((error) => {
      seeding = null;
      throw error;
    });
  }
  await seeding;
  await ensureTierExamples();
  await ensureReviewExamples();
  await refreshSeedExpiry();
}

async function seed() {
  const existing = await sql<{ value: string }>(`select value from app_meta where key = 'seeded'`);
  if (existing[0]?.value === "1") return;

  for (const user of SEED_USERS) {
    await sql(
      `insert into users (id, display_name, wallet_cents) values ($1, $2, 5000)
       on conflict (id) do nothing`,
      [user.id, user.name],
    );
  }

  for (const biz of BUSINESSES) {
    await sql(
      `insert into businesses (id, name, category, city, address, description, lat, lng, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (id) do nothing`,
      [biz.id, biz.name, biz.category, biz.city, biz.address, biz.description, biz.lat, biz.lng, "usr_seed_lea"],
    );
  }

  for (const review of REVIEWS) {
    await sql(
      `insert into reviews (id, business_id, user_id, stars, body)
       values ($1,$2,$3,$4,$5)
       on conflict (business_id, user_id) do nothing`,
      [review.id, review.businessId, review.userId, review.stars, review.body],
    );
  }

  for (const req of REQUESTS) {
    await insertSeedRequest(req);
  }

  await sql(
    `insert into app_meta (key, value) values ('seeded', '1')
     on conflict (key) do update set value = excluded.value`,
  );
}

const TIER_REQUESTS: SeedRequest[] = [
  {
    id: "req_free_photo_london",
    requesterId: "usr_seed_aiko",
    businessId: null,
    lat: 51.5007,
    lng: -0.1246,
    placeName: "Westminster, London",
    prompt: "Is Big Ben visible through the clouds right now?",
    bounty: 0,
    requestType: "free_photo",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 12,
  },
  {
    id: "req_paid1_times",
    requesterId: "usr_seed_noah",
    businessId: null,
    lat: 40.7614,
    lng: -73.9776,
    placeName: "Rockefeller Center, New York",
    prompt: "Show whether the plaza by the rink is crowded.",
    bounty: 100,
    requestType: "paid_photo_1",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 14,
  },
  {
    id: "req_special_flore",
    requesterId: "usr_seed_lea",
    businessId: "biz_flore",
    lat: 48.8534,
    lng: 2.3348,
    placeName: "Café de Flore, Paris",
    prompt: "How full is the patio right now?",
    bounty: 500,
    requestType: "special_request",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 16,
  },
  {
    id: "req_free_video_tlv",
    requesterId: "usr_seed_omar",
    businessId: null,
    lat: 32.0853,
    lng: 34.7818,
    placeName: "Tel Aviv Port",
    prompt: "Send a short live clip of the port promenade.",
    bounty: 0,
    requestType: "free_video",
    mediaKind: "video",
    status: "open",
    ageMinutes: 18,
  },
  {
    id: "req_paid_video_tokyo",
    requesterId: "usr_seed_mia",
    businessId: "biz_shibuya_sky",
    lat: 35.6938,
    lng: 139.7034,
    placeName: "Shinjuku, Tokyo",
    prompt: "Record a few seconds of the Shinjuku streets.",
    bounty: 1500,
    requestType: "paid_video",
    mediaKind: "video",
    status: "open",
    ageMinutes: 20,
  },
  {
    id: "req_fulfilled_free_video",
    requesterId: "usr_seed_jonas",
    businessId: "biz_flore",
    lat: 48.8541,
    lng: 2.3326,
    placeName: "Café de Flore, Paris",
    prompt: "Show the terrace in a short clip.",
    bounty: 0,
    requestType: "free_video",
    mediaKind: "video",
    status: "fulfilled",
    photographerId: "usr_seed_lea",
    photoUrl: "/seed/paris-terrace.mp4",
    posterUrl: "/seed/paris-terrace.jpg",
    locationMode: "gps",
  },
  {
    id: "req_fulfilled_paid_video",
    requesterId: "usr_seed_noah",
    businessId: "biz_ichiran",
    lat: 35.6595,
    lng: 139.7005,
    placeName: "Shibuya Crossing, Tokyo",
    prompt: "Capture the rainy crossing on video.",
    bounty: 800,
    requestType: "paid_video",
    mediaKind: "video",
    status: "fulfilled",
    photographerId: "usr_seed_aiko",
    photoUrl: "/seed/tokyo-night.mp4",
    posterUrl: "/seed/tokyo-night.jpg",
    locationMode: "gps",
  },
];

async function insertSeedRequest(req: SeedRequest) {
  const fulfilled = req.status === "fulfilled";
  await sql(
    `insert into requests (
       id, requester_id, business_id, lat, lng, place_name, prompt, bounty_cents, request_type, media_kind, status,
       expires_at, created_at, fulfilled_at, photographer_id, photo_url, poster_url, capture_lat, capture_lng,
       location_mode, captured_at, review_stars, review_body
     ) values (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
       now() + interval '7 days',
       now() - ($17 || ' minutes')::interval,
       case when $12 then now() - interval '40 minutes' else null end,
       $13,$14,$15,$4,$5,$16,
       case when $12 then now() - interval '40 minutes' else null end,
       $18,$19
     )
     on conflict (id) do nothing`,
    [
      req.id,
      req.requesterId,
      req.businessId,
      req.lat,
      req.lng,
      req.placeName,
      req.prompt,
      req.bounty,
      req.requestType ?? "special_request",
      req.mediaKind ?? "photo",
      req.status,
      fulfilled,
      req.photographerId ?? null,
      req.photoUrl ?? null,
      req.posterUrl ?? null,
      req.locationMode ?? null,
      String(req.ageMinutes ?? 180),
      req.reviewStars ?? null,
      req.reviewBody ?? null,
    ],
  );
}

async function ensureTierExamples() {
  for (const req of TIER_REQUESTS) {
    await insertSeedRequest(req);
    if (req.status !== "open") continue;
    await sql(
      `update requests
       set lat = $2, lng = $3, place_name = $4, prompt = $5, bounty_cents = $6,
           request_type = $7, media_kind = $8,
           created_at = now() - ($9 || ' minutes')::interval
       where id = $1 and status = 'open' and photographer_id is null`,
      [
        req.id,
        req.lat,
        req.lng,
        req.placeName,
        req.prompt,
        req.bounty,
        req.requestType ?? "special_request",
        req.mediaKind ?? "photo",
        String(req.ageMinutes ?? 12),
      ],
    );
  }
}

const REVIEW_REQUESTS: SeedRequest[] = [
  {
    id: "req_review_ichiran",
    requesterId: "usr_seed_mia",
    businessId: "biz_ichiran",
    lat: 35.6646,
    lng: 139.6948,
    placeName: "Ichiran Shibuya, Tokyo",
    prompt: "Need a live take on wait time, broth, and how busy the booths are.",
    bounty: 500,
    requestType: "business_review",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 10,
  },
  {
    id: "req_review_borough_free",
    requesterId: "usr_seed_jonas",
    businessId: "biz_borough",
    lat: 51.5084,
    lng: -0.0864,
    placeName: "Borough Market, London",
    prompt: "Please review the market hall crowd, stall quality, and cleanliness.",
    bounty: 0,
    requestType: "business_review",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 11,
  },
  {
    id: "req_review_katz_fulfilled",
    requesterId: "usr_seed_noah",
    businessId: "biz_katz",
    lat: 40.7223,
    lng: -73.9874,
    placeName: "Katz's Delicatessen, New York",
    prompt: "Live review of the pastrami counter, wait, and room.",
    bounty: 300,
    requestType: "business_review",
    mediaKind: "photo",
    status: "fulfilled",
    photographerId: "usr_seed_lea",
    locationMode: "gps",
    reviewStars: 5,
    reviewBody: "Ticket line moved quickly, pastrami was hot, and the counter stayed clean even at lunch.",
  },
];

async function ensureReviewExamples() {
  for (const req of REVIEW_REQUESTS) {
    await insertSeedRequest(req);
    if (req.status === "open") {
      await sql(
        `update requests
         set lat = $2, lng = $3, place_name = $4, prompt = $5, bounty_cents = $6,
             request_type = 'business_review', media_kind = 'photo',
             created_at = now() - ($7 || ' minutes')::interval
         where id = $1 and status = 'open' and photographer_id is null`,
        [req.id, req.lat, req.lng, req.placeName, req.prompt, req.bounty, String(req.ageMinutes ?? 10)],
      );
    }
  }
  await sql(
    `insert into reviews (
       id, business_id, user_id, stars, body, live_verified, media_url, media_kind, request_id, location_mode, captured_at
     ) values (
       'rev_live_katz', 'biz_katz', 'usr_seed_lea', 5,
       'Ticket line moved quickly, pastrami was hot, and the counter stayed clean even at lunch.',
       true, null, null, 'req_review_katz_fulfilled', 'gps', now() - interval '40 minutes'
     )
     on conflict (business_id, user_id) do update set
       stars = excluded.stars,
       body = excluded.body,
       live_verified = true,
       media_url = excluded.media_url,
       media_kind = excluded.media_kind,
       request_id = excluded.request_id,
       location_mode = excluded.location_mode,
       captured_at = excluded.captured_at`,
  );
}

async function refreshSeedExpiry() {
  const ids = [...REQUESTS, ...TIER_REQUESTS, ...REVIEW_REQUESTS].map((req) => req.id);
  const placeholders = ids.map((_, index) => `$${index + 1}`).join(", ");
  await sql(
    `update requests
     set expires_at = now() + interval '7 days', status = 'open'
     where id in (${placeholders})
       and photographer_id is null
       and status in ('open', 'expired')
       and expires_at < now() + interval '12 hours'`,
    ids,
  );
}
