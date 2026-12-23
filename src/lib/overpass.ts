export type OverpassElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

const OVERPASS_TIMEOUT_MS = 15_000;
const USER_AGENT = "SpotPeek/1.0 (place map; https://eyeon.apps.grok.bot)";
const OVERPASS_HOSTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://maps.vk.com/osm/tools/overpass/api/interpreter",
] as const;

export async function fetchOverpassElements(overpass: string): Promise<OverpassElement[]> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const hosts = OVERPASS_HOSTS.map((host) => queryOverpassHost(host, overpass));
    try {
      return await Promise.any(hosts);
    } catch {
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return [];
}

async function queryOverpassHost(host: string, overpass: string): Promise<OverpassElement[]> {
  const response = await fetch(host, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "User-Agent": USER_AGENT,
    },
    body: new URLSearchParams({ data: overpass }),
    cache: "no-store",
    signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("Overpass unavailable");
  const text = await response.text();
  if (!text.trim().startsWith("{")) throw new Error("Overpass unavailable");
  const data = JSON.parse(text) as { elements?: OverpassElement[] };
  const elements = data.elements ?? [];
  if (!elements.length) throw new Error("Overpass empty");
  return elements;
}
