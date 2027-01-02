import { PAYMENTS_ENABLED } from "./config";
import type { RequestType } from "./types";

export type Locale = "he" | "en";

export const LOCALE_KEY = "eyeon_lang";

export function isLocale(value: unknown): value is Locale {
  return value === "he" || value === "en";
}

export function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "he";
  try {
    window.localStorage.removeItem(LOCALE_KEY);
  } catch {
    // Ignore private-mode storage failures and keep Hebrew.
  }
  return "he";
}

export function applyLocale() {
  const root = document.documentElement;
  root.lang = "he";
  root.dir = "rtl";
  document.title = "PeekSpot — צילומים חיים מכל מקום";
  try {
    window.localStorage.removeItem(LOCALE_KEY);
  } catch {
    // Ignore private-mode storage failures and keep Hebrew.
  }
}

const en = {
  demoMode: "Demo Mode",
  demoWallet: "Demo wallet",
  searchPlace: "Search a restaurant, hotel, city, or street",
  searchAction: "Search",
  searchingPlaces: "Searching…",
  noSearchResults: "No matching places",
  searchAddress: "Address",
  searchRequestHit: "Request",
  clearSearchPin: "Clear",
  requestHere: "Request a shot here",
  requests: "Requests",
  signedInAs: "Signed in as",
  requestMedia: "Request a shot",
  wallet: "Wallet",
  live: "Live",
  hide: "Hide",
  hidePanel: "Hide panel",
  showWallet: "Show wallet",
  showRequests: "Show requests",
  dropPin: "Request a shot",
  walletNav: "Wallet",
  cancelPin: "Cancel",
  fabRequest: "Request a shot",
  pinPickerHint: "Tap the map or drag the pin to mark a spot",
  aimDirection: "Drag the angle to aim the camera",
  addMarker: "+ Add marker",
  removeMarker: "Remove marker",
  adjustDirection: "Adjust direction",
  clearDirection: "Clear direction",
  confirmLocation: "Confirm location",
  confirmLocations: "Confirm locations",
  shotSpots: "Shot spots",
  lookingUpPlace: "Looking up this place…",
  noLedger: "No wallet activity yet.",
  map: "Map",
  satellite: "Satellite",
  mapStyle: "Map style",
  myLocation: "My Location",
  locating: "Finding your location…",
  locationDenied: "Unable to find your location — please allow location access in your browser",
  locationUnavailable: "Unable to find your location right now — please try again",
  locationTimeout: "Finding your location took too long — please try again",
  locationUnsupported: "Location is not available in this browser",
  liveMediaRequests: "Shot requests",
  open: "Open",
  fulfilled: "Fulfilled",
  newest: "Newest",
  highestBounty: "Highest bounty",
  allTypes: "All types",
  noRequests: "No requests in this view yet.",
  createRequest: "Create a request",
  close: "Close",
  placeName: "Place name",
  placePrompt: "What do you want to see right now? Weather, crowd, sunset, street view…",
  dronePrompt: "What should the drone capture from this spot?",
  specialPrompt: "Describe the special shot you need from this location.",
  customPrice: "Price in dollars",
  lockedPrice: "Locked price",
  posting: "Posting…",
  postFreeRequest: "Post free request",
  postRequest: "Post request",
  setPriceAboveZero: "Set a price of at least $1",
  requestPostedHold: "Request posted. Demo bounty is on hold.",
  freeRequestPosted: "Free request posted.",
  couldNotCreate: "Could not create request",
  askedBy: "Asked by",
  gpsVerified: "GPS Verified",
  demoLocation: "Demo Location",
  extraTips: "Extra tips",
  waitingVideo: "Waiting for someone at this location to send live video.",
  waitingPhoto: "Waiting for someone at this location to send a live photo.",
  recordVideo: "Record the live video",
  takePhoto: "Take the live photo",
  openCamera: "Open live camera",
  captureFrame: "Capture frame",
  startRecording: "Start recording",
  stopRecording: "Stop recording",
  cameraCapture: "Camera capture",
  uploadVideo: "Upload video",
  uploadPhoto: "Upload photo",
  submitGps: "Submit with GPS if available",
  submitDemo: "Submit with Demo Location",
  demoLocationHelp: "Demo Location is for testing from afar and is labeled separately from GPS Verified.",
  cameraUnavailable: "Camera unavailable. Use capture or upload instead.",
  recordingUnavailable: "Recording is unavailable. Upload a video instead.",
  videoTooBig: "Video must be under 12 MB",
  needVideo: "Record or upload a video first",
  needPhoto: "Take or upload a photo first",
  gpsUnavailable: "GPS unavailable. Submitting with Demo Location.",
  videoSubmitted: "Video submitted.",
  photoSubmitted: "Photo submitted.",
  addedToWallet: "added to your Demo Wallet.",
  couldNotSubmit: "Could not submit photo",
  extraTip: "Extra tip",
  tipSent: "demo tip",
  sentTip: "Sent a",
  couldNotTip: "Could not send tip",
  walletTitle: "Demo Wallet",
  demoBalance: "Demo balance",
  notRealMoney: "Demo Mode · not real money",
  topUp: "+$50 Demo Credits",
  displayName: "Display name",
  save: "Save",
  nameUpdated: "Display name updated",
  couldNotName: "Could not update name",
  creditsAdded: "+$50 demo credits added",
  couldNotTopUp: "Could not top up",
  photoFrom: "Live photo from",
  previewAlt: "Selected live photo preview",
  videoPin: "VIDEO",
  somethingWrong: "Something went wrong",
} as const;

const he: Record<keyof typeof en, string> = {
  demoMode: "מצב דמו",
  demoWallet: "ארנק דמו",
  searchPlace: "חפשו מסעדה, מלון, עיר או רחוב",
  searchAction: "חיפוש",
  searchingPlaces: "מחפש…",
  noSearchResults: "לא נמצאו תוצאות",
  searchAddress: "כתובת",
  searchRequestHit: "בקשה",
  clearSearchPin: "נקה",
  requestHere: "בקש צילום כאן",
  requests: "בקשות",
  signedInAs: "מחוברים בתור",
  requestMedia: "בקש צילום",
  wallet: "ארנק",
  live: "חי",
  hide: "הסתר",
  hidePanel: "הסתרת החלונית",
  showWallet: "הצג ארנק",
  showRequests: "הצג בקשות",
  dropPin: "בקש צילום",
  walletNav: "ארנק",
  cancelPin: "ביטול",
  fabRequest: "בקש צילום",
  pinPickerHint: "סמן נקודה על המפה או גרור את הסמן",
  aimDirection: "גררו את הזווית כדי לכוון את המצלמה",
  addMarker: "+ הוסף סמן",
  removeMarker: "הסר סמן",
  adjustDirection: "שנה כיוון",
  clearDirection: "נקה כיוון",
  confirmLocation: "אשר מיקום",
  confirmLocations: "אשר מיקומים",
  shotSpots: "נקודות צילום",
  lookingUpPlace: "מחפש את שם המקום…",
  noLedger: "עדיין אין תנועות בארנק.",
  map: "מפה",
  satellite: "לוויין",
  mapStyle: "סגנון המפה",
  myLocation: "המיקום שלי",
  locating: "מאתר את המיקום…",
  locationDenied: "לא ניתן לאתר את המיקום שלך — ודא שאישרת גישה למיקום בדפדפן",
  locationUnavailable: "לא ניתן לאתר את המיקום שלך כרגע — נסו שוב",
  locationTimeout: "איתור המיקום ארך יותר מדי — נסו שוב",
  locationUnsupported: "המיקום לא זמין בדפדפן הזה",
  liveMediaRequests: "בקשות צילום",
  open: "פתוחות",
  fulfilled: "מולאו",
  newest: "החדשות ביותר",
  highestBounty: "הפרס הגבוה ביותר",
  allTypes: "כל הסוגים",
  noRequests: "אין עדיין בקשות בתצוגה הזו.",
  createRequest: "יצירת בקשה",
  close: "סגור",
  placeName: "שם המקום",
  placePrompt: "מה תרצו לראות עכשיו? מזג אוויר, קהל, שקיעה, מראה רחוב…",
  dronePrompt: "מה הרחפן צריך לצלם מהנקודה הזו?",
  specialPrompt: "פרטו את הצילום המיוחד שאתם צריכים מהמיקום הזה.",
  customPrice: "מחיר בדולרים",
  lockedPrice: "מחיר קבוע",
  posting: "מפרסמים…",
  postFreeRequest: "פרסום בקשה בחינם",
  postRequest: "פרסום בקשה",
  setPriceAboveZero: "קבעו מחיר של לפחות 1 דולר",
  requestPostedHold: "הבקשה פורסמה. פרס הדמו שמור.",
  freeRequestPosted: "הבקשה החינמית פורסמה.",
  couldNotCreate: "לא ניתן ליצור את הבקשה",
  askedBy: "התבקש על ידי",
  gpsVerified: "אומת ב-GPS",
  demoLocation: "מיקום דמו",
  extraTips: "טיפים נוספים",
  waitingVideo: "ממתינים שמישהו במקום ישלח סרטון חי.",
  waitingPhoto: "ממתינים שמישהו במקום ישלח תמונה חיה.",
  recordVideo: "צילום הסרטון החי",
  takePhoto: "צילום התמונה החיה",
  openCamera: "פתיחת מצלמה חיה",
  captureFrame: "צילום פריים",
  startRecording: "התחלת הקלטה",
  stopRecording: "עצירת הקלטה",
  cameraCapture: "צילום במצלמה",
  uploadVideo: "העלאת סרטון",
  uploadPhoto: "העלאת תמונה",
  submitGps: "שליחה עם GPS אם זמין",
  submitDemo: "שליחה עם מיקום דמו",
  demoLocationHelp: "מיקום דמו מיועד לבדיקה מרחוק, ומסומן בנפרד מאימות GPS.",
  cameraUnavailable: "המצלמה לא זמינה. אפשר לצלם או להעלות במקום.",
  recordingUnavailable: "ההקלטה לא זמינה. העלו סרטון במקום.",
  videoTooBig: "הסרטון חייב להיות קטן מ-12MB",
  needVideo: "צלמו או העלו סרטון קודם",
  needPhoto: "צלמו או העלו תמונה קודם",
  gpsUnavailable: "GPS לא זמין. שולחים עם מיקום דמו.",
  videoSubmitted: "הסרטון נשלח.",
  photoSubmitted: "התמונה נשלחה.",
  addedToWallet: "נוספו לארנק הדמו.",
  couldNotSubmit: "לא ניתן לשלוח",
  extraTip: "טיפ נוסף",
  tipSent: "טיפ דמו",
  sentTip: "נשלח",
  couldNotTip: "לא ניתן לשלוח טיפ",
  walletTitle: "ארנק דמו",
  demoBalance: "יתרת דמו",
  notRealMoney: "מצב דמו · לא כסף אמיתי",
  topUp: "+$50 קרדיט דמו",
  displayName: "שם תצוגה",
  save: "שמור",
  nameUpdated: "שם התצוגה עודכן",
  couldNotName: "לא ניתן לעדכן את השם",
  creditsAdded: "נוספו 50 דולר של קרדיט דמו",
  couldNotTopUp: "לא ניתן להוסיף קרדיט",
  photoFrom: "תמונה חיה מ",
  previewAlt: "תצוגה מקדימה של התמונה שנבחרה",
  videoPin: "סרטון",
  somethingWrong: "משהו השתבש",
};

export type MessageKey = keyof typeof en;

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, he };

export function t(locale: Locale, key: MessageKey): string {
  return dictionaries[locale][key];
}

const requestCopy: Record<Locale, Record<RequestType, { title: string; priceLabel: string }>> = {
  en: {
    free_photo: { title: "Free photo", priceLabel: "Free" },
    paid_photo_1: { title: "Paid photo – $1", priceLabel: "$1" },
    free_video: { title: "Free video", priceLabel: "Free" },
    paid_video: { title: "Paid video – $1", priceLabel: "$1" },
    paid_drone: { title: "Paid drone shot", priceLabel: "Set your price" },
    special_request: { title: "Special request", priceLabel: "Set your price" },
  },
  he: {
    free_photo: { title: "תמונה בחינם", priceLabel: "חינם" },
    paid_photo_1: { title: "תמונה בתשלום – $1", priceLabel: "$1" },
    free_video: { title: "סרטון בחינם", priceLabel: "חינם" },
    paid_video: { title: "סרטון בתשלום – $1", priceLabel: "$1" },
    paid_drone: { title: "צילום רחפן בתשלום", priceLabel: "קבעו מחיר" },
    special_request: { title: "בקשה מיוחדת", priceLabel: "קבעו מחיר" },
  },
};

export function requestTypeCopy(locale: Locale, type: RequestType) {
  return requestCopy[locale][type];
}

function dollars(bountyCents: number) {
  return (bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2);
}

export function localizedBadge(locale: Locale, type: RequestType, bountyCents: number): string {
  if (!PAYMENTS_ENABLED) {
    if (locale === "he") {
      if (type === "free_photo" || type === "paid_photo_1") return "תמונה בחינם";
      if (type === "free_video" || type === "paid_video") return "סרטון בחינם";
      if (type === "paid_drone") return "צילום רחפן";
      return "בקשה מיוחדת";
    }
    if (type === "free_photo" || type === "paid_photo_1") return "FREE PHOTO";
    if (type === "free_video" || type === "paid_video") return "FREE VIDEO";
    if (type === "paid_drone") return "DRONE";
    return "SPECIAL";
  }
  if (locale === "he") {
    if (type === "free_photo") return "תמונה בחינם";
    if (type === "paid_photo_1") return `תמונה • $${dollars(bountyCents)}`;
    if (type === "free_video") return "סרטון בחינם";
    if (type === "paid_video") return `סרטון • $${dollars(bountyCents)}`;
    if (type === "paid_drone") return `רחפן • $${dollars(bountyCents)}`;
    return `מיוחדת • $${dollars(bountyCents)}`;
  }
  if (type === "free_photo") return "FREE PHOTO";
  if (type === "paid_photo_1") return `$${dollars(bountyCents)} PHOTO`;
  if (type === "free_video") return "FREE VIDEO";
  if (type === "paid_video") return `$${dollars(bountyCents)} VIDEO`;
  if (type === "paid_drone") return `DRONE • $${dollars(bountyCents)}`;
  return `SPECIAL • $${dollars(bountyCents)}`;
}

const expiry: Record<Locale, Record<string, string>> = {
  en: { "30m": "30 min", "2h": "2 hours", "24h": "24 hours" },
  he: { "30m": "30 דק׳", "2h": "שעתיים", "24h": "24 שעות" },
};

export function expiryLabel(locale: Locale, id: string) {
  return expiry[locale][id] ?? id;
}

const ledgerKinds: Record<Locale, Record<string, string>> = {
  en: { welcome: "Welcome credit", hold: "Bounty hold", earn: "Bounty earned", refund: "Bounty refund", tip: "Tip", topup: "Top-up" },
  he: { welcome: "קרדיט פתיחה", hold: "שמירת פרס", earn: "פרס שהתקבל", refund: "החזר פרס", tip: "טיפ", topup: "הוספת קרדיט" },
};

export function ledgerLabel(locale: Locale, kind: string) {
  return ledgerKinds[locale][kind] ?? kind.replaceAll("_", " ");
}

export function statusLabel(locale: Locale, status: string) {
  if (locale === "he") {
    if (status === "fulfilled") return "מולאה";
    if (status === "expired") return "פג תוקף";
    if (status === "open") return "פתוחה";
  }
  return status;
}

export function timeAgoLabel(locale: Locale, iso: string) {
  const delta = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.round(delta / 60000));
  if (locale === "he") {
    if (minutes < 1) return "עכשיו";
    if (minutes < 60) return `לפני ${minutes} דק׳`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `לפני ${hours} שע׳`;
    return `לפני ${Math.round(hours / 24)} ימים`;
  }
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function timeLeftLabel(locale: Locale, iso: string) {
  const delta = new Date(iso).getTime() - Date.now();
  if (delta <= 0) return locale === "he" ? "פג תוקף" : "expired";
  const minutes = Math.round(delta / 60000);
  if (locale === "he") {
    if (minutes < 60) return `נותרו ${minutes} דק׳`;
    const hours = Math.round(minutes / 60);
    if (hours < 48) return `נותרו ${hours} שע׳`;
    return `נותרו ${Math.round(hours / 24)} ימים`;
  }
  if (minutes < 60) return `${minutes}m left`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h left`;
  return `${Math.round(hours / 24)}d left`;
}

const apiErrors: Record<string, string> = {
  "Search is cooling down": "החיפוש מתקרר לרגע",
  "Search for a place name": "חפשו שם של מקום",
  "Provide a search or coordinates": "צריך חיפוש או קואורדינטות",
  "Place search is unavailable right now": "חיפוש המקומות לא זמין כרגע",
  "Too many uploads, try again shortly": "יותר מדי העלאות, נסו שוב בעוד רגע",
  "Not found": "לא נמצא",
  "This request is no longer open": "הבקשה כבר לא פתוחה",
  "You cannot fulfill your own request": "אי אפשר למלא בקשה של עצמכם",
  "Add a live video to submit": "הוסיפו סרטון חי כדי לשלוח",
  "Add a live photo to submit": "הוסיפו תמונה חיה כדי לשלוח",
  "Video must be under 12 MB": "הסרטון חייב להיות קטן מ-12MB",
  "Photo must be under 3 MB": "התמונה חייבת להיות קטנה מ-3MB",
  "Upload an MP4, WebM, or MOV video": "העלו סרטון MP4, WebM או MOV",
  "Upload a JPEG, PNG, or WebP photo": "העלו תמונת JPEG, PNG או WebP",
  "Capture time is invalid": "זמן הצילום לא תקין",
  "Too many requests, try again shortly": "יותר מדי בקשות, נסו שוב בעוד רגע",
  "Add a place and a short description of what you want to see": "הוסיפו מקום ותיאור קצר של מה שתרצו לראות",
  "Paid requests are turned off": "בקשות בתשלום כבויות כרגע",
  "Choose a request type and a valid price": "בחרו סוג בקשה ומחיר תקין",
  "Pick an expiration window": "בחרו חלון תפוגה",
  "Choose a camera direction from 0 to 359 degrees": "בחרו כיוון מצלמה בין 0 ל-359 מעלות",
  "Add between 1 and 8 valid shot spots": "הוסיפו בין נקודת צילום אחת ל-8 נקודות תקינות",
  "Not enough demo credits for that bounty": "אין מספיק קרדיט דמו לפרס הזה",
  "Too many tips, try again shortly": "יותר מדי טיפים, נסו שוב בעוד רגע",
  "Choose a $1, $2, or $5 demo tip": "בחרו טיפ דמו של 1, 2 או 5 דולר",
  "Tips are only for fulfilled photos": "טיפים אפשריים רק לבקשות שמולאו",
  "Only the requester can send an extra tip": "רק מי שביקש יכול לשלוח טיפ נוסף",
  "You cannot tip yourself": "אי אפשר לתת טיפ לעצמכם",
  "Not enough demo credits for that tip": "אין מספיק קרדיט דמו לטיפ הזה",
  "Top-up limit reached for now": "הגעתם למגבלת ההוספה כרגע",
  "Demo wallet is already topped up": "ארנק הדמו כבר מלא",
  "Slow down a moment": "רגע, לאט יותר",
  "Use a 2–24 character display name": "שם התצוגה צריך להיות בין 2 ל-24 תווים",
  "Cross-site requests are blocked": "בקשות מאתר אחר חסומות",
  "Missing request origin": "חסר מקור הבקשה",
  "Something went wrong": "משהו השתבש",
  "Too many place lookups, try again shortly": "יותר מדי חיפושי מקומות, נסו שוב בעוד רגע",
  "Could not load places right now": "לא ניתן לטעון מקומות כרגע",
  "Provide the visible map area": "צריך את אזור המפה הגלוי",
  "Provide the local day": "צריך את היום המקומי",
  "Choose a rating from 1 to 5": "בחרו דירוג בין 1 ל-5",
  "Write a short review of up to 200 characters": "כתבו חוות דעת קצרה של עד 200 תווים",
  "Add a photo to the review": "הוסיפו תמונה לחוות הדעת",
  "Too many reviews, try again shortly": "יותר מדי חוות דעת, נסו שוב בעוד רגע",
  "You already reviewed this place today": "כבר כתבתם חוות דעת על המקום הזה היום",
  "Too many reports, try again shortly": "יותר מדי דיווחים, נסו שוב בעוד רגע",
  "You cannot report your own review": "אי אפשר לדווח על חוות דעת של עצמכם",
  "You already reported this review": "כבר דיווחתם על חוות הדעת הזו",
  "Could not delete your data": "לא ניתן למחוק את הנתונים",
};

export function translateError(message: string, locale = typeof document === "undefined" ? "he" : document.documentElement.lang === "en" ? "en" : "he") {
  if (locale !== "he") return message;
  return apiErrors[message] ?? message;
}
