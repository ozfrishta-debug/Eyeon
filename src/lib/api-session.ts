import { NextResponse } from "next/server";
import { createSessionUser, readSessionUser, sessionCookie } from "./session";
import type { UserPublic } from "./types";

export async function resolveUser(): Promise<{ user: UserPublic; cookie?: string }> {
  const existing = await readSessionUser();
  if (existing) return { user: existing };
  const created = await createSessionUser();
  return { user: created.user, cookie: sessionCookie(created.token) };
}

export function withSessionCookie(response: NextResponse, cookie?: string) {
  if (cookie) response.headers.append("set-cookie", cookie);
  return response;
}
