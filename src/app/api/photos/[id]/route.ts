import { sql } from "@/lib/db";
import { ready } from "@/lib/ready";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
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
  const range = request.headers.get("range");
  const common = {
    "content-type": photo.mime,
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  };
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) return new Response("Invalid range", { status: 416 });
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Number(match[2]) : bytes.length - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= bytes.length) {
      return new Response("Invalid range", { status: 416, headers: { "content-range": `bytes */${bytes.length}` } });
    }
    const slice = bytes.subarray(start, Math.min(end, bytes.length - 1) + 1);
    return new Response(Buffer.from(slice), {
      status: 206,
      headers: {
        ...common,
        "content-range": `bytes ${start}-${start + slice.length - 1}/${bytes.length}`,
        "content-length": String(slice.length),
      },
    });
  }
  return new Response(Buffer.from(bytes), {
    headers: { ...common, "content-length": String(bytes.length) },
  });
}
