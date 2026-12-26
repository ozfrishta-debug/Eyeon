import { normalizeHeading } from "./heading";
import { asNumber, validLatLng } from "./validate";

export const MAX_SHOT_SPOTS = 8;

export type ShotSpot = {
  lat: number;
  lng: number;
  headingDeg: number | null;
};

export function parseShotSpot(value: unknown): ShotSpot | null {
  if (!value || typeof value !== "object") return null;
  const row = value as { lat?: unknown; lng?: unknown; headingDeg?: unknown; heading?: unknown; directionDeg?: unknown };
  const lat = asNumber(row.lat);
  const lng = asNumber(row.lng);
  if (lat == null || lng == null || !validLatLng(lat, lng)) return null;
  const headingRaw = row.headingDeg ?? row.directionDeg ?? row.heading;
  const headingDeg = headingRaw == null || headingRaw === "" ? null : normalizeHeading(headingRaw);
  if (headingRaw != null && headingRaw !== "" && headingDeg == null) return null;
  return { lat, lng, headingDeg };
}

export function parseShotSpots(value: unknown): ShotSpot[] | null {
  if (value == null) return null;
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SHOT_SPOTS) return null;
  const spots: ShotSpot[] = [];
  for (const item of value) {
    const spot = parseShotSpot(item);
    if (!spot) return null;
    spots.push(spot);
  }
  return spots;
}

export function spotsFromStored(
  raw: string | null | undefined,
  fallback: { lat: number; lng: number; headingDeg: number | null },
): ShotSpot[] {
  if (raw) {
    try {
      const parsed = parseShotSpots(JSON.parse(raw));
      if (parsed) return parsed;
    } catch {
      // Fall back to the primary coordinates for older rows.
    }
  }
  return [{ lat: fallback.lat, lng: fallback.lng, headingDeg: fallback.headingDeg }];
}

export function requestSpots(request: { lat: number; lng: number; headingDeg: number | null; spots?: ShotSpot[] | null }): ShotSpot[] {
  if (request.spots && request.spots.length > 0) return request.spots;
  return [{ lat: request.lat, lng: request.lng, headingDeg: request.headingDeg }];
}
