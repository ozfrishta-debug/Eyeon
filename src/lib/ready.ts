import { ensureSeeded } from "./seed";
import { expireOpenRequests } from "./queries";

export async function ready() {
  await ensureSeeded();
  await expireOpenRequests();
}
