import type { RequestType } from "./types";

export type Locale = "he" | "en";

export const LOCALE_KEY = "eyeon_lang";

export function isLocale(value: unknown): value is Locale {
  return value === "he" || value === "en";
}

export function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "he";
  try {
    const stored = window.localStorage.getItem(LOCALE_KEY);
    return stored === "en" ? "en" : "he";
  } catch {
    return "he";
  }
}

export function applyLocale(locale: Locale) {
  const root = document.documentElement;
  root.lang = locale;
  root.dir = locale === "he" ? "rtl" : "ltr";
  document.title = locale === "he" ? "SpotPeek — תמונות וביקורות חיות מכל מקום" : "SpotPeek — Live photos and reviews from anywhere";
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // Ignore private-mode storage failures and keep the in-memory choice.
  }
}

const en = {
  demoMode: "Demo Mode",
  demoWallet: "Demo wallet",
  searchPlace: "Search a city, street, or landmark",
  searchAction: "Search",
  searchingPlaces: "Searching…",
  noSearchResults: "No matching address",
  searchAddress: "Address",
  searchBusinessHit: "Business",
  searchRequestHit: "Request",
  clearSearchPin: "Clear",
  requestHere: "Request live media here",
  all: "All",
  requests: "Requests",
  businesses: "Businesses",
  tapMapRequest: "Tap map to request",
  tapMapBusiness: "Tap map to add business",
  signedInAs: "Signed in as",
  requestMedia: "Request media",
  wallet: "Wallet",
  live: "Live",
  directory: "Directory",
  hide: "Hide",
  hidePanel: "Hide panel",
  showPlaces: "Show places",
  showWallet: "Show wallet",
  showRequests: "Show requests",
  dropPin: "Drop a pin",
  walletNav: "Wallet",
  cancelPin: "Cancel",
  fabRequest: "Request photo, video, or review",
  fabAddBusiness: "Add a business",
  pinHintRequest: "Tap the map to place the request",
  pinHintBusiness: "Tap the map to place the business",
  pinPickerHint: "Tap the map or drag the pin to mark a spot",
  confirmLocation: "Confirm location",
  lookingUpPlace: "Looking up this place…",
  noLedger: "No wallet activity yet.",
  dropPinHint: "Tap anywhere on the map to drop a pin",
  map: "Map",
  satellite: "Satellite",
  mapStyle: "Map style",
  myLocation: "My Location",
  locating: "Finding your location…",
  locationDenied: "Unable to find your location — please allow location access in your browser",
  locationUnavailable: "Unable to find your location right now — please try again",
  locationTimeout: "Finding your location took too long — please try again",
  locationUnsupported: "Location is not available in this browser",
  places: "Places",
  liveMediaRequests: "Live media requests",
  open: "Open",
  fulfilled: "Fulfilled",
  newest: "Newest",
  highestBounty: "Highest bounty",
  allTypes: "All types",
  searchBusiness: "Search name, city, or category",
  newBusiness: "New",
  reviewsCount: "reviews",
  noRequests: "No requests in this view yet.",
  noBusinesses: "No businesses match this search.",
  createRequest: "Create a request",
  close: "Close",
  businessToReview: "Business to review",
  linkedTo: "Linked to",
  enterBusinessName: "Or enter a business name",
  placeName: "Place name",
  reviewPrompt: "What should the live review cover? Wait time, food, service, vibe, cleanliness…",
  businessPrompt: "Is there a line right now? How full is the patio?",
  placePrompt: "What do you want to see right now? Weather, crowd, sunset, street view…",
  free: "Free",
  customPrice: "Custom price in dollars",
  lockedPrice: "Locked price",
  posting: "Posting…",
  postFreeReview: "Post free review request",
  postFreeRequest: "Post free request",
  postRequest: "Post request",
  chooseReviewPrice: "Choose Free or a price of $0 or more",
  setPriceAboveZero: "Set a price above $0",
  pickBusiness: "Pick a nearby business or enter a business name",
  requestPostedHold: "Request posted. Demo bounty is on hold.",
  freeRequestPosted: "Free request posted.",
  couldNotCreate: "Could not create request",
  addBusiness: "Add a business",
  businessName: "Business name",
  city: "City",
  address: "Address or location",
  shortDescription: "Short description",
  saving: "Saving…",
  pinBusiness: "Pin this business",
  businessAdded: "Business added to the map",
  couldNotAddBusiness: "Could not add business",
  askedBy: "Asked by",
  viewBusiness: "View business",
  liveVerified: "Live Verified Review",
  gpsVerified: "GPS Verified",
  demoLocation: "Demo Location",
  extraTips: "Extra tips",
  waitingReview: "Waiting for someone at this location to send a live review.",
  waitingVideo: "Waiting for someone at this location to send live video.",
  waitingPhoto: "Waiting for someone at this location to send a live photo.",
  writeReview: "Write the live review",
  recordVideo: "Record the live video",
  takePhoto: "Take the live photo",
  reviewPlaceholder: "Vibe, wait time, food or service, cleanliness, and your honest take",
  optionalMedia: "Optional live photo or short video",
  openCamera: "Open live camera",
  captureFrame: "Capture frame",
  startRecording: "Start recording",
  stopRecording: "Stop recording",
  cameraCapture: "Camera capture",
  uploadPhotoOrVideo: "Upload photo or video",
  uploadVideo: "Upload video",
  uploadPhoto: "Upload photo",
  submitGps: "Submit with GPS if available",
  submitDemo: "Submit with Demo Location",
  demoLocationHelp: "Demo Location is for testing from afar and is labeled separately from GPS Verified.",
  cameraUnavailable: "Camera unavailable. Use capture or upload instead.",
  recordingUnavailable: "Recording is unavailable. Upload a video instead.",
  videoTooBig: "Video must be under 12 MB",
  writeReviewFirst: "Write a short live review first",
  needVideo: "Record or upload a video first",
  needPhoto: "Take or upload a photo first",
  gpsUnavailable: "GPS unavailable. Submitting with Demo Location.",
  reviewSubmitted: "Review submitted.",
  videoSubmitted: "Video submitted.",
  photoSubmitted: "Photo submitted.",
  addedToWallet: "added to your Demo Wallet.",
  couldNotSubmit: "Could not submit photo",
  extraTip: "Extra tip",
  tipSent: "demo tip",
  sentTip: "Sent a",
  couldNotTip: "Could not send tip",
  noRatings: "No ratings yet",
  noHotelRating: "Not rated yet",
  hotelZoomHint: "Zoom into any city to load all local hotels",
  restaurantZoomHint: "Zoom into any city to load all local restaurants",
  requestLiveMedia: "Request Live Media Here",
  requestLiveReview: "Request Live Review",
  recentLiveMedia: "Recent live media",
  openRequestsHere: "Open requests here",
  ratePlace: "Rate this place",
  optionalReview: "Optional short review",
  saveRating: "Save rating",
  ratingSaved: "Rating saved",
  couldNotRate: "Could not save rating",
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
  language: "Language",
  meters: "m",
  km: "km",
  justNow: "just now",
  expired: "expired",
  photoFrom: "Live photo from",
  reviewPhotoFrom: "Live review photo from",
  previewAlt: "Selected live photo preview",
  videoPin: "VIDEO",
  somethingWrong: "Something went wrong",
} as const;

const he: Record<keyof typeof en, string> = {
  demoMode: "מצב דמו",
  demoWallet: "ארנק דמו",
  searchPlace: "חפשו עיר, רחוב או ציון דרך",
  searchAction: "חיפוש",
  searchingPlaces: "מחפש…",
  noSearchResults: "לא נמצאה כתובת",
  searchAddress: "כתובת",
  searchBusinessHit: "בית עסק",
  searchRequestHit: "בקשה",
  clearSearchPin: "נקה",
  requestHere: "בקש מדיה חיה כאן",
  all: "הכל",
  requests: "בקשות",
  businesses: "בתי עסק",
  tapMapRequest: "לחצו על המפה כדי לבקש",
  tapMapBusiness: "לחצו על המפה כדי להוסיף בית עסק",
  signedInAs: "מחוברים בתור",
  requestMedia: "בקשת מדיה",
  wallet: "ארנק דמו",
  live: "חי",
  directory: "רשימה",
  hide: "הסתר",
  hidePanel: "הסתרת החלונית",
  showPlaces: "הצג בתי עסק",
  showWallet: "הצג ארנק",
  showRequests: "הצג בקשות",
  dropPin: "נעצו סיכה",
  walletNav: "ארנק",
  cancelPin: "ביטול",
  fabRequest: "בקש תמונה/סרטון/ביקורת",
  fabAddBusiness: "הוסף בית עסק",
  pinHintRequest: "לחצו על המפה למיקום הבקשה",
  pinHintBusiness: "לחצו על המפה למיקום בית העסק",
  pinPickerHint: "סמן נקודה על המפה או גרור את הסמן",
  confirmLocation: "אשר מיקום",
  lookingUpPlace: "מחפש את שם המקום…",
  noLedger: "עדיין אין תנועות בארנק.",
  dropPinHint: "לחצו בכל מקום במפה כדי לנעוץ סיכה",
  map: "מפה",
  satellite: "לוויין",
  mapStyle: "סגנון המפה",
  myLocation: "המיקום שלי",
  locating: "מאתר את המיקום…",
  locationDenied: "לא ניתן לאתר את המיקום שלך — ודא שאישרת גישה למיקום בדפדפן",
  locationUnavailable: "לא ניתן לאתר את המיקום שלך כרגע — נסו שוב",
  locationTimeout: "איתור המיקום ארך יותר מדי — נסו שוב",
  locationUnsupported: "המיקום לא זמין בדפדפן הזה",
  places: "בתי עסק",
  liveMediaRequests: "בקשות למדיה חיה",
  open: "פתוחות",
  fulfilled: "מולאו",
  newest: "החדשות ביותר",
  highestBounty: "הפרס הגבוה ביותר",
  allTypes: "כל הסוגים",
  searchBusiness: "חיפוש לפי שם, עיר או קטגוריה",
  newBusiness: "חדש",
  reviewsCount: "ביקורות",
  noRequests: "אין עדיין בקשות בתצוגה הזו.",
  noBusinesses: "לא נמצאו בתי עסק לחיפוש הזה.",
  createRequest: "יצירת בקשה",
  close: "סגור",
  businessToReview: "בית העסק לביקורת",
  linkedTo: "מקושר אל",
  enterBusinessName: "או הקלידו שם של בית עסק",
  placeName: "שם המקום",
  reviewPrompt: "מה הביקורת החיה צריכה לכסות? זמן המתנה, אוכל, שירות, אווירה, ניקיון…",
  businessPrompt: "יש עכשיו תור? כמה מלא הפטיו?",
  placePrompt: "מה תרצו לראות עכשיו? מזג אוויר, קהל, שקיעה, מראה רחוב…",
  free: "חינם",
  customPrice: "מחיר מותאם בדולרים",
  lockedPrice: "מחיר קבוע",
  posting: "מפרסמים…",
  postFreeReview: "פרסום בקשת ביקורת בחינם",
  postFreeRequest: "פרסום בקשה בחינם",
  postRequest: "פרסום בקשה",
  chooseReviewPrice: "בחרו חינם או מחיר של 0 דולר ומעלה",
  setPriceAboveZero: "קבעו מחיר גבוה מ-0 דולר",
  pickBusiness: "בחרו בית עסק קרוב או הקלידו שם",
  requestPostedHold: "הבקשה פורסמה. פרס הדמו שמור.",
  freeRequestPosted: "הבקשה החינמית פורסמה.",
  couldNotCreate: "לא ניתן ליצור את הבקשה",
  addBusiness: "הוספת בית עסק",
  businessName: "שם בית העסק",
  city: "עיר",
  address: "כתובת או מיקום",
  shortDescription: "תיאור קצר",
  saving: "שומרים…",
  pinBusiness: "נעיצת בית העסק",
  businessAdded: "בית העסק נוסף למפה",
  couldNotAddBusiness: "לא ניתן להוסיף את בית העסק",
  askedBy: "התבקש על ידי",
  viewBusiness: "צפייה בבית העסק",
  liveVerified: "ביקורת חיה מאומתת",
  gpsVerified: "אומת ב-GPS",
  demoLocation: "מיקום דמו",
  extraTips: "טיפים נוספים",
  waitingReview: "ממתינים שמישהו במקום ישלח ביקורת חיה.",
  waitingVideo: "ממתינים שמישהו במקום ישלח סרטון חי.",
  waitingPhoto: "ממתינים שמישהו במקום ישלח תמונה חיה.",
  writeReview: "כתיבת הביקורת החיה",
  recordVideo: "צילום הסרטון החי",
  takePhoto: "צילום התמונה החיה",
  reviewPlaceholder: "אווירה, זמן המתנה, אוכל או שירות, ניקיון, והרושם הכנה שלכם",
  optionalMedia: "תמונה חיה או סרטון קצר, לא חובה",
  openCamera: "פתיחת מצלמה חיה",
  captureFrame: "צילום פריים",
  startRecording: "התחלת הקלטה",
  stopRecording: "עצירת הקלטה",
  cameraCapture: "צילום במצלמה",
  uploadPhotoOrVideo: "העלאת תמונה או סרטון",
  uploadVideo: "העלאת סרטון",
  uploadPhoto: "העלאת תמונה",
  submitGps: "שליחה עם GPS אם זמין",
  submitDemo: "שליחה עם מיקום דמו",
  demoLocationHelp: "מיקום דמו מיועד לבדיקה מרחוק, ומסומן בנפרד מאימות GPS.",
  cameraUnavailable: "המצלמה לא זמינה. אפשר לצלם או להעלות במקום.",
  recordingUnavailable: "ההקלטה לא זמינה. העלו סרטון במקום.",
  videoTooBig: "הסרטון חייב להיות קטן מ-12MB",
  writeReviewFirst: "כתבו קודם ביקורת חיה קצרה",
  needVideo: "צלמו או העלו סרטון קודם",
  needPhoto: "צלמו או העלו תמונה קודם",
  gpsUnavailable: "GPS לא זמין. שולחים עם מיקום דמו.",
  reviewSubmitted: "הביקורת נשלחה.",
  videoSubmitted: "הסרטון נשלח.",
  photoSubmitted: "התמונה נשלחה.",
  addedToWallet: "נוספו לארנק הדמו.",
  couldNotSubmit: "לא ניתן לשלוח",
  extraTip: "טיפ נוסף",
  tipSent: "טיפ דמו",
  sentTip: "נשלח",
  couldNotTip: "לא ניתן לשלוח טיפ",
  noRatings: "עדיין אין דירוגים",
  noHotelRating: "ללא דירוג עדיין",
  hotelZoomHint: "התקרבו לכל עיר כדי לטעון את כל המלונות באזור",
  restaurantZoomHint: "התקרבו לכל עיר כדי לטעון את כל המסעדות באזור",
  requestLiveMedia: "בקש תמונה/סרטון חי מכאן",
  requestLiveReview: "בקש ביקורת חיה",
  recentLiveMedia: "מדיה חיה אחרונה",
  openRequestsHere: "בקשות פתוחות כאן",
  ratePlace: "דרג בית עסק",
  optionalReview: "ביקורת קצרה, לא חובה",
  saveRating: "שמירת דירוג",
  ratingSaved: "הדירוג נשמר",
  couldNotRate: "לא ניתן לשמור את הדירוג",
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
  language: "שפה",
  meters: "מ׳",
  km: "ק״מ",
  justNow: "עכשיו",
  expired: "פג תוקף",
  photoFrom: "תמונה חיה מ",
  reviewPhotoFrom: "תמונת ביקורת חיה מ",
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
    free_photo: { title: "Free Photo", priceLabel: "Free" },
    paid_photo_1: { title: "Paid Photo", priceLabel: "$1" },
    special_request: { title: "Special Request", priceLabel: "Set your price" },
    free_video: { title: "Free Video", priceLabel: "Free" },
    paid_video: { title: "Paid Video", priceLabel: "Set your price" },
    business_review: { title: "Business Review", priceLabel: "Free or paid" },
  },
  he: {
    free_photo: { title: "תמונה בחינם", priceLabel: "חינם" },
    paid_photo_1: { title: "תמונה בתשלום ($1)", priceLabel: "$1" },
    special_request: { title: "בקשה מיוחדת", priceLabel: "קבע מחיר" },
    free_video: { title: "סרטון בחינם", priceLabel: "חינם" },
    paid_video: { title: "סרטון בתשלום", priceLabel: "קבע מחיר" },
    business_review: { title: "ביקורת על בית עסק", priceLabel: "חינם או מחיר מותאם" },
  },
};

export function requestTypeCopy(locale: Locale, type: RequestType) {
  return requestCopy[locale][type];
}

function dollars(bountyCents: number) {
  return (bountyCents / 100).toFixed(bountyCents % 100 === 0 ? 0 : 2);
}

export function localizedBadge(locale: Locale, type: RequestType, bountyCents: number): string {
  if (locale === "he") {
    if (type === "free_photo") return "תמונה בחינם";
    if (type === "paid_photo_1") return "תמונה • $1";
    if (type === "special_request") return `מיוחדת • $${dollars(bountyCents)}`;
    if (type === "free_video") return "סרטון בחינם";
    if (type === "paid_video") return `סרטון • $${dollars(bountyCents)}`;
    return bountyCents <= 0 ? "ביקורת בחינם" : `ביקורת • $${dollars(bountyCents)}`;
  }
  if (type === "free_photo") return "FREE PHOTO";
  if (type === "paid_photo_1") return "$1 PHOTO";
  if (type === "special_request") return `SPECIAL • $${dollars(bountyCents)}`;
  if (type === "free_video") return "FREE VIDEO";
  if (type === "business_review") return bountyCents <= 0 ? "FREE REVIEW" : `REVIEW • $${dollars(bountyCents)}`;
  return `VIDEO • $${dollars(bountyCents)}`;
}

const categories: Record<Locale, Record<string, string>> = {
  en: {
    All: "All",
    Restaurants: "Restaurants",
    Nightlife: "Nightlife & Entertainment",
    Cafes: "Cafes",
    Hotels: "Hotels",
    Attractions: "Attractions",
    Shops: "Shops",
  },
  he: {
    All: "הכל",
    Restaurants: "מסעדות",
    Nightlife: "מקומות בילוי",
    Cafes: "בתי קפה",
    Hotels: "מלונות",
    Attractions: "אטרקציות",
    Shops: "חנויות",
  },
};

export function categoryLabel(locale: Locale, category: string) {
  return categories[locale][category] ?? category;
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
  "Upload a JPEG, PNG, WebP, MP4, WebM, or MOV file": "העלו קובץ JPEG, PNG, WebP, MP4, WebM או MOV",
  "Upload an MP4, WebM, or MOV video": "העלו סרטון MP4, WebM או MOV",
  "Upload a JPEG, PNG, or WebP photo": "העלו תמונת JPEG, PNG או WebP",
  "This review request is missing a business": "לבקשת הביקורת חסר בית עסק",
  "Choose a rating from 1 to 5 stars": "בחרו דירוג בין כוכב אחד לחמישה",
  "Write a short live review of the business": "כתבו ביקורת חיה קצרה על בית העסק",
  "Capture time is invalid": "זמן הצילום לא תקין",
  "Too many requests, try again shortly": "יותר מדי בקשות, נסו שוב בעוד רגע",
  "Add a place and a short description of what you want to see": "הוסיפו מקום ותיאור קצר של מה שתרצו לראות",
  "Choose a request type and a valid price": "בחרו סוג בקשה ומחיר תקין",
  "Pick an expiration window": "בחרו חלון תפוגה",
  "That business was not found": "בית העסק לא נמצא",
  "Pick a nearby business or enter a business name": "בחרו בית עסק קרוב או הקלידו שם",
  "Not enough demo credits for that bounty": "אין מספיק קרדיט דמו לפרס הזה",
  "Too many reviews, try again shortly": "יותר מדי ביקורות, נסו שוב בעוד רגע",
  "Keep the review under 180 characters": "הביקורת צריכה להיות עד 180 תווים",
  "Too many new places, try again shortly": "יותר מדי מקומות חדשים, נסו שוב בעוד רגע",
  "Add a name, city, address, and short description": "הוסיפו שם, עיר, כתובת ותיאור קצר",
  "Pick a category": "בחרו קטגוריה",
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
};

export function translateError(message: string, locale = typeof document === "undefined" ? "he" : document.documentElement.lang === "en" ? "en" : "he") {
  if (locale !== "he") return message;
  return apiErrors[message] ?? message;
}
