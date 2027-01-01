import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql, withTransaction } from "@/lib/db";
import { getRequest } from "@/lib/queries";
import { asNumber, newId } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { PAYMENTS_ENABLED, paymentsOffError } from "@/lib/config";

export const dynamic = "force-dynamic";

const TIPS = new Set([100, 200, 500]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  if (!PAYMENTS_ENABLED) return error(paymentsOffError());
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`tip:${user.id}`, 12, 60_000)) return error("Too many tips, try again shortly", 429);

  const { id } = await context.params;
  if (!/^req_[a-zA-Z0-9_]+$/.test(id)) return error("Not found", 404);
  const body = await request.json().catch(() => null);
  const amount = asNumber(body?.amountCents);
  if (amount == null || !TIPS.has(amount)) return error("Choose a $1, $2, or $5 demo tip");

  const current = await getRequest(id);
  if (!current) return error("Not found", 404);
  if (current.status !== "fulfilled" || !current.photographerId) return error("Tips are only for fulfilled photos");
  if (current.requesterId !== user.id) return error("Only the requester can send an extra tip");
  if (current.photographerId === user.id) return error("You cannot tip yourself");

  try {
    await withTransaction(async (query) => {
      const wallet = await query<{ wallet_cents: number }>(
        `update users set wallet_cents = wallet_cents - $1
         where id = $2 and wallet_cents >= $1
         returning wallet_cents`,
        [amount, user.id],
      );
      if (!wallet[0]) throw new Error("FUNDS");
      await query(`update users set wallet_cents = wallet_cents + $1 where id = $2`, [
        amount,
        current.photographerId,
      ]);
      await query(`update requests set extra_tip_cents = extra_tip_cents + $1 where id = $2`, [amount, id]);
      await query(
        `insert into ledger (id, user_id, amount_cents, kind, request_id) values ($1,$2,$3,'tip_sent',$4)`,
        [newId("led"), user.id, -amount, id],
      );
      await query(
        `insert into ledger (id, user_id, amount_cents, kind, request_id) values ($1,$2,$3,'tip_received',$4)`,
        [newId("led"), current.photographerId, amount, id],
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message === "FUNDS") return error("Not enough demo credits for that tip");
    throw err;
  }

  await emitEvent("tip", { id });
  const item = await getRequest(id);
  const wallet = await sql<{ wallet_cents: number }>(`select wallet_cents from users where id = $1`, [user.id]);
  return withSessionCookie(
    json({ request: item, me: { ...user, walletCents: Number(wallet[0]?.wallet_cents ?? user.walletCents) } }),
    cookie,
  );
}
