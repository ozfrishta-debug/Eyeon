import type { PlaceKind } from "./overpass";

export type PlaceReview = {
  id: string;
  placeId: string;
  authorName: string;
  stars: number;
  body: string;
  photoUrl: string;
  onSite: boolean;
  createdAt: string;
};

export function placeKindLabel(kind: PlaceKind, locale: "he" | "en" = "he") {
  if (locale === "he") return kind === "hotel" ? "בית מלון" : "מסעדה";
  return kind === "hotel" ? "Hotel" : "Restaurant";
}
