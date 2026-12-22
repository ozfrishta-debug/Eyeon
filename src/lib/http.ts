import { NextResponse } from "next/server";

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return NextResponse.json(data, {
    status,
    headers: { "cache-control": "private, no-store", ...headers },
  });
}

export function error(message: string, status = 400) {
  return json({ error: message }, status);
}

export function assertMutationOrigin(request: Request): string | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return "Cross-site requests are blocked";
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return "Missing request origin";
  return null;
}

const hits = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = hits.get(key);
  if (!current || current.reset < now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}
