import { json } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { listLedger, listRequests } from "@/lib/queries";
import { latestEventId } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const { user, cookie } = await resolveUser();
  const [requests, ledger, eventId] = await Promise.all([
    listRequests(),
    listLedger(user.id),
    latestEventId(),
  ]);
  return withSessionCookie(json({ me: user, requests, ledger, eventId }), cookie);
}
