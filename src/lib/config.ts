import type { RequestType } from "./types";

export const PAYMENTS_ENABLED = false;

export const FREE_REQUEST_TYPES: RequestType[] = ["free_photo", "free_video", "special_request"];

export function isFreeLaunchType(type: RequestType) {
  return FREE_REQUEST_TYPES.includes(type);
}

export function paymentsOffError() {
  return "Paid requests are turned off";
}
