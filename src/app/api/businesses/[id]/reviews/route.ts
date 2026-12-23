import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql } from "@/lib/db";
import { getBusiness, listReviews } from "@/lib/queries";
import { asNumber, cleanText, newId } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { ensureHotelPersisted } from "@/lib/hotels";
import { ensureRestaurantPersisted } from "@/lib/restaurants";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`review:${user.id}`, 12, 60_000)) return error("Too many reviews, try again shortly", 429);

  const { id } = await context.params;
  if (!/^biz_[a-zA-Z0-9_]+$/.test(id)) return error("Not found", 404);

  const body = await request.json().catch(() => null);
  const business =
    (await getBusiness(id)) ??
    (await ensureHotelPersisted(id, body?.hotel, user.id)) ??
    (await ensureRestaurantPersisted(id, body?.restaurant ?? body?.hotel, user.id));
  if (!business) return error("Not found", 404);
  const stars = asNumber(body?.stars);
  const text = typeof body?.body === "string" ? body.body : "";
  const reviewBody = text.trim() === "" ? "" : cleanText(text, 1, 180);
  if (stars == null || stars < 1 || stars > 5 || !Number.isInteger(stars)) {
    return error("Choose a rating from 1 to 5 stars");
  }
  if (reviewBody == null) return error("Keep the review under 180 characters");

  await sql(
    `insert into reviews (id, business_id, user_id, stars, body)
     values ($1, $2, $3, $4, $5)
     on conflict (business_id, user_id)
     do update set stars = excluded.stars, body = excluded.body, created_at = now()`,
    [newId("rev"), id, user.id, stars, reviewBody],
  );
  await emitEvent("review", { id });
  const [updated, reviews] = await Promise.all([getBusiness(id), listReviews(id)]);
  return withSessionCookie(json({ business: updated, reviews }), cookie);
}
