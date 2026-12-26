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

type SeedRequest = {
  id: string;
  requesterId: string;
  lat: number;
  lng: number;
  placeName: string;
  prompt: string;
  bounty: number;
  requestType: RequestType;
  mediaKind: MediaKind;
  status: "open" | "fulfilled";
  photographerId?: string;
  photoUrl?: string;
  posterUrl?: string;
  locationMode?: "gps" | "demo";
  ageMinutes?: number;
  headingDeg?: number;
};

const REQUESTS: SeedRequest[] = [
  {
    id: "req_free_photo_london",
    requesterId: "usr_seed_aiko",
    lat: 51.5007,
    lng: -0.1246,
    placeName: "Westminster, London",
    prompt: "Is Big Ben visible through the clouds right now?",
    bounty: 0,
    requestType: "free_photo",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 12,
    headingDeg: 45,
  },
  {
    id: "req_paid1_times",
    requesterId: "usr_seed_noah",
    lat: 40.7614,
    lng: -73.9776,
    placeName: "Rockefeller Center, New York",
    prompt: "Show whether the plaza by the rink is crowded.",
    bounty: 100,
    requestType: "paid_photo_1",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 14,
    headingDeg: 270,
  },
  {
    id: "req_free_video_tlv",
    requesterId: "usr_seed_omar",
    lat: 32.0853,
    lng: 34.7818,
    placeName: "Tel Aviv Port",
    prompt: "Send a short live clip of the port promenade.",
    bounty: 0,
    requestType: "free_video",
    mediaKind: "video",
    status: "open",
    ageMinutes: 18,
    headingDeg: 180,
  },
  {
    id: "req_paid_video_tokyo",
    requesterId: "usr_seed_mia",
    lat: 35.6938,
    lng: 139.7034,
    placeName: "Shinjuku, Tokyo",
    prompt: "Record a few seconds of the Shinjuku streets.",
    bounty: 100,
    requestType: "paid_video",
    mediaKind: "video",
    status: "open",
    ageMinutes: 20,
    headingDeg: 90,
  },
  {
    id: "req_drone_opera",
    requesterId: "usr_seed_lea",
    lat: -33.8568,
    lng: 151.2153,
    placeName: "Sydney Opera House",
    prompt: "Need a drone shot of the harbour and the Opera House sails.",
    bounty: 1000,
    requestType: "paid_drone",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 9,
    headingDeg: 315,
  },
  {
    id: "req_special_flore",
    requesterId: "usr_seed_jonas",
    lat: 48.8541,
    lng: 2.3326,
    placeName: "Boulevard Saint-Germain, Paris",
    prompt: "Show the cafe terraces and sidewalk crowd this afternoon.",
    bounty: 500,
    requestType: "special_request",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 16,
    headingDeg: 0,
  },
  {
    id: "req_tokyo_crowd",
    requesterId: "usr_seed_noah",
    lat: 35.6595,
    lng: 139.7005,
    placeName: "Shibuya Crossing, Tokyo",
    prompt: "How packed is the scramble right now?",
    bounty: 500,
    requestType: "special_request",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 22,
    headingDeg: 135,
  },
  {
    id: "req_tlv_beach",
    requesterId: "usr_seed_omar",
    lat: 32.0809,
    lng: 34.767,
    placeName: "Gordon Beach, Tel Aviv",
    prompt: "Is the beach busy before sunset?",
    bounty: 0,
    requestType: "free_photo",
    mediaKind: "photo",
    status: "open",
    ageMinutes: 11,
    headingDeg: 225,
  },
  {
    id: "req_fulfilled_free_video",
    requesterId: "usr_seed_jonas",
    lat: 48.8541,
    lng: 2.3326,
    placeName: "Boulevard Saint-Germain, Paris",
    prompt: "Show the terrace in a short clip.",
    bounty: 0,
    requestType: "free_video",
    mediaKind: "video",
    status: "fulfilled",
    photographerId: "usr_seed_lea",
    photoUrl: "/seed/paris-terrace.mp4",
    posterUrl: "/seed/paris-terrace.jpg",
    locationMode: "gps",
    headingDeg: 20,
  },
  {
    id: "req_fulfilled_paid_video",
    requesterId: "usr_seed_noah",
    lat: 35.6595,
    lng: 139.7005,
    placeName: "Shibuya Crossing, Tokyo",
    prompt: "Capture the rainy crossing on video.",
    bounty: 100,
    requestType: "paid_video",
    mediaKind: "video",
    status: "fulfilled",
    photographerId: "usr_seed_aiko",
    photoUrl: "/seed/tokyo-night.mp4",
    posterUrl: "/seed/tokyo-night.jpg",
    locationMode: "gps",
    headingDeg: 160,
  },
  {
    id: "req_tokyo_rain",
    requesterId: "usr_seed_noah",
    lat: 35.6595,
    lng: 139.7005,
    placeName: "Shibuya Crossing, Tokyo",
    prompt: "Is it raining on the scramble?",
    bounty: 0,
    requestType: "free_photo",
    mediaKind: "photo",
    status: "fulfilled",
    photographerId: "usr_seed_aiko",
    photoUrl: "/seed/tokyo-rain.jpg",
    locationMode: "gps",
    headingDeg: 200,
  },
  {
    id: "req_tlv_sunset",
    requesterId: "usr_seed_omar",
    lat: 32.0809,
    lng: 34.767,
    placeName: "Tel Aviv Promenade",
    prompt: "Show the sunset on the promenade.",
    bounty: 100,
    requestType: "paid_photo_1",
    mediaKind: "photo",
    status: "fulfilled",
    photographerId: "usr_seed_mia",
    photoUrl: "/seed/telaviv-sunset.jpg",
    locationMode: "demo",
    headingDeg: 280,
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
  await normalizeLegacyRequests();
  await ensureShotExamples();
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

  for (const req of REQUESTS) {
    await insertSeedRequest(req);
  }

  await sql(
    `insert into app_meta (key, value) values ('seeded', '1')
     on conflict (key) do update set value = excluded.value`,
  );
}

async function insertSeedRequest(req: SeedRequest) {
  const fulfilled = req.status === "fulfilled";
  await sql(
    `insert into requests (
       id, requester_id, business_id, lat, lng, place_name, prompt, bounty_cents, request_type, media_kind, status,
       expires_at, created_at, fulfilled_at, photographer_id, photo_url, poster_url, capture_lat, capture_lng,
       location_mode, captured_at, heading_deg
     ) values (
       $1,$2,null,$3,$4,$5,$6,$7,$8,$9,$10,
       now() + interval '7 days',
       now() - ($16 || ' minutes')::interval,
       case when $11 then now() - interval '40 minutes' else null end,
       $12,$13,$14,$3,$4,$15,
       case when $11 then now() - interval '40 minutes' else null end,
       $17
     )
     on conflict (id) do nothing`,
    [
      req.id,
      req.requesterId,
      req.lat,
      req.lng,
      req.placeName,
      req.prompt,
      req.bounty,
      req.requestType,
      req.mediaKind,
      req.status,
      fulfilled,
      req.photographerId ?? null,
      req.photoUrl ?? null,
      req.posterUrl ?? null,
      req.locationMode ?? null,
      String(req.ageMinutes ?? 180),
      req.headingDeg ?? null,
    ],
  );
}

async function normalizeLegacyRequests() {
  await sql(
    `update requests
     set request_type = case when bounty_cents <= 0 then 'free_photo' else 'special_request' end,
         media_kind = 'photo',
         business_id = null
     where request_type = 'business_review'`,
  );
  await sql(
    `update requests
     set bounty_cents = 100, media_kind = 'video'
     where request_type = 'paid_video'
       and status = 'open'
       and photographer_id is null
       and bounty_cents <> 100
       and (spots_json is null or spots_json not like '[{%},{%')`,
  );
  await sql(`update requests set business_id = null where business_id is not null`);
}

async function ensureShotExamples() {
  for (const req of REQUESTS) {
    await insertSeedRequest(req);
    await sql(`update requests set heading_deg = $2 where id = $1 and heading_deg is null`, [
      req.id,
      req.headingDeg ?? null,
    ]);
    if (req.status !== "open") continue;
    await sql(
      `update requests
       set lat = $2, lng = $3, place_name = $4, prompt = $5, bounty_cents = $6,
           request_type = $7, media_kind = $8, business_id = null,
           created_at = now() - ($9 || ' minutes')::interval,
           heading_deg = $10
       where id = $1 and status = 'open' and photographer_id is null`,
      [
        req.id,
        req.lat,
        req.lng,
        req.placeName,
        req.prompt,
        req.bounty,
        req.requestType,
        req.mediaKind,
        String(req.ageMinutes ?? 12),
        req.headingDeg ?? null,
      ],
    );
  }
}

async function refreshSeedExpiry() {
  const ids = REQUESTS.map((req) => req.id);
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
