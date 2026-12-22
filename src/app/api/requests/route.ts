import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { withTransaction } from "@/lib/db";
import { getBusiness, getRequest, listRequests } from "@/lib/queries";
import { asNumber, cleanText, newId, validLatLng } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { EXPIRY_OPTIONS } from "@/lib/types";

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
  const bountyCents = asNumber(body?.bountyCents);
  const expiryId = typeof body?.expiryId === "string" ? body.expiryId : "";
  const expiry = EXPIRY_OPTIONS.find((item) => item.id === expiryId);
  const businessId = typeof body?.businessId === "string" && body.businessId ? body.businessId : null;

  if (!prompt || !placeName || lat == null || lng == null || !validLatLng(lat, lng)) {
    return error("Add a place and a short description of what you want to see");
  }
  if (bountyCents == null || bountyCents < 100 || bountyCents > 2500 || bountyCents % 1 !== 0) {
    return error("Choose a demo bounty between $1 and $25");
  }
  if (!expiry) return error("Pick an expiration window");
  if (businessId) {
    const business = await getBusiness(businessId);
    if (!business) return error("That business was not found", 404);
  }

  const id = newId("req");
  try {
    await withTransaction(async (query) => {
      const wallet = await query<{ wallet_cents: number }>(
        `update users set wallet_cents = wallet_cents - $1
         where id = $2 and wallet_cents >= $1
         returning wallet_cents`,
        [bountyCents, user.id],
      );
      if (!wallet[0]) throw new Error("FUNDS");
      await query(
        `insert into requests (
           id, requester_id, business_id, lat, lng, place_name, prompt, bounty_cents, status, expires_at
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,'open', now() + ($9 || ' milliseconds')::interval)`,
        [id, user.id, businessId, lat, lng, placeName, prompt, bountyCents, String(expiry.ms)],
      );
      await query(
        `insert into ledger (id, user_id, amount_cents, kind, request_id) values ($1,$2,$3,'hold',$4)`,
        [newId("led"), user.id, -bountyCents, id],
      );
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
