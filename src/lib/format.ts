export function money(cents: number, precise = false) {
  const value = cents / 100;
  if (!precise && cents % 100 === 0) return `$${value.toFixed(0)}`;
  return `$${value.toFixed(2)}`;
}

export function timeAgo(iso: string) {
  const delta = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.round(delta / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function timeLeft(iso: string) {
  const delta = new Date(iso).getTime() - Date.now();
  if (delta <= 0) return "expired";
  const minutes = Math.round(delta / 60000);
  if (minutes < 60) return `${minutes}m left`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h left`;
  return `${Math.round(hours / 24)}d left`;
}

export function formatStamp(iso: string) {
  const date = new Date(iso);
  const locale = typeof document !== "undefined" && document.documentElement.lang === "en" ? "en-US" : "he-IL";
  return `${date.toISOString().replace("T", " ").slice(0, 19)} UTC · ${date.toLocaleString(locale)}`;
}

export async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
  return blob ?? file;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "include", ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data.error === "string" ? data.error : "Something went wrong";
    const { translateError } = await import("./i18n");
    throw new Error(translateError(message));
  }
  return data as T;
}
