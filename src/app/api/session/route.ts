import { json, error, assertMutationOrigin, rateLimit } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { sql } from "@/lib/db";
import { cleanDisplayName } from "@/lib/validate";
import { emitEvent } from "@/lib/events";
import { clearSessionCookie, readSessionUser } from "@/lib/session";
import { deleteUserData } from "@/lib/delete-account";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const { user, cookie } = await resolveUser();
  return withSessionCookie(json({ me: user }), cookie);
}

export async function PATCH(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const { user, cookie } = await resolveUser();
  if (!rateLimit(`name:${user.id}`, 10, 60_000)) return error("Slow down a moment", 429);
  const body = await request.json().catch(() => null);
  const displayName = cleanDisplayName(body?.displayName);
  if (!displayName) return error("Use a 2–24 character display name");
  await sql(`update users set display_name = $1 where id = $2`, [displayName, user.id]);
  await emitEvent("user", { id: user.id });
  return withSessionCookie(json({ me: { ...user, displayName } }), cookie);
}

export async function DELETE(request: Request) {
  const originError = assertMutationOrigin(request);
  if (originError) return error(originError, 403);
  await ready();
  const user = await readSessionUser();
  if (user && !rateLimit(`delete:${user.id}`, 5, 60_000)) return error("Slow down a moment", 429);
  if (user) {
    await deleteUserData(user.id);
    await emitEvent("user-deleted", { id: user.id });
  }
  const response = json({ ok: true });
  response.headers.append("set-cookie", clearSessionCookie());
  return response;
}
