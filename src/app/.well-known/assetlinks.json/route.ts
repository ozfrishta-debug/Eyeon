import { ASSET_LINKS } from "@/lib/assetlinks";

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(ASSET_LINKS), {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=300",
    },
  });
}
