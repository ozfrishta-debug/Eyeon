import { json } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { listBusinesses, listLedger, listRequests } from "@/lib/queries";
import { latestEventId } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const { user, cookie } = await resolveUser();
  const [requests, businesses, ledger, eventId] = await Promise.all([
    listRequests(),
    listBusinesses(),
    listLedger(user.id),
    latestEventId(),
  ]);
  return withSessionCookie(json({ me: user, requests, businesses, ledger, eventId }), cookie);
}
