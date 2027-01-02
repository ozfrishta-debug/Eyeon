const NIQQUD = /[\u0591-\u05C7]/g;

export function normalizeSearch(value: string) {
  return value
    .replace(NIQQUD, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanPlaceName(value: unknown) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 80);
}
