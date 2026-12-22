import { sql } from "@/lib/db";
import { ready } from "@/lib/ready";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const url = new URL(request.url);
  let last = Number(url.searchParams.get("after") ?? "0") || 0;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = async () => {
        const rows = await sql<{ id: string | number; kind: string; payload: string }>(
          `select id, kind, payload from events where id > $1 order by id asc limit 50`,
          [last],
        );
        for (const row of rows) {
          last = Number(row.id);
          controller.enqueue(
            encoder.encode(`id: ${last}\ndata: ${JSON.stringify({ id: last, kind: row.kind, payload: row.payload })}\n\n`),
          );
        }
        controller.enqueue(encoder.encode(`: ping\n\n`));
      };

      try {
        await send();
      } catch {
        controller.close();
        return;
      }

      const timer = setInterval(() => {
        send().catch(() => {
          clearInterval(timer);
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        });
      }, 1500);

      const stop = () => {
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      request.signal.addEventListener("abort", stop);
      setTimeout(stop, 55_000);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
