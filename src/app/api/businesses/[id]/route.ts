import { json, error } from "@/lib/http";
import { resolveUser, withSessionCookie } from "@/lib/api-session";
import { ready } from "@/lib/ready";
import { getBusiness, listRequests, listReviews } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { id } = await context.params;
  if (!/^biz_[a-zA-Z0-9_]+$/.test(id)) return error("Not found", 404);
  const { cookie } = await resolveUser();
  const business = await getBusiness(id);
  if (!business) return error("Not found", 404);
  const [reviews, requests] = await Promise.all([listReviews(id), listRequests()]);
  const photos = requests.filter((item) => item.businessId === id && item.status === "fulfilled" && item.photoUrl);
  const openRequests = requests.filter((item) => item.businessId === id && item.status === "open");
  return withSessionCookie(json({ business, reviews, photos, openRequests }), cookie);
}
