import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql, withTransaction } from "@/lib/db";
import { emitEvent } from "@/lib/events";
import { REVIEW_HIDE_AFTER } from "@/lib/places";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`report:${user.id}`, 20, 10 * 60_000)) return error("Too many reports, try again shortly", 429);

  const { id } = await context.params;
  if (!/^prv_[a-zA-Z0-9_]+$/.test(id)) return error("Not found", 404);

  const rows = await sql<{ id: string; user_id: string; hidden: boolean }>(
    `select id, user_id, hidden from place_reviews where id = $1`,
    [id],
  );
  const review = rows[0];
  if (!review) return error("Not found", 404);
  if (review.user_id === user.id) return error("You cannot report your own review");

  try {
    await withTransaction(async (query) => {
      await query(
        `insert into place_review_reports (review_id, user_id) values ($1, $2)`,
        [id, user.id],
      );
      const updated = await query<{ report_count: number }>(
        `update place_reviews
         set report_count = report_count + 1,
             hidden = case when report_count + 1 >= $2 then true else hidden end
         where id = $1
         returning report_count`,
        [id, REVIEW_HIDE_AFTER],
      );
      if (!updated[0]) throw new Error("MISSING");
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("place_review_reports") || message.includes("duplicate") || message.includes("unique")) {
      return error("You already reported this review");
    }
    throw err;
  }

  await emitEvent("review-report", { id });
  return withSessionCookie(json({ ok: true }), cookie);
}
