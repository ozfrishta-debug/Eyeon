import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql } from "@/lib/db";
import { getBusiness, listBusinesses } from "@/lib/queries";
import { asNumber, cleanText, newId, validLatLng } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const { cookie } = await resolveUser();
  const businesses = await listBusinesses();
  return withSessionCookie(json({ businesses }), cookie);
}

export async function POST(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`biz:${user.id}`, 8, 60_000)) return error("Too many new places, try again shortly", 429);

  const body = await request.json().catch(() => null);
  const name = cleanText(body?.name, 2, 60);
  const category = typeof body?.category === "string" ? body.category : "";
  const city = cleanText(body?.city, 2, 40);
  const address = cleanText(body?.address, 2, 80);
  const description = cleanText(body?.description, 8, 180);
  const lat = asNumber(body?.lat);
  const lng = asNumber(body?.lng);

  if (!name || !city || !address || !description || lat == null || lng == null || !validLatLng(lat, lng)) {
    return error("Add a name, city, address, and short description");
  }
  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    return error("Pick a category");
  }

  const id = newId("biz");
  await sql(
    `insert into businesses (id, name, category, city, address, description, lat, lng, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [id, name, category, city, address, description, lat, lng, user.id],
  );
  await emitEvent("business", { id });
  const business = await getBusiness(id);
  const businesses = await listBusinesses();
  return withSessionCookie(json({ business, businesses }), cookie);
}
