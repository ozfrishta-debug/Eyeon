import type { RequestType } from "./types";

export const PAYMENTS_ENABLED = false;

// TODO: replace with the real PeekSpot contact address before store submission.
export const CONTACT_EMAIL = "contact@peekspot.app";

export const PRIVACY_OPERATOR = "פלקון אחים פרישתא";
export const PRIVACY_EFFECTIVE_DATE = "1 בינואר 2027";
export const PRIVACY_EFFECTIVE_DATE_EN = "January 1, 2027";

export const FREE_REQUEST_TYPES: RequestType[] = ["free_photo", "free_video", "special_request"];

export function isFreeLaunchType(type: RequestType) {
  return FREE_REQUEST_TYPES.includes(type);
}

export function paymentsOffError() {
  return "Paid requests are turned off";
}
