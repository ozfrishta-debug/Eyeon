"use client";

import { useEffect, useState } from "react";
import { api, compressImage } from "@/lib/format";
import { timeAgoLabel } from "@/lib/i18n";
import { useI18n } from "@/lib/locale";
import type { MapPlace } from "@/lib/overpass";
import { placeKindLabel, type PlaceReview } from "@/lib/place-types";

type PlacePayload = {
  place: MapPlace;
  average: number | null;
  count: number;
  reviews: PlaceReview[];
  openRequestId: string | null;
};

function localDayBounds() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { dayStart: start.toISOString(), dayEnd: end.toISOString() };
}

export default function PlaceSheet({
  place,
  highlightRequest = false,
  placeActions = false,
  onClose,
  onRefresh,
  onToast,
  onOpenRequest,
}: {
  place: MapPlace;
  highlightRequest?: boolean;
  placeActions?: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onOpenRequest: (id: string) => void;
}) {
  const { locale } = useI18n();
  const he = locale === "he";
  const [data, setData] = useState<PlacePayload | null>(null);
  const [writing, setWriting] = useState(false);
  const [stars, setStars] = useState(5);
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [specialOpen, setSpecialOpen] = useState(false);
  const [specialText, setSpecialText] = useState("");

  async function load() {
    const day = localDayBounds();
    const params = new URLSearchParams({
      ...day,
      kind: place.kind,
      name: place.name,
      lat: String(place.lat),
      lng: String(place.lng),
    });
    const next = await api<PlacePayload>(`/api/places/${place.id}/reviews?${params}`);
    setData(next);
    setLoadError("");
  }

  useEffect(() => {
    setWriting(false);
    setBody("");
    setPhoto(null);
    setPreview("");
    setStars(5);
    setData(null);
    setLoadError("");
    setSpecialOpen(false);
    setSpecialText("");
    load().catch((err: Error) => {
      const message = err.message || (he ? "לא ניתן לטעון חוות דעת" : "Could not load reviews");
      setLoadError(message);
      onToast(message);
    });
    // Reload when the selected place changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.id]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    const compressed = await compressImage(file);
    setPhoto(compressed);
    setPreview(URL.createObjectURL(compressed));
  }

  async function submitReview() {
    if (!photo) {
      onToast(he ? "צלמו תמונה לחוות הדעת" : "Add a photo to the review");
      return;
    }
    if (body.trim().length < 2) {
      onToast(he ? "כתבו חוות דעת קצרה" : "Write a short review");
      return;
    }
    setBusy(true);
    try {
      const position = await new Promise<GeolocationPosition | null>((resolve) => {
        if (!navigator.geolocation) {
          resolve(null);
          return;
        }
        navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
          enableHighAccuracy: true,
          timeout: 8000,
        });
      });
      const day = localDayBounds();
      const form = new FormData();
      form.set("photo", photo, "review.jpg");
      form.set("stars", String(stars));
      form.set("body", body.trim());
      form.set("dayStart", day.dayStart);
      form.set("dayEnd", day.dayEnd);
      form.set("kind", place.kind);
      form.set("name", place.name);
      form.set("lat", String(place.lat));
      form.set("lng", String(place.lng));
      if (position) {
        form.set("reviewLat", String(position.coords.latitude));
        form.set("reviewLng", String(position.coords.longitude));
      }
      const next = await api<PlacePayload>(`/api/places/${place.id}/reviews`, { method: "POST", body: form });
      setData(next);
      setWriting(false);
      setBody("");
      setPhoto(null);
      setPreview("");
      await onRefresh();
      onToast(he ? "חוות הדעת פורסמה." : "Review posted.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : he ? "לא ניתן לפרסם את חוות הדעת" : "Could not post the review");
    } finally {
      setBusy(false);
    }
  }

  async function createPlaceRequest(requestType: "free_photo" | "free_video" | "special_request", prompt: string) {
    const placeName = place.name.trim().slice(0, 80);
    if (placeName.length < 2) {
      onToast(he ? "למקום אין שם תקין" : "This place has no usable name");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ request: { id: string } }>("/api/requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lat: place.lat,
          lng: place.lng,
          placeName,
          prompt,
          requestType,
          bountyCents: 0,
          expiryId: "24h",
          spots: [{ lat: place.lat, lng: place.lng, headingDeg: null }],
        }),
      });
      await onRefresh();
      onToast(he ? "הבקשה פורסמה." : "Request posted.");
      if (result.request?.id) onOpenRequest(result.request.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : he ? "לא ניתן ליצור את הבקשה" : "Could not create the request");
    } finally {
      setBusy(false);
    }
  }

  async function requestReview() {
    setBusy(true);
    try {
      const result = await api<{ request: { id: string } }>(`/api/places/${place.id}/request-review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(place),
      });
      await onRefresh();
      await load();
      onToast(he ? "בקשת חוות הדעת פורסמה." : "Review request posted.");
      if (result.request?.id) onOpenRequest(result.request.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : he ? "לא ניתן לבקש חוות דעת" : "Could not request a review");
    } finally {
      setBusy(false);
    }
  }

  async function reportReview(id: string) {
    try {
      await api(`/api/reviews/${id}/report`, { method: "POST" });
      await load();
      onToast(he ? "הדיווח נשלח." : "Report sent.");
    } catch (err) {
      onToast(err instanceof Error ? err.message : he ? "לא ניתן לדווח" : "Could not report");
    }
  }

  const reviews = data?.reviews ?? [];
  const empty = data != null && reviews.length === 0;
  const ready = data != null;
  const openRequestId = data?.openRequestId ?? null;
  const showRequest = ready && !openRequestId && (empty || highlightRequest);

  return (
    <div className={`stack place-sheet${ready ? " is-ready" : ""}${placeActions ? " is-actions" : ""}`} dir={he ? "rtl" : "ltr"}>
      <div className="spread">
        <div>
          <h2 className="panel-title">{place.name}</h2>
          <div className="muted">{placeKindLabel(place.kind, locale)}</div>
        </div>
        <button className="tiny" onClick={onClose}>{he ? "סגור" : "Close"}</button>
      </div>

      {placeActions && (
        <div className="place-actions">
          <button
            type="button"
            disabled={busy || !ready}
            onClick={() => {
              if (openRequestId) onOpenRequest(openRequestId);
              else void requestReview();
            }}
          >
            {he ? "בקש חוות דעת" : "Request a review"}
          </button>
          <button type="button" disabled={busy} onClick={() => void createPlaceRequest("free_photo", he ? "תמונה עדכנית מהמקום" : "A current photo from this place")}>
            {he ? "בקש תמונה" : "Request a photo"}
          </button>
          <button type="button" disabled={busy} onClick={() => void createPlaceRequest("free_video", he ? "סרטון עדכני מהמקום" : "A current video from this place")}>
            {he ? "בקש סרטון" : "Request a video"}
          </button>
          <button type="button" disabled={busy} onClick={() => setSpecialOpen(true)}>
            {he ? "בקשה מיוחדת" : "Special request"}
          </button>
        </div>
      )}

      {placeActions && specialOpen && (
        <div className="stack">
          <textarea
            value={specialText}
            maxLength={180}
            placeholder={he ? "מה תרצו לדעת מהמקום?" : "What do you want to know from this place?"}
            onChange={(event) => setSpecialText(event.target.value)}
          />
          <button
            className="primary"
            type="button"
            disabled={busy}
            onClick={() => {
              const prompt = specialText.trim();
              if (prompt.length < 8) {
                onToast(he ? "כתבו תיאור קצר, לפחות 8 תווים" : "Write a short description of at least 8 characters");
                return;
              }
              void createPlaceRequest("special_request", prompt);
            }}
          >
            {he ? "שלח בקשה מיוחדת" : "Send special request"}
          </button>
        </div>
      )}

      <div className="place-score">
        {!ready ? (
          <span>{loadError || (he ? "טוען חוות דעת מהיום…" : "Loading today’s reviews…")}</span>
        ) : data.count ? (
          <>
            <strong>{data.average?.toFixed(1)}</strong>
            <span>{he ? `${data.count} חוות דעת היום` : `${data.count} reviews today`}</span>
          </>
        ) : (
          <span>{he ? "אין עדיין חוות דעת מהיום" : "No reviews from today yet"}</span>
        )}
      </div>

      {!placeActions && ready && openRequestId && (
        <button className="primary" onClick={() => onOpenRequest(openRequestId)}>
          {he ? "יש בקשת חוות דעת פתוחה מהמקום" : "A review request is already open"}
        </button>
      )}

      {!placeActions && showRequest && (
        <button className={`primary${highlightRequest ? " is-highlighted" : ""}`} disabled={busy} onClick={() => void requestReview()}>
          {he ? "בקש חוות דעת מהמקום" : "Request a review from this place"}
        </button>
      )}

      {ready && !writing ? (
        <button className="ghost" onClick={() => setWriting(true)}>
          {he ? "כתוב חוות דעת" : "Write a review"}
        </button>
      ) : writing ? (
        <div className="stack review-form">
          <div className="star-row" role="radiogroup" aria-label={he ? "דירוג" : "Rating"}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className={value <= stars ? "is-on" : ""}
                aria-label={`${value}`}
                onClick={() => setStars(value)}
              >
                ★
              </button>
            ))}
          </div>
          <textarea
            value={body}
            maxLength={200}
            placeholder={he ? "חוות דעת קצרה, עד 200 תווים" : "Short review, up to 200 characters"}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="muted">{body.trim().length}/200</div>
          {preview && <img className="photo-hero" src={preview} alt="" />}
          <label className="ghost" style={{ display: "inline-block" }}>
            {he ? "צלמו תמונה" : "Take a photo"}
            <input hidden type="file" accept="image/*" capture="environment" onChange={(event) => void onFile(event.target.files?.[0])} />
          </label>
          <button className="primary" disabled={busy} onClick={() => void submitReview()}>
            {he ? "פרסם חוות דעת" : "Post review"}
          </button>
        </div>
      ) : null}

      <div className="stack">
        {reviews.map((review) => (
          <article key={review.id} className="card review-card">
            <img className="media-compact" src={review.photoUrl} alt="" />
            <div className="spread">
              <strong>{"★".repeat(review.stars)}{"☆".repeat(5 - review.stars)}</strong>
              <span className="muted">{timeAgoLabel(locale, review.createdAt)}</span>
            </div>
            <p>{review.body}</p>
            <div className="spread">
              <span className="muted">{review.authorName}</span>
              {review.onSite && <span className="onsite-badge">{he ? "במקום" : "On site"}</span>}
            </div>
            <button className="tiny" onClick={() => void reportReview(review.id)}>{he ? "דווח" : "Report"}</button>
          </article>
        ))}
      </div>
    </div>
  );
}
