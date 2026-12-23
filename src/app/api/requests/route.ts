import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { withTransaction } from "@/lib/db";
import { sql } from "@/lib/db";
import { getBusiness, getRequest, listBusinesses, listRequests } from "@/lib/queries";
import { asNumber, cleanText, haversineKm, newId, validLatLng } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { EXPIRY_OPTIONS, isRequestType, mediaKindFor, priceForType } from "@/lib/types";
import { ensureHotelPersisted } from "@/lib/hotels";
import { ensureRestaurantPersisted } from "@/lib/restaurants";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const { user, cookie } = await resolveUser();
  const requests = await listRequests();
  return withSessionCookie(json({ me: user, requests }), cookie);
}

export async function POST(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`req:${user.id}`, 12, 60_000)) return error("Too many requests, try again shortly", 429);

  const body = await request.json().catch(() => null);
  const prompt = cleanText(body?.prompt, 8, 180);
  const placeName = cleanText(body?.placeName, 2, 80);
  const lat = asNumber(body?.lat);
  const lng = asNumber(body?.lng);
  const requestType = isRequestType(body?.requestType) ? body.requestType : null;
  const customCents = asNumber(body?.bountyCents);
  const bountyCents = requestType ? priceForType(requestType, customCents) : null;
  const expiryId = typeof body?.expiryId === "string" ? body.expiryId : "";
  const expiry = EXPIRY_OPTIONS.find((item) => item.id === expiryId);
  let businessId = typeof body?.businessId === "string" && body.businessId ? body.businessId : null;
  const businessName = cleanText(body?.businessName, 2, 60);
  const city = cleanText(body?.city, 2, 40) ?? "Nearby";

  if (!prompt || !placeName || lat == null || lng == null || !validLatLng(lat, lng)) {
    return error("Add a place and a short description of what you want to see");
  }
  if (!requestType || bountyCents == null) {
    return error("Choose a request type and a valid price");
  }
  const mediaKind = mediaKindFor(requestType);
  if (!expiry) return error("Pick an expiration window");
  if (businessId && !(await getBusiness(businessId))) {
    const saved =
      (await ensureHotelPersisted(businessId, body?.hotel, user.id)) ??
      (await ensureRestaurantPersisted(businessId, body?.restaurant ?? body?.hotel, user.id));
    if (!saved) return error("That business was not found", 404);
  }
  if (requestType === "business_review") {
    const resolved = await resolveReviewBusiness({
      businessId,
      businessName,
      city,
      lat,
      lng,
      userId: user.id,
    });
    if ("error" in resolved) return error(resolved.error, resolved.status);
    businessId = resolved.businessId;
  } else if (businessId) {
    const business = await getBusiness(businessId);
    if (!business) return error("That business was not found", 404);
  }

  const id = newId("req");
  try {
    await withTransaction(async (query) => {
      if (bountyCents > 0) {
        const wallet = await query<{ wallet_cents: number }>(
          `update users set wallet_cents = wallet_cents - $1
           where id = $2 and wallet_cents >= $1
           returning wallet_cents`,
          [bountyCents, user.id],
        );
        if (!wallet[0]) throw new Error("FUNDS");
      }
      await query(
        `insert into requests (
           id, requester_id, business_id, lat, lng, place_name, prompt, bounty_cents, request_type, media_kind, status, expires_at
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'open', now() + ($11 || ' milliseconds')::interval)`,
        [id, user.id, businessId, lat, lng, placeName, prompt, bountyCents, requestType, mediaKind, String(expiry.ms)],
      );
      if (bountyCents > 0) {
        await query(
          `insert into ledger (id, user_id, amount_cents, kind, request_id) values ($1,$2,$3,'hold',$4)`,
          [newId("led"), user.id, -bountyCents, id],
        );
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FUNDS") {
      return error("Not enough demo credits for that bounty");
    }
    throw err;
  }

  await emitEvent("request", { id });
  const created = await getRequest(id);
  const requests = await listRequests();
  return withSessionCookie(json({ request: created, requests, me: { ...user, walletCents: user.walletCents - bountyCents } }), cookie);
}

async function resolveReviewBusiness(input: {
  businessId: string | null;
  businessName: string | null;
  city: string;
  lat: number;
  lng: number;
  userId: string;
}): Promise<{ businessId: string } | { error: string; status: number }> {
  if (input.businessId) {
    const business = await getBusiness(input.businessId);
    if (!business) return { error: "That business was not found", status: 404 };
    return { businessId: business.id };
  }
  if (!input.businessName) return { error: "Pick a nearby business or enter a business name", status: 400 };

  const businesses = await listBusinesses();
  const named = businesses
    .filter((item) => item.name.toLowerCase() === input.businessName!.toLowerCase())
    .sort((a, b) => haversineKm(input.lat, input.lng, a.lat, a.lng) - haversineKm(input.lat, input.lng, b.lat, b.lng));
  if (named[0] && haversineKm(input.lat, input.lng, named[0].lat, named[0].lng) <= 25) {
    return { businessId: named[0].id };
  }

  const id = newId("biz");
  await sql(
    `insert into businesses (id, name, category, city, address, description, lat, lng, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      input.businessName,
      "Shops",
      input.city,
      input.businessName,
      "Added from a live business review request.",
      input.lat,
      input.lng,
      input.userId,
    ],
  );
  await emitEvent("business", { id });
  return { businessId: id };
}
