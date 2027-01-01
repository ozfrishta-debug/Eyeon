export type LocationMode = "gps" | "demo";
export type MediaKind = "photo" | "video";
export type RequestType =
  | "free_photo"
  | "paid_photo_1"
  | "free_video"
  | "paid_video"
  | "paid_drone"
  | "special_request";

export type UserPublic = {
  id: string;
  displayName: string;
  walletCents: number;
};

export type PhotoRequest = {
  id: string;
  requesterId: string;
  requesterName: string;
  lat: number;
  lng: number;
  placeName: string;
  prompt: string;
  bountyCents: number;
  requestType: RequestType;
  mediaKind: MediaKind;
  status: "open" | "fulfilled" | "expired";
  expiresAt: string;
  createdAt: string;
  fulfilledAt: string | null;
  photographerId: string | null;
  photographerName: string | null;
  photoUrl: string | null;
  posterUrl: string | null;
  captureLat: number | null;
  captureLng: number | null;
  locationMode: LocationMode | null;
  capturedAt: string | null;
  extraTipCents: number;
  headingDeg: number | null;
  spots?: Array<{ lat: number; lng: number; headingDeg: number | null }>;
  placeId?: string | null;
  placeKind?: "restaurant" | "hotel" | null;
};

export type LedgerEntry = {
  id: string;
  amountCents: number;
  kind: string;
  requestId: string | null;
  createdAt: string;
};

export const MAX_BOUNTY_CENTS = 50_000;
export const MIN_CUSTOM_CENTS = 100;
export const DRONE_DEFAULT_CENTS = 1000;
export const SPECIAL_DEFAULT_CENTS = 1000;

export const REQUEST_TYPES: Array<{
  id: RequestType;
  title: string;
  priceLabel: string;
  icon: string;
  mediaKind: MediaKind;
}> = [
  { id: "free_photo", title: "Free Photo", priceLabel: "Free", icon: "📷", mediaKind: "photo" },
  { id: "paid_photo_1", title: "Paid Photo – $1", priceLabel: "$1", icon: "💵", mediaKind: "photo" },
  { id: "free_video", title: "Free Video", priceLabel: "Free", icon: "🎬", mediaKind: "video" },
  { id: "paid_video", title: "Paid Video – $1", priceLabel: "$1", icon: "🎥", mediaKind: "video" },
  { id: "paid_drone", title: "Paid Drone Shot", priceLabel: "Set your price", icon: "🚁", mediaKind: "photo" },
  { id: "special_request", title: "Special Request", priceLabel: "Set your price", icon: "⭐", mediaKind: "photo" },
];

export const EXPIRY_OPTIONS = [
  { id: "30m", label: "30 min", ms: 30 * 60 * 1000 },
  { id: "2h", label: "2 hours", ms: 2 * 60 * 60 * 1000 },
  { id: "24h", label: "24 hours", ms: 24 * 60 * 60 * 1000 },
] as const;

export function isRequestType(value: unknown): value is RequestType {
  return REQUEST_TYPES.some((item) => item.id === value);
}

export function mediaKindFor(type: RequestType): MediaKind {
  return type === "free_video" || type === "paid_video" ? "video" : "photo";
}

export function isCustomPrice(type: RequestType) {
  return type === "paid_drone" || type === "special_request";
}

export function defaultCustomCents(type: RequestType) {
  if (type === "paid_drone") return DRONE_DEFAULT_CENTS;
  if (type === "special_request") return SPECIAL_DEFAULT_CENTS;
  return null;
}

export function priceForType(type: RequestType, customCents: number | null, spotCount = 1, paymentsEnabled = true): number | null {
  if (!paymentsEnabled) {
    if (type === "free_photo" || type === "free_video" || type === "special_request") return 0;
    return null;
  }
  const count = Number.isInteger(spotCount) && spotCount > 0 ? spotCount : 1;
  if (type === "free_photo" || type === "free_video") return 0;
  if (type === "paid_photo_1" || type === "paid_video") return 100 * count;
  if (
    customCents == null ||
    !Number.isInteger(customCents) ||
    customCents < MIN_CUSTOM_CENTS ||
    customCents > MAX_BOUNTY_CENTS
  ) {
    return null;
  }
  return customCents;
}

export function requestBadge(type: RequestType, bountyCents: number): string {
  if (type === "free_photo") return "FREE PHOTO";
  if (type === "paid_photo_1") return "$1 PHOTO";
  if (type === "free_video") return "FREE VIDEO";
  if (type === "paid_video") return "$1 VIDEO";
  if (type === "paid_drone") return `DRONE • $${(bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2)}`;
  return `SPECIAL • $${(bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2)}`;
}
