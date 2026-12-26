import { asNumber } from "./validate";

const COMPASS_HE = [
  "צפון",
  "צפון-מזרח",
  "מזרח",
  "דרום-מזרח",
  "דרום",
  "דרום-מערב",
  "מערב",
  "צפון-מערב",
] as const;

const COMPASS_EN = [
  "North",
  "Northeast",
  "East",
  "Southeast",
  "South",
  "Southwest",
  "West",
  "Northwest",
] as const;

export function normalizeHeading(value: unknown): number | null {
  const n = asNumber(value);
  if (n == null) return null;
  const rounded = Math.round(n) % 360;
  return rounded < 0 ? rounded + 360 : rounded;
}

export function compassIndex(headingDeg: number) {
  return Math.round(normalizeHeading(headingDeg)! / 45) % 8;
}

export function compassName(headingDeg: number, locale: "he" | "en" = "he") {
  const names = locale === "he" ? COMPASS_HE : COMPASS_EN;
  return names[compassIndex(headingDeg)];
}

export function headingLabel(headingDeg: number, locale: "he" | "en" = "he") {
  const heading = normalizeHeading(headingDeg) ?? 0;
  if (locale === "he") return `כיוון צילום: ${compassName(heading, "he")} (${heading}°)`;
  return `Shot direction: ${compassName(heading, "en")} (${heading}°)`;
}
