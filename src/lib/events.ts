import { sql } from "./db";

export async function emitEvent(kind: string, payload: Record<string, unknown>) {
  await sql(`insert into events (kind, payload) values ($1, $2)`, [kind, JSON.stringify(payload)]);
}

export async function latestEventId(): Promise<number> {
  const rows = await sql<{ id: string | number }>(`select coalesce(max(id), 0) as id from events`);
  return Number(rows[0]?.id ?? 0);
}
