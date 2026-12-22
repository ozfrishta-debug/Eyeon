import { sql } from "./db";
import type { Business, LedgerEntry, PhotoRequest, Review } from "./types";
import { isRequestType } from "./types";

type RequestRow = {
  id: string;
  requester_id: string;
  requester_name: string;
  business_id: string | null;
  business_name: string | null;
  lat: number;
  lng: number;
  place_name: string;
  prompt: string;
  bounty_cents: number;
  request_type: string | null;
  media_kind: string | null;
  poster_url: string | null;
  status: PhotoRequest["status"];
  expires_at: string | Date;
  created_at: string | Date;
  fulfilled_at: string | Date | null;
  photographer_id: string | null;
  photographer_name: string | null;
  photo_url: string | null;
  capture_lat: number | null;
  capture_lng: number | null;
  location_mode: PhotoRequest["locationMode"];
  captured_at: string | Date | null;
  extra_tip_cents: number;
  review_stars: number | null;
  review_body: string | null;
};

type BusinessRow = {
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
};

function iso(value: string | Date | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapRequest(row: RequestRow): PhotoRequest {
  return {
    id: row.id,
    requesterId: row.requester_id,
    requesterName: row.requester_name,
    businessId: row.business_id,
    businessName: row.business_name,
    lat: Number(row.lat),
    lng: Number(row.lng),
    placeName: row.place_name,
    prompt: row.prompt,
    bountyCents: Number(row.bounty_cents),
    requestType: isRequestType(row.request_type) ? row.request_type : "special_request",
    mediaKind: row.media_kind === "video" ? "video" : "photo",
    posterUrl: row.poster_url,
    status: row.status,
    expiresAt: iso(row.expires_at)!,
    createdAt: iso(row.created_at)!,
    fulfilledAt: iso(row.fulfilled_at),
    photographerId: row.photographer_id,
    photographerName: row.photographer_name,
    photoUrl: row.photo_url,
    captureLat: row.capture_lat == null ? null : Number(row.capture_lat),
    captureLng: row.capture_lng == null ? null : Number(row.capture_lng),
    locationMode: row.location_mode,
    capturedAt: iso(row.captured_at),
    extraTipCents: Number(row.extra_tip_cents),
    reviewStars: row.review_stars == null ? null : Number(row.review_stars),
    reviewBody: row.review_body,
  };
}

function mapBusiness(row: BusinessRow): Business {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    city: row.city,
    address: row.address,
    description: row.description,
    lat: Number(row.lat),
    lng: Number(row.lng),
    createdBy: row.created_by,
    createdAt: iso(row.created_at)!,
    avgRating: Number(row.avg_rating ?? 0),
    reviewCount: Number(row.review_count ?? 0),
  };
}

const REQUEST_SELECT = `
  select r.*,
         ru.display_name as requester_name,
         pu.display_name as photographer_name,
         b.name as business_name
  from requests r
  join users ru on ru.id = r.requester_id
  left join users pu on pu.id = r.photographer_id
  left join businesses b on b.id = r.business_id
`;

export async function expireOpenRequests() {
  const expired = await sql<{ id: string; requester_id: string; bounty_cents: number }>(
    `update requests
     set status = 'expired'
     where status = 'open' and expires_at <= now()
     returning id, requester_id, bounty_cents`,
  );
  for (const row of expired) {
    if (row.bounty_cents <= 0) continue;
    await sql(`update users set wallet_cents = wallet_cents + $1 where id = $2`, [
      row.bounty_cents,
      row.requester_id,
    ]);
    await sql(
      `insert into ledger (id, user_id, amount_cents, kind, request_id)
       values ($1, $2, $3, 'refund', $4)`,
      [`led_${crypto.randomUUID().slice(0, 12)}`, row.requester_id, row.bounty_cents, row.id],
    );
  }
}

export async function listRequests(): Promise<PhotoRequest[]> {
  await expireOpenRequests();
  const rows = await sql<RequestRow>(`${REQUEST_SELECT} order by r.created_at desc limit 200`);
  return rows.map(mapRequest);
}

export async function getRequest(id: string): Promise<PhotoRequest | null> {
  await expireOpenRequests();
  const rows = await sql<RequestRow>(`${REQUEST_SELECT} where r.id = $1`, [id]);
  return rows[0] ? mapRequest(rows[0]) : null;
}

export async function listBusinesses(): Promise<Business[]> {
  const rows = await sql<BusinessRow>(
    `select b.*,
            coalesce(avg(rv.stars), 0) as avg_rating,
            count(rv.id) as review_count
     from businesses b
     left join reviews rv on rv.business_id = b.id
     group by b.id
     order by b.created_at desc
     limit 300`,
  );
  return rows.map(mapBusiness);
}

export async function getBusiness(id: string): Promise<Business | null> {
  const rows = await sql<BusinessRow>(
    `select b.*,
            coalesce(avg(rv.stars), 0) as avg_rating,
            count(rv.id) as review_count
     from businesses b
     left join reviews rv on rv.business_id = b.id
     where b.id = $1
     group by b.id`,
    [id],
  );
  return rows[0] ? mapBusiness(rows[0]) : null;
}

export async function listReviews(businessId: string): Promise<Review[]> {
  const rows = await sql<{
    id: string;
    business_id: string;
    user_id: string;
    display_name: string;
    stars: number;
    body: string;
    created_at: string | Date;
    live_verified: boolean | null;
    media_url: string | null;
    media_kind: string | null;
    location_mode: Review["locationMode"];
    captured_at: string | Date | null;
  }>(
    `select rv.id, rv.business_id, rv.user_id, u.display_name, rv.stars, rv.body, rv.created_at,
            rv.live_verified, rv.media_url, rv.media_kind, rv.location_mode, rv.captured_at
     from reviews rv join users u on u.id = rv.user_id
     where rv.business_id = $1
     order by rv.created_at desc
     limit 50`,
    [businessId],
  );
  return rows.map((row) => ({
    id: row.id,
    businessId: row.business_id,
    userId: row.user_id,
    displayName: row.display_name,
    stars: Number(row.stars),
    body: row.body,
    createdAt: iso(row.created_at)!,
    liveVerified: Boolean(row.live_verified),
    mediaUrl: row.media_url,
    mediaKind: row.media_kind === "video" ? "video" : row.media_kind === "photo" ? "photo" : null,
    locationMode: row.location_mode,
    capturedAt: iso(row.captured_at),
  }));
}

export async function listLedger(userId: string): Promise<LedgerEntry[]> {
  const rows = await sql<{
    id: string;
    amount_cents: number;
    kind: string;
    request_id: string | null;
    created_at: string | Date;
  }>(
    `select id, amount_cents, kind, request_id, created_at
     from ledger where user_id = $1
     order by created_at desc limit 40`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    amountCents: Number(row.amount_cents),
    kind: row.kind,
    requestId: row.request_id,
    createdAt: iso(row.created_at)!,
  }));
}
