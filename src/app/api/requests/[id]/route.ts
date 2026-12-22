import { json, error } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { getRequest } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { id } = await context.params;
  if (!/^req_[a-zA-Z0-9_]+$/.test(id)) return error("Not found", 404);
  const { cookie } = await resolveUser();
  const item = await getRequest(id);
  if (!item) return error("Not found", 404);
  return withSessionCookie(json({ request: item }), cookie);
}
