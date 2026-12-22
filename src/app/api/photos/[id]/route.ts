import { sql } from "@/lib/db";
import { ready } from "@/lib/ready";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { id } = await context.params;
  if (!/^pho_[a-zA-Z0-9_]+$/.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const rows = await sql<{ mime: string; bytes: Uint8Array | Buffer }>(
    `select mime, bytes from photos where id = $1`,
    [id],
  );
  const photo = rows[0];
  if (!photo) return new Response("Not found", { status: 404 });
  const bytes = photo.bytes instanceof Uint8Array ? photo.bytes : new Uint8Array(photo.bytes);
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": photo.mime,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
