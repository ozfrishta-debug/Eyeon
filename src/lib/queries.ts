import { sql } from "./db";
import type { LedgerEntry, PhotoRequest } from "./types";
import { isRequestType } from "./types";
import { normalizeHeading } from "./heading";
import { spotsFromStored } from "./spots";

type RequestRow = {
  id: string;
  requester_id: string;
  requester_name: string;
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
  heading_deg: number | null;
  spots_json: string | null;
  place_id: string | null;
  place_kind: string | null;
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
    headingDeg: normalizeHeading(row.heading_deg),
    placeId: row.place_id,
    placeKind: row.place_kind === "hotel" || row.place_kind === "restaurant" ? row.place_kind : null,
    spots: spotsFromStored(row.spots_json, {
      lat: Number(row.lat),
      lng: Number(row.lng),
      headingDeg: normalizeHeading(row.heading_deg),
    }),
  };
}

const REQUEST_SELECT = `
  select r.id, r.requester_id, r.lat, r.lng, r.place_name, r.prompt, r.bounty_cents,
         r.request_type, r.media_kind, r.poster_url, r.status, r.expires_at, r.created_at,
         r.fulfilled_at, r.photographer_id, r.photo_url, r.capture_lat, r.capture_lng,
         r.location_mode, r.captured_at, r.extra_tip_cents, r.heading_deg, r.spots_json,
         r.place_id, r.place_kind,
         ru.display_name as requester_name,
         pu.display_name as photographer_name
  from requests r
  join users ru on ru.id = r.requester_id
  left join users pu on pu.id = r.photographer_id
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
