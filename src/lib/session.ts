import { cookies } from "next/headers";
import { sql } from "./db";
import { newId } from "./validate";
import type { UserPublic } from "./types";

export const SESSION_COOKIE = "livespot_sid";

const NAMES = [
  "Aiko", "Maya", "Leo", "Noa", "Sam", "Rin", "Jules", "Eden", "Kai", "Lina",
  "Omar", "Priya", "Theo", "Nina", "Hugo", "Sora", "Amir", "Elena", "Jonah", "Mila",
];

type UserRow = { id: string; display_name: string; wallet_cents: number };

function randomName() {
  const name = NAMES[Math.floor(Math.random() * NAMES.length)];
  const n = Math.floor(1000 + Math.random() * 9000);
  return `${name} ${n}`;
}

export function toPublic(row: UserRow): UserPublic {
  return { id: row.id, displayName: row.display_name, walletCents: row.wallet_cents };
}

export async function readSessionUser(): Promise<UserPublic | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 80) return null;
  const rows = await sql<UserRow>(
    `select u.id, u.display_name, u.wallet_cents
     from sessions s join users u on u.id = s.user_id
     where s.token = $1`,
    [token],
  );
  return rows[0] ? toPublic(rows[0]) : null;
}

export async function createSessionUser(): Promise<{ user: UserPublic; token: string }> {
  const userId = newId("usr");
  const token = crypto.randomUUID() + crypto.randomUUID();
  const displayName = randomName();
  await sql(
    `insert into users (id, display_name, wallet_cents) values ($1, $2, 5000)`,
    [userId, displayName],
  );
  await sql(`insert into sessions (token, user_id) values ($1, $2)`, [token, userId]);
  await sql(
    `insert into ledger (id, user_id, amount_cents, kind) values ($1, $2, 5000, 'welcome')`,
    [newId("led"), userId],
  );
  return { user: { id: userId, displayName, walletCents: 5000 }, token };
}

export function sessionCookie(token: string) {
  const secure = process.env.NODE_ENV === "production";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie() {
  const secure = process.env.NODE_ENV === "production";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function requireUser(): Promise<UserPublic> {
  const existing = await readSessionUser();
  if (existing) return existing;
  throw new Error("UNAUTHENTICATED");
}
