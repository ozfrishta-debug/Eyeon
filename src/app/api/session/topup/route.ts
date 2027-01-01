import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { withTransaction } from "@/lib/db";
import { newId } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { PAYMENTS_ENABLED, paymentsOffError } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  if (!PAYMENTS_ENABLED) return error(paymentsOffError());
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`topup:${user.id}`, 8, 60_000)) return error("Top-up limit reached for now", 429);

  const walletCents = await withTransaction(async (query) => {
    const rows = await query<{ wallet_cents: number }>(
      `update users set wallet_cents = wallet_cents + 5000
       where id = $1 and wallet_cents <= 100000
       returning wallet_cents`,
      [user.id],
    );
    if (!rows[0]) throw new Error("CAP");
    await query(
      `insert into ledger (id, user_id, amount_cents, kind) values ($1, $2, 5000, 'topup')`,
      [newId("led"), user.id],
    );
    return Number(rows[0].wallet_cents);
  }).catch((err: unknown) => {
    if (err instanceof Error && err.message === "CAP") return null;
    throw err;
  });

  if (walletCents == null) return error("Demo wallet is already topped up");
  await emitEvent("wallet", { id: user.id });
  return withSessionCookie(json({ me: { ...user, walletCents } }), cookie);
}
