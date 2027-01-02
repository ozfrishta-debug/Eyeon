import { ensureSeeded } from "./seed";
import { expireOpenRequests } from "./queries";
import { ensurePlaceIndex } from "./place-index";

export async function ready() {
  await ensureSeeded();
  await expireOpenRequests();
  void ensurePlaceIndex();
}
