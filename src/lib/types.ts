export type LocationMode = "gps" | "demo";
export type MediaKind = "photo" | "video";
export type RequestType = "free_photo" | "paid_photo_1" | "special_request" | "free_video" | "paid_video" | "business_review";

export type UserPublic = {
  id: string;
  displayName: string;
  walletCents: number;
};

export type PhotoRequest = {
  id: string;
  requesterId: string;
  requesterName: string;
  businessId: string | null;
  businessName: string | null;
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
  reviewStars: number | null;
  reviewBody: string | null;
};

export type Business = {
  id: string;
  name: string;
  category: string;
  city: string;
  address: string;
  description: string;
  lat: number;
  lng: number;
  createdBy: string | null;
  createdAt: string;
  avgRating: number;
  reviewCount: number;
};

export type Review = {
  id: string;
  businessId: string;
  userId: string;
  displayName: string;
  stars: number;
  body: string;
  createdAt: string;
  liveVerified: boolean;
  mediaUrl: string | null;
  mediaKind: MediaKind | null;
  locationMode: LocationMode | null;
  capturedAt: string | null;
};

export type LedgerEntry = {
  id: string;
  amountCents: number;
  kind: string;
  requestId: string | null;
  createdAt: string;
};

export const CATEGORIES = ["Restaurants", "Nightlife", "Cafes", "Hotels", "Attractions", "Shops"] as const;

export function categoryIcon(category: string) {
  if (category === "Restaurants") return "🍽";
  if (category === "Nightlife") return "🍸";
  if (category === "Cafes") return "☕";
  if (category === "Hotels") return "🛏";
  if (category === "Attractions") return "🎡";
  if (category === "Shops") return "🛍";
  return "★";
}

export function categoryPinClass(category: string) {
  return `biz-${category.toLowerCase()}`;
}
export const BOUNTY_PRESETS = [300, 500, 1000] as const;
export const REQUEST_TYPES: Array<{
  id: RequestType;
  title: string;
  priceLabel: string;
  icon: string;
  mediaKind: MediaKind;
}> = [
  { id: "free_photo", title: "Free Photo", priceLabel: "Free", icon: "📷", mediaKind: "photo" },
  { id: "paid_photo_1", title: "Paid Photo", priceLabel: "$1", icon: "💵", mediaKind: "photo" },
  { id: "special_request", title: "Special Request", priceLabel: "Set your price", icon: "⭐", mediaKind: "photo" },
  { id: "free_video", title: "Free Video", priceLabel: "Free", icon: "🎬", mediaKind: "video" },
  { id: "paid_video", title: "Paid Video", priceLabel: "Set your price", icon: "🎥", mediaKind: "video" },
  { id: "business_review", title: "Business Review", priceLabel: "Free or paid", icon: "📝", mediaKind: "photo" },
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

export function priceForType(type: RequestType, customCents: number | null): number | null {
  if (type === "free_photo" || type === "free_video") return 0;
  if (type === "paid_photo_1") return 100;
  if (type === "business_review") {
    const cents = customCents ?? 0;
    if (!Number.isInteger(cents) || cents < 0 || cents > 2500) return null;
    return cents;
  }
  if (customCents == null || customCents <= 0 || customCents > 2500 || !Number.isInteger(customCents)) return null;
  return customCents;
}

export function requestBadge(type: RequestType, bountyCents: number): string {
  if (type === "free_photo") return "FREE PHOTO";
  if (type === "paid_photo_1") return "$1 PHOTO";
  if (type === "special_request") return `SPECIAL • $${(bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2)}`;
  if (type === "free_video") return "FREE VIDEO";
  if (type === "business_review") {
    return bountyCents <= 0 ? "FREE REVIEW" : `REVIEW • $${(bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2)}`;
  }
  return `VIDEO • $${(bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2)}`;
}
