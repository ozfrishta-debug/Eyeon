export type LocationMode = "gps" | "demo";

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
  status: "open" | "fulfilled" | "expired";
  expiresAt: string;
  createdAt: string;
  fulfilledAt: string | null;
  photographerId: string | null;
  photographerName: string | null;
  photoUrl: string | null;
  captureLat: number | null;
  captureLng: number | null;
  locationMode: LocationMode | null;
  capturedAt: string | null;
  extraTipCents: number;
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
};

export type LedgerEntry = {
  id: string;
  amountCents: number;
  kind: string;
  requestId: string | null;
  createdAt: string;
};

export const CATEGORIES = ["Restaurants", "Cafes", "Hotels", "Attractions", "Shops"] as const;
export const BOUNTY_PRESETS = [100, 300, 500, 1000] as const;
export const EXPIRY_OPTIONS = [
  { id: "30m", label: "30 min", ms: 30 * 60 * 1000 },
  { id: "2h", label: "2 hours", ms: 2 * 60 * 60 * 1000 },
  { id: "24h", label: "24 hours", ms: 24 * 60 * 60 * 1000 },
] as const;
