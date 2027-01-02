"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LedgerEntry, PhotoRequest, RequestType, UserPublic } from "@/lib/types";
import { FREE_REQUEST_TYPES, PAYMENTS_ENABLED } from "@/lib/config";
import { EXPIRY_OPTIONS, REQUEST_TYPES, defaultCustomCents, isCustomPrice } from "@/lib/types";
import { api, compressImage, formatStamp, money } from "@/lib/format";
import { expiryLabel, ledgerLabel, localizedBadge, requestTypeCopy, statusLabel, timeAgoLabel, timeLeftLabel } from "@/lib/i18n";
import { headingLabel } from "@/lib/heading";
import { useI18n } from "@/lib/locale";
import { MAX_SHOT_SPOTS, requestSpots, type ShotSpot } from "@/lib/spots";
import { validLatLng } from "@/lib/validate";
import type { PickerMarker } from "./WorldMap";
import PwaInstall, { InstallAppButton } from "./PwaInstall";
import PlaceSheet from "./PlaceSheet";
import DeleteDataControl from "./DeleteDataControl";
import { PLACE_MIN_ZOOM, type MapPlace } from "@/lib/overpass";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false });

type Tab = "map" | "requests" | "wallet";
type Sheet =
  | { kind: "none" }
  | { kind: "list" }
  | { kind: "request"; id: string }
  | { kind: "create-request" }
  | { kind: "wallet" }
  | { kind: "place"; place: MapPlace; requestReview?: boolean };

type Bootstrap = {
  me: UserPublic;
  requests: PhotoRequest[];
  ledger: LedgerEntry[];
  eventId: number;
};

let firstBootstrap: Promise<Bootstrap> | null = null;

function loadBootstrap() {
  if (!firstBootstrap) {
    firstBootstrap = api<Bootstrap>("/api/bootstrap").catch((error) => {
      firstBootstrap = null;
      throw error;
    });
  }
  return firstBootstrap;
}

export default function EyeOnApp() {
  const { locale, t } = useI18n();
  const [me, setMe] = useState<UserPublic | null>(null);
  const [requests, setRequests] = useState<PhotoRequest[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [tab, setTab] = useState<Tab>("map");
  const [sheet, setSheet] = useState<Sheet>({ kind: "list" });
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ label: string; lat: number; lng: number; zoom: number; kind: "city" | "address" }>>([]);
  const [placeHits, setPlaceHits] = useState<Array<{ id: string; kind: "restaurant" | "hotel"; name: string; city: string; lat: number; lng: number }>>([]);
  const [searching, setSearching] = useState(false);
  const [searchMiss, setSearchMiss] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchPin, setSearchPin] = useState<{ lat: number; lng: number; label: string; zoom: number } | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);
  const [draftSpots, setDraftSpots] = useState<ShotSpot[]>([]);
  const [placeName, setPlaceName] = useState("");
  const [requestPicker, setRequestPicker] = useState(false);
  const [placePicker, setPlacePicker] = useState(false);
  const [pickerMarkers, setPickerMarkers] = useState<PickerMarker[]>([]);
  const [activePickerId, setActivePickerId] = useState<string | null>(null);
  const [draftHeading, setDraftHeading] = useState<number | null>(null);
  const pickerSeq = useRef(1);
  const [pickerResumeForm, setPickerResumeForm] = useState(false);
  const [pickerLabel, setPickerLabel] = useState("");
  const [pickerLooking, setPickerLooking] = useState(false);
  const [sheetCollapsed, setSheetCollapsed] = useState(true);
  const [requestFilter, setRequestFilter] = useState<"open" | "fulfilled">("open");
  const [requestSort, setRequestSort] = useState<"newest" | "bounty">("newest");
  const [typeFilter, setTypeFilter] = useState<"all" | RequestType>("all");
  const [viewport, setViewport] = useState<{ south: number; west: number; north: number; east: number; zoom: number } | null>(null);
  const [places, setPlaces] = useState<MapPlace[]>([]);
  const [placeLayer, setPlaceLayer] = useState(false);
  const [showRestaurants, setShowRestaurants] = useState(false);
  const [showHotels, setShowHotels] = useState(false);
  const eventId = useRef(0);
  const toastTimer = useRef(0);
  const placeLookup = useRef(0);
  const placesLookup = useRef(0);
  const searchLookup = useRef(0);
  const skipSearch = useRef<string | null>(null);

  const showToast = (message: string, duration = 2800) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), duration);
  };

  function locateMe() {
    if (locating) return;
    if (!navigator.geolocation) {
      showToast(t("locationUnsupported"), 4800);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setLocating(false);
        if (!validLatLng(lat, lng)) {
          showToast(t("locationUnavailable"), 4800);
          return;
        }
        setUserLocation({ lat, lng, accuracy: position.coords.accuracy });
        setFlyTo({ lat, lng, zoom: 16 });
        setTab("map");
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) showToast(t("locationDenied"), 4800);
        else if (error.code === error.TIMEOUT) showToast(t("locationTimeout"), 4800);
        else showToast(t("locationUnavailable"), 4800);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  useEffect(() => {
    if (!requestPicker && !placePicker) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (requestPicker) cancelRequestPicker();
      else endPlaceLayer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestPicker, placePicker]);

  const applyBootstrap = useCallback((data: Bootstrap) => {
    setMe(data.me);
    setRequests(data.requests);
    setLedger(data.ledger);
    eventId.current = data.eventId;
  }, []);

  const refresh = useCallback(async () => {
    const data = await api<Bootstrap>("/api/bootstrap");
    applyBootstrap(data);
  }, [applyBootstrap]);

  useEffect(() => {
    let cancelled = false;
    let poll = 0;
    let source: EventSource | null = null;
    loadBootstrap()
      .then((data) => {
        if (cancelled) return;
        applyBootstrap(data);
        poll = window.setInterval(() => {
          refresh().catch(() => undefined);
        }, 3500);
        source = new EventSource(`/api/events?after=${eventId.current}`);
        source.onmessage = () => {
          refresh().catch(() => undefined);
        };
        source.onerror = () => source?.close();
      })
      .catch((err: Error) => showToast(err.message));
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      source?.close();
    };
  }, [applyBootstrap, refresh]);

  const selectedRequest = sheet.kind === "request" ? requests.find((item) => item.id === sheet.id) ?? null : null;

  useEffect(() => {
    if (!placeLayer || !viewport || viewport.zoom < PLACE_MIN_ZOOM) {
      placesLookup.current += 1;
      setPlaces([]);
      return;
    }
    const lookup = ++placesLookup.current;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        south: String(viewport.south),
        west: String(viewport.west),
        north: String(viewport.north),
        east: String(viewport.east),
        zoom: String(viewport.zoom),
      });
      const load = (attempt: number) => {
        api<{ places: MapPlace[] }>(`/api/places?${params}`)
          .then((data) => {
            if (lookup === placesLookup.current) setPlaces(data.places ?? []);
          })
          .catch(() => {
            if (attempt < 2 && lookup === placesLookup.current) {
              window.setTimeout(() => load(attempt + 1), 900);
            }
          });
      };
      load(0);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [viewport, placeLayer]);
  const localHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return requests
      .filter((item) => item.status !== "expired" && `${item.placeName} ${item.prompt}`.toLowerCase().includes(q))
      .slice(0, 4)
      .map((item) => ({ kind: "request" as const, id: item.id, label: item.placeName }));
  }, [query, requests]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      skipSearch.current = null;
      setResults([]);
      setPlaceHits([]);
      setSearching(false);
      setSearchMiss(false);
      return;
    }
    if (skipSearch.current != null) {
      const skipped = skipSearch.current;
      skipSearch.current = null;
      if (q === skipped) return;
    }
    setSearchOpen(true);
    const timer = window.setTimeout(() => {
      void searchPlaces(q);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, locale]);

  const visibleRequests = useMemo(() => {
    const list = requests.filter((item) => item.status === requestFilter && (typeFilter === "all" || item.requestType === typeFilter));
    return list.sort((a, b) => {
      if (requestSort === "bounty") return b.bountyCents - a.bountyCents;
      const aTime = requestFilter === "fulfilled" ? a.fulfilledAt ?? a.createdAt : a.createdAt;
      const bTime = requestFilter === "fulfilled" ? b.fulfilledAt ?? b.createdAt : b.createdAt;
      return +new Date(bTime) - +new Date(aTime);
    });
  }, [requests, requestFilter, requestSort, typeFilter]);

  async function searchPlaces(value: string) {
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      setPlaceHits([]);
      setSearching(false);
      setSearchMiss(false);
      setSearchOpen(false);
      return { places: [], addresses: [] };
    }
    const lookup = ++searchLookup.current;
    setSearching(true);
    setSearchMiss(false);
    const center = mapCenter();
    const placeParams = new URLSearchParams({
      q,
      lang: locale,
      lat: String(center.lat),
      lng: String(center.lng),
    });
    try {
      const [placeData, addressData] = await Promise.all([
        api<{ places: Array<{ id: string; kind: "restaurant" | "hotel"; name: string; city: string; lat: number; lng: number }> }>(
          `/api/places/search?${placeParams}`,
        ).catch(() => ({ places: [] })),
        api<{ results: Array<{ label: string; lat: number; lng: number; zoom: number; kind: "city" | "address" }> }>(
          `/api/geocode?q=${encodeURIComponent(q)}&lang=${locale}`,
        ).catch(() => ({ results: [] })),
      ]);
      if (lookup !== searchLookup.current) return { places: [], addresses: [] };
      setPlaceHits(placeData.places);
      setResults(addressData.results);
      setSearchMiss(placeData.places.length === 0 && addressData.results.length === 0);
      return { places: placeData.places, addresses: addressData.results };
    } catch {
      if (lookup !== searchLookup.current) return { places: [], addresses: [] };
      setResults([]);
      setPlaceHits([]);
      setSearchMiss(true);
      return { places: [], addresses: [] };
    } finally {
      if (lookup === searchLookup.current) setSearching(false);
    }
  }

  function chooseAddress(hit: { label: string; lat: number; lng: number; zoom: number }) {
    const short = (hit.label.split(",")[0] ?? hit.label).trim();
    setResults([]);
    setPlaceHits([]);
    setSearchMiss(false);
    setSearchOpen(false);
    skipSearch.current = short;
    setQuery(short);
    setSearchPin({ lat: hit.lat, lng: hit.lng, label: hit.label, zoom: hit.zoom });
    setFlyTo({ lat: hit.lat, lng: hit.lng, zoom: hit.zoom });
    setTab("map");
    setSheetCollapsed(true);
  }

  function chooseIndexedPlace(hit: { id: string; kind: "restaurant" | "hotel"; name: string; city: string; lat: number; lng: number }) {
    setResults([]);
    setPlaceHits([]);
    setSearchMiss(false);
    setSearchOpen(false);
    skipSearch.current = hit.name;
    setQuery(hit.name);
    setSearchPin(null);
    if (requestPicker) cancelRequestPicker();
    setPlacePicker(true);
    setPlaceLayer(true);
    setShowRestaurants(true);
    setShowHotels(true);
    setFlyTo({ lat: hit.lat, lng: hit.lng, zoom: 16 });
    setSheetCollapsed(false);
    setSheet({
      kind: "place",
      place: { id: hit.id, kind: hit.kind, name: hit.name, lat: hit.lat, lng: hit.lng },
      requestReview: true,
    });
    setTab("map");
  }

  async function submitSearch() {
    const hits = await searchPlaces(query);
    if (hits.places[0]) {
      chooseIndexedPlace(hits.places[0]);
      return;
    }
    if (hits.addresses[0]) {
      chooseAddress(hits.addresses[0]);
      return;
    }
    const local = localHits[0];
    if (!local) {
      setSearchOpen(true);
      return;
    }
    setResults([]);
    setSearchMiss(false);
    setSearchOpen(false);
    openRequest(local.id);
  }

  function mapCenter() {
    if (!viewport) return { lat: 22, lng: 12 };
    const lngSpan = viewport.east >= viewport.west ? viewport.east - viewport.west : viewport.east + 360 - viewport.west;
    return {
      lat: (viewport.south + viewport.north) / 2,
      lng: viewport.west + lngSpan / 2 > 180 ? viewport.west + lngSpan / 2 - 360 : viewport.west + lngSpan / 2,
    };
  }

  function lookupPickerPlace(lat: number, lng: number, knownName?: string) {
    const lookup = ++placeLookup.current;
    if (knownName) {
      setPickerLabel(knownName);
      setPickerLooking(false);
      return;
    }
    setPickerLooking(true);
    setPickerLabel(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    void api<{ label: string; city: string }>(`/api/geocode?lat=${lat}&lng=${lng}&lang=${locale}`)
      .then((data) => {
        if (lookup !== placeLookup.current) return;
        setPickerLabel(data.label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      })
      .catch(() => {
        if (lookup !== placeLookup.current) return;
        setPickerLabel(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      })
      .finally(() => {
        if (lookup === placeLookup.current) setPickerLooking(false);
      });
  }

  const activePicker = pickerMarkers.find((item) => item.id === activePickerId) ?? pickerMarkers[0] ?? null;
  const pickerPin = activePicker ? { lat: activePicker.lat, lng: activePicker.lng } : null;
  const pickerHeading = activePicker?.heading ?? 0;

  function nextPickerId() {
    const id = `spot-${pickerSeq.current}`;
    pickerSeq.current += 1;
    return id;
  }

  function moveRequestPicker(id: string, lat: number, lng: number, placeName?: string) {
    setActivePickerId(id);
    setPickerMarkers((current) => current.map((item) => (item.id === id ? { ...item, lat, lng } : item)));
    lookupPickerPlace(lat, lng, placeName);
  }

  function startRequestPicker(
    at?: { lat: number; lng: number; label?: string },
    options?: { heading?: number; resumeForm?: boolean; spots?: ShotSpot[] },
  ) {
    const restored = options?.spots?.length
      ? options.spots.map((spot) => ({
          id: nextPickerId(),
          lat: spot.lat,
          lng: spot.lng,
          heading: spot.headingDeg ?? 0,
        }))
      : null;
    const start: { lat: number; lng: number; label?: string } = at
      ?? (searchPin ? { lat: searchPin.lat, lng: searchPin.lng, label: searchPin.label } : null)
      ?? mapCenter();
    const markers = restored ?? [{
      id: nextPickerId(),
      lat: start.lat,
      lng: start.lng,
      heading: options?.heading ?? 0,
    }];
    setRequestPicker(true);
    setSheetCollapsed(true);
    setTab("map");
    setSheet({ kind: "none" });
    setPickerMarkers(markers);
    setActivePickerId(markers[0]?.id ?? null);
    setPickerResumeForm(Boolean(options?.resumeForm));
    lookupPickerPlace(markers[0]?.lat ?? start.lat, markers[0]?.lng ?? start.lng, start.label);
  }

  function addRequestPicker() {
    if (pickerMarkers.length >= MAX_SHOT_SPOTS) {
      showToast(locale === "he" ? "אפשר עד 8 סמנים" : "You can add up to 8 markers");
      return;
    }
    const base = activePicker ?? pickerMarkers[pickerMarkers.length - 1];
    if (!base) return;
    const zoom = Math.max(viewport?.zoom ?? 3, 15);
    if ((viewport?.zoom ?? 3) < 15) setFlyTo({ lat: base.lat, lng: base.lng, zoom: 15 });
    const metersPerPixel = (156543.03392 * Math.cos((base.lat * Math.PI) / 180)) / 2 ** zoom;
    const meters = Math.min(220, 48 * metersPerPixel);
    const angle = (pickerMarkers.length * 72 * Math.PI) / 180;
    const lat = base.lat + (Math.cos(angle) * meters) / 111320;
    const lng = base.lng + (Math.sin(angle) * meters) / (111320 * Math.max(0.2, Math.cos((base.lat * Math.PI) / 180)));
    const marker: PickerMarker = {
      id: nextPickerId(),
      lat,
      lng,
      heading: base.heading,
    };
    setPickerMarkers((current) => [...current, marker]);
    setActivePickerId(marker.id);
    lookupPickerPlace(marker.lat, marker.lng);
  }

  function removeActivePicker() {
    if (pickerMarkers.length < 2 || !activePicker) return;
    const next = pickerMarkers.filter((item) => item.id !== activePicker.id);
    setPickerMarkers(next);
    setActivePickerId(next[Math.max(0, next.length - 1)]?.id ?? null);
    const focus = next[Math.max(0, next.length - 1)];
    if (focus) lookupPickerPlace(focus.lat, focus.lng);
  }

  function selectRequestPicker(id: string) {
    const marker = pickerMarkers.find((item) => item.id === id);
    if (!marker) return;
    setActivePickerId(id);
    lookupPickerPlace(marker.lat, marker.lng);
  }

  function cancelRequestPicker() {
    placeLookup.current += 1;
    setRequestPicker(false);
    setPickerMarkers([]);
    setActivePickerId(null);
    setPickerLabel("");
    setPickerLooking(false);
    if (pickerResumeForm && draftPin) {
      setSheet({ kind: "create-request" });
      setSheetCollapsed(false);
    }
    setPickerResumeForm(false);
  }

  async function confirmRequestPicker() {
    if (!pickerMarkers.length) return;
    const spots = pickerMarkers.map((item) => ({ lat: item.lat, lng: item.lng, headingDeg: item.heading }));
    const point = spots[0];
    let label = pickerLabel;
    if (pickerLooking || !label || pickerMarkers.length > 1) {
      try {
        const data = await api<{ label: string; city: string }>(`/api/geocode?lat=${point.lat}&lng=${point.lng}&lang=${locale}`);
        label = data.label || label;
      } catch {
        label = label || `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;
      }
    }
    placeLookup.current += 1;
    setDraftPin({ lat: point.lat, lng: point.lng });
    setDraftSpots(spots);
    setDraftHeading(point.headingDeg);
    setPlaceName(label || `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`);
    setRequestPicker(false);
    setPickerMarkers([]);
    setActivePickerId(null);
    setPickerLooking(false);
    setPickerResumeForm(false);
    setSheet({ kind: "create-request" });
    setSheetCollapsed(false);
    flyToSpots(spots);
  }

  function flyToSpots(spots: Array<{ lat: number; lng: number }>) {
    if (spots.length <= 1) {
      const point = spots[0];
      if (point) setFlyTo({ lat: point.lat, lng: point.lng, zoom: 16 });
      return;
    }
    const lats = spots.map((spot) => spot.lat);
    const lngs = spots.map((spot) => spot.lng);
    const latSpan = Math.max(...lats) - Math.min(...lats);
    const lngSpan = Math.max(...lngs) - Math.min(...lngs);
    const span = Math.max(latSpan, lngSpan, 0.004);
    const zoom = Math.max(13, Math.min(16, Math.floor(Math.log2(360 / span)) - 1));
    setFlyTo({
      lat: (Math.min(...lats) + Math.max(...lats)) / 2,
      lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
      zoom,
    });
  }

  function endPlaceLayer() {
    setPlacePicker(false);
    setPlaceLayer(false);
    setShowRestaurants(false);
    setShowHotels(false);
  }

  function startPlacePicker() {
    if (requestPicker) return;
    setPlacePicker(true);
    setPlaceLayer(true);
    setShowRestaurants(true);
    setShowHotels(true);
    setSheetCollapsed(true);
    setTab("map");
    setSheet({ kind: "none" });
    const zoom = viewport?.zoom ?? 3;
    if (zoom < PLACE_MIN_ZOOM) {
      const center = mapCenter();
      setFlyTo({ lat: center.lat, lng: center.lng, zoom: 16 });
    }
  }

  function handleMapClick(lat: number, lng: number) {
    if (placePicker) return;
    if (requestPicker) {
      if (activePicker) moveRequestPicker(activePicker.id, lat, lng);
      return;
    }
    startRequestPicker({ lat, lng });
  }

  function openRequest(id: string) {
    if (requestPicker) return;
    if (placePicker) endPlaceLayer();
    const item = requests.find((entry) => entry.id === id);
    setSheetCollapsed(false);
    setSheet({ kind: "request", id });
    setTab("map");
    if (item) flyToSpots(requestSpots(item));
  }

  function openPlace(place: MapPlace) {
    if (requestPicker) return;
    const requestReview = placePicker;
    if (!placePicker) endPlaceLayer();
    setSheetCollapsed(false);
    setSheet({ kind: "place", place, requestReview });
    setTab("map");
    setFlyTo({ lat: place.lat, lng: place.lng, zoom: Math.max(viewport?.zoom ?? 16, 16) });
  }

  const sheetOpen = (tab !== "map" || sheet.kind !== "none") && !sheetCollapsed;

  const panel = (
    <Panel
      me={me}
      tab={tab}
      sheet={sheet}
      requests={visibleRequests}
      ledger={ledger}
      selectedRequest={selectedRequest}
      requestFilter={requestFilter}
      requestSort={requestSort}
      typeFilter={typeFilter}
      draftPin={draftPin}
      draftHeading={draftHeading}
      draftSpots={draftSpots}
      placeName={placeName}
      onRequestFilter={setRequestFilter}
      onRequestSort={setRequestSort}
      onTypeFilter={setTypeFilter}
      onOpenRequest={openRequest}
      onOpenPlace={openPlace}
      onClose={() => {
        if (sheet.kind === "place" && placePicker) {
          setSheet({ kind: "none" });
          setSheetCollapsed(true);
          return;
        }
        if (sheet.kind === "place") endPlaceLayer();
        setSheet({ kind: "list" });
      }}
      onPlaceName={(value) => {
        placeLookup.current += 1;
        setPlaceName(value);
      }}
      onDraftHeading={(value) => {
        setDraftHeading(value);
        setDraftSpots((current) => current.map((spot, index) => (
          index === 0 || current.length === 1 ? { ...spot, headingDeg: value } : { ...spot, headingDeg: value == null ? null : spot.headingDeg }
        )));
      }}
      onAdjustDirection={() => {
        if (!draftPin) return;
        const spots = draftSpots.length > 0
          ? draftSpots
          : [{ lat: draftPin.lat, lng: draftPin.lng, headingDeg: draftHeading }];
        startRequestPicker(
          { lat: draftPin.lat, lng: draftPin.lng, label: placeName },
          { heading: draftHeading ?? pickerHeading, resumeForm: true, spots },
        );
      }}
      onPosted={() => {
        setDraftPin(null);
        setDraftHeading(null);
        setDraftSpots([]);
      }}
      onRefresh={refresh}
      onToast={showToast}
      onMe={setMe}
    />
  );

  return (
    <div className={`app-shell ${requestPicker ? "is-pinning" : ""} ${placePicker ? "is-place-picking" : ""} ${sheetOpen ? "sheet-open" : ""} ${sheetOpen && sheet.kind === "place" ? "place-open" : ""}`}>
      <WorldMap
        requests={requests}
        selectedRequestId={selectedRequest?.id ?? null}
        draftPin={draftPin}
        draftSpots={draftSpots}
        searchPin={null}
        userLocation={userLocation}
        locating={locating}
        pickerActive={requestPicker}
        placePickActive={placePicker}
        pickerMarkers={pickerMarkers}
        activePickerId={activePickerId}
        draftHeading={draftHeading}
        flyTo={flyTo}
        locale={locale}
        onLocate={locateMe}
        onMapClick={handleMapClick}
        onPickerMove={moveRequestPicker}
        onPickerHeading={(id, heading) => {
          setPickerMarkers((current) => current.map((item) => (item.id === id ? { ...item, heading } : item)));
        }}
        onSelectPicker={selectRequestPicker}
        onSelectRequest={openRequest}
        onSelectPlace={openPlace}
        onViewport={setViewport}
        places={places}
        showRestaurants={placeLayer && showRestaurants}
        showHotels={placeLayer && showHotels}
        selectedPlaceId={sheet.kind === "place" ? sheet.place.id : null}
      />

      <div className="search-wrap">
        <div className="search-field">
          <button className="search-icon-btn" type="button" aria-label={t("searchAction")} onClick={() => void submitSearch()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16.2 16.2 20 20" />
            </svg>
          </button>
          <input
            className="search-box"
            value={query}
            placeholder={t("searchPlace")}
            enterKeyHint="search"
            onChange={(event) => {
              setQuery(event.target.value);
              setSearchMiss(false);
              setSearchOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void submitSearch();
              }
            }}
          />
        </div>
        {searchOpen && (placeHits.length > 0 || results.length > 0 || localHits.length > 0 || searching || searchMiss) && query.trim().length >= 2 && (
          <div className="search-results">
            {placeHits.map((item) => (
              <button key={item.id} className="search-place" onClick={() => chooseIndexedPlace(item)}>
                <span className="search-place-icon" aria-hidden="true">{item.kind === "hotel" ? "🏨" : "🍽️"}</span>
                <span>
                  <strong>{item.name}</strong>
                  {item.city ? <span className="search-place-city">{item.city}</span> : null}
                </span>
              </button>
            ))}
            {localHits.map((item) => (
              <button
                key={`${item.kind}-${item.id}`}
                onClick={() => {
                  setResults([]);
                  setSearchMiss(false);
                  setSearchOpen(false);
                  openRequest(item.id);
                }}
              >
                <span className="search-kind">{t("searchRequestHit")}</span>
                {item.label}
              </button>
            ))}
            {results.map((item) => (
              <button key={`${item.lat}-${item.lng}-${item.label}`} onClick={() => chooseAddress(item)}>
                <span className="search-kind">{t("searchAddress")}</span>
                {item.label}
              </button>
            ))}
            {searching && placeHits.length === 0 && results.length === 0 && localHits.length === 0 && <div className="search-empty">{t("searchingPlaces")}</div>}
            {!searching && searchMiss && localHits.length === 0 && <div className="search-empty">{t("noSearchResults")}</div>}
          </div>
        )}
      </div>

      {requestPicker && pickerPin && (
        <div className="pin-picker" role="dialog" aria-label={t("pinPickerHint")}>
          <div className="pin-picker-copy">
            <strong>
              {pickerMarkers.length > 1
                ? (locale === "he"
                  ? `סמן ${Math.max(1, pickerMarkers.findIndex((item) => item.id === activePickerId) + 1)} מתוך ${pickerMarkers.length} • ${headingLabel(pickerHeading, locale)}`
                  : `Marker ${Math.max(1, pickerMarkers.findIndex((item) => item.id === activePickerId) + 1)} of ${pickerMarkers.length} • ${headingLabel(pickerHeading, locale)}`)
                : headingLabel(pickerHeading, locale)}
            </strong>
            <span>{t("aimDirection")}</span>
            <span>{pickerLooking ? t("lookingUpPlace") : pickerLabel}</span>
          </div>
          <button className="ghost" type="button" onClick={addRequestPicker}>{t("addMarker")}</button>
          {pickerMarkers.length > 1 && (
            <button className="ghost" type="button" onClick={removeActivePicker}>{t("removeMarker")}</button>
          )}
          <button className="ghost" type="button" onClick={cancelRequestPicker}>{t("cancelPin")}</button>
          <button className="primary" type="button" onClick={confirmRequestPicker}>
            {pickerMarkers.length > 1
              ? (locale === "he" ? `אשר ${pickerMarkers.length} מיקומים` : `Confirm ${pickerMarkers.length} locations`)
              : t("confirmLocation")}
          </button>
        </div>
      )}

      <aside className="sidebar">
        <div className="spread">
          <div>
            <div className="muted">{t("signedInAs")}</div>
            <strong>{me?.displayName ?? "…"}</strong>
          </div>
        </div>
        <div className="desktop-actions">
          <button className="primary" onClick={() => startRequestPicker()}>{t("requestMedia")}</button>
          {PAYMENTS_ENABLED && (
            <button className="ghost" onClick={() => { setTab("wallet"); setSheet({ kind: "wallet" }); setSheetCollapsed(false); }}>{t("wallet")}</button>
          )}
        </div>
        <div className="row" style={{ marginBottom: 10 }}>
          {(["map", "requests"] as Tab[]).map((item) => (
            <button key={item} className={`chip ${tab === item ? "active" : ""}`} onClick={() => {
              setTab(item);
              setSheetCollapsed(false);
              setSheet(item === "wallet" ? { kind: "wallet" } : { kind: "list" });
            }}>
              {item === "map" ? t("live") : t("requests")}
            </button>
          ))}
        </div>
        {panel}
      </aside>

      {sheetOpen && (
        <section className="sheet" key={`${tab}-${sheet.kind}-${"id" in sheet ? sheet.id : ""}`}>
          <div className="sheet-toolbar">
            <button className="sheet-handle" aria-label={t("hidePanel")} onClick={() => {
              if (sheet.kind === "place" && !placePicker) endPlaceLayer();
              setSheetCollapsed(true);
            }} />
            <button className="tiny" onClick={() => {
              if (sheet.kind === "place" && !placePicker) endPlaceLayer();
              setSheetCollapsed(true);
            }}>{t("hide")}</button>
          </div>
          {panel}
          <p className="sheet-attribution">
            © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
          </p>
        </section>
      )}

      <PwaInstall blocked={requestPicker || placePicker || sheetOpen} />

      {!requestPicker ? (
        <div className="fab-wrap">
          <button className="fab" type="button" aria-label={t("fabRequest")} onClick={() => {
            if (placePicker) endPlaceLayer();
            startRequestPicker();
          }}>
            {t("fabRequest")}
          </button>
          <button
            className={`fab fab-review${placePicker ? " is-active" : ""}`}
            type="button"
            aria-label="בקש חוות דעת"
            aria-pressed={placePicker}
            onClick={() => (placePicker ? endPlaceLayer() : startPlacePicker())}
          >
            בקש חוות דעת
          </button>
        </div>
      ) : null}

      <nav className={`bottom-nav ${PAYMENTS_ENABLED ? "" : "is-free"}`}>
        {([
          ["map", t("map")],
          ["requests", t("requests")],
          ...(PAYMENTS_ENABLED ? [["wallet", t("walletNav")] as [Tab, string]] : []),
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => {
              setRequestPicker(false);
              setPickerMarkers([]);
              setActivePickerId(null);
              setPickerResumeForm(false);
              setTab(id);
              if (id === "map") {
                endPlaceLayer();
                setSheetCollapsed(true);
                setSheet({ kind: "none" });
                return;
              }
              endPlaceLayer();
              setSheetCollapsed(false);
              setSheet(id === "wallet" ? { kind: "wallet" } : { kind: "list" });
            }}
          >
            <span className="nav-icon" aria-hidden="true">
              {id === "map" && (
                <svg viewBox="0 0 24 24"><path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" /><circle cx="12" cy="11" r="2.2" /></svg>
              )}
              {id === "requests" && (
                <svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="13" rx="2" /><circle cx="12" cy="12.5" r="3.2" /><path d="M9 6.2 10.2 4h3.6L15 6.2" /></svg>
              )}
              {id === "wallet" && (
                <svg viewBox="0 0 24 24"><rect x="3.5" y="7" width="17" height="12" rx="2.2" /><path d="M3.5 10h17" /><circle cx="16.2" cy="14.2" r="1.1" /></svg>
              )}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Panel(props: {
  me: UserPublic | null;
  tab: Tab;
  sheet: Sheet;
  requests: PhotoRequest[];
  ledger: LedgerEntry[];
  selectedRequest: PhotoRequest | null;
  requestFilter: "open" | "fulfilled";
  requestSort: "newest" | "bounty";
  typeFilter: "all" | RequestType;
  draftPin: { lat: number; lng: number } | null;
  draftHeading: number | null;
  draftSpots: ShotSpot[];
  placeName: string;
  onRequestFilter: (value: "open" | "fulfilled") => void;
  onRequestSort: (value: "newest" | "bounty") => void;
  onTypeFilter: (value: "all" | RequestType) => void;
  onOpenRequest: (id: string) => void;
  onOpenPlace: (place: MapPlace) => void;
  onClose: () => void;
  onPlaceName: (value: string) => void;
  onDraftHeading: (value: number | null) => void;
  onAdjustDirection: () => void;
  onPosted: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onMe: (user: UserPublic) => void;
}) {
  const { sheet, tab } = props;

  if (sheet.kind === "create-request") {
    return <CreateRequestForm {...props} />;
  }
  if (sheet.kind === "request" && props.selectedRequest) {
    return <RequestDetail {...props} request={props.selectedRequest} />;
  }
  if (sheet.kind === "place") {
    return (
      <PlaceSheet
        place={sheet.place}
        highlightRequest={Boolean(sheet.requestReview)}
        placeActions={Boolean(sheet.requestReview)}
        onClose={props.onClose}
        onRefresh={props.onRefresh}
        onToast={props.onToast}
        onOpenRequest={props.onOpenRequest}
      />
    );
  }
  if (PAYMENTS_ENABLED && (sheet.kind === "wallet" || tab === "wallet")) {
    return <WalletView {...props} />;
  }
  return <RequestList {...props} />;
}

function RequestList(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  return (
    <div className="stack">
      <div className="spread">
        <h2 className="panel-title">{t("liveMediaRequests")}</h2>
        <span className="muted">{props.requests.length}</span>
      </div>
      <div className="row">
        <button className={`chip ${props.requestFilter === "open" ? "active" : ""}`} onClick={() => props.onRequestFilter("open")}>{t("open")}</button>
        <button className={`chip ${props.requestFilter === "fulfilled" ? "active" : ""}`} onClick={() => props.onRequestFilter("fulfilled")}>{t("fulfilled")}</button>
        <button className={`chip ${props.requestSort === "newest" ? "active" : ""}`} onClick={() => props.onRequestSort("newest")}>{t("newest")}</button>
        {PAYMENTS_ENABLED && (
          <button className={`chip ${props.requestSort === "bounty" ? "active" : ""}`} onClick={() => props.onRequestSort("bounty")}>{t("highestBounty")}</button>
        )}
      </div>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className={`chip ${props.typeFilter === "all" ? "active" : ""}`} onClick={() => props.onTypeFilter("all")}>{t("allTypes")}</button>
        {REQUEST_TYPES.filter((item) => PAYMENTS_ENABLED || FREE_REQUEST_TYPES.includes(item.id)).map((item) => (
          <button key={item.id} className={`chip ${props.typeFilter === item.id ? "active" : ""}`} onClick={() => props.onTypeFilter(item.id)}>
            {requestTypeCopy(locale, item.id).title}
          </button>
        ))}
      </div>
      {!PAYMENTS_ENABLED && <InstallAppButton />}
      <a className="privacy-link" href="/privacy">{locale === "he" ? "מדיניות פרטיות" : "Privacy policy"}</a>
      <DeleteDataControl compact />
      {props.requests.length === 0 && <p className="muted">{t("noRequests")}</p>}
      {props.requests.map((item) => (
        <div key={item.id} className="card">
          <button style={{ width: "100%", textAlign: "start", color: "inherit", background: "none", border: 0, padding: 0 }} onClick={() => props.onOpenRequest(item.id)}>
            <div className="spread">
              <strong>{item.placeName}</strong>
              <span className="type-badge">{localizedBadge(locale, item.requestType, item.bountyCents)}</span>
            </div>
            <div>{item.prompt}</div>
            <SpotSummary spots={requestSpots(item)} />
            <div className="muted">{item.status === "open" ? timeLeftLabel(locale, item.expiresAt) : timeAgoLabel(locale, item.fulfilledAt ?? item.createdAt)} · {item.requesterName}</div>
          </button>
          {item.status === "fulfilled" && item.photoUrl && <MediaView request={item} compact />}
        </div>
      ))}
    </div>
  );
}

function CreateRequestForm(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  const [prompt, setPrompt] = useState("");
  const [requestType, setRequestType] = useState<RequestType>("free_photo");
  const [custom, setCustom] = useState("10");
  const [expiryId, setExpiryId] = useState<(typeof EXPIRY_OPTIONS)[number]["id"]>("2h");
  const [busy, setBusy] = useState(false);
  const customPrice = PAYMENTS_ENABLED && isCustomPrice(requestType);
  const spotCount = Math.max(1, props.draftSpots.length);
  const lockedPrice = !PAYMENTS_ENABLED || requestType === "free_photo" || requestType === "free_video"
    ? 0
    : requestType === "paid_photo_1" || requestType === "paid_video"
      ? 100 * spotCount
      : null;
  const visibleTypes = REQUEST_TYPES.filter((item) => PAYMENTS_ENABLED || FREE_REQUEST_TYPES.includes(item.id));
  const draftSpots = props.draftSpots.length > 0
    ? props.draftSpots
    : props.draftPin
      ? [{ lat: props.draftPin.lat, lng: props.draftPin.lng, headingDeg: props.draftHeading }]
      : [];

  function chooseType(next: RequestType) {
    setRequestType(next);
    const fallback = defaultCustomCents(next);
    if (fallback != null) setCustom(String(fallback / 100));
  }

  async function submit() {
    if (!props.draftPin) return;
    setBusy(true);
    try {
      const bountyCents = lockedPrice ?? Math.round(Number(custom) * 100);
      if (bountyCents == null || !Number.isInteger(bountyCents) || bountyCents < 0 || (customPrice && bountyCents < 100)) {
        props.onToast(t("setPriceAboveZero"));
        setBusy(false);
        return;
      }
      const data = await api<{ me: UserPublic }>("/api/requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lat: props.draftPin.lat,
          lng: props.draftPin.lng,
          placeName: props.placeName,
          prompt,
          requestType,
          bountyCents,
          expiryId,
          headingDeg: props.draftHeading,
          directionDeg: props.draftHeading,
          spots: draftSpots,
          markers: draftSpots,
        }),
      });
      props.onMe(data.me);
      await props.onRefresh();
      props.onToast(bountyCents > 0 ? t("requestPostedHold") : t("freeRequestPosted"));
      props.onPosted();
      props.onClose();
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t("couldNotCreate"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="spread">
        <h2 className="panel-title">{t("createRequest")}</h2>
        <button className="tiny" onClick={props.onClose}>{t("close")}</button>
      </div>
      <div className="type-grid">
        {visibleTypes.map((item) => (
          <button
            key={item.id}
            className={`type-card ${requestType === item.id ? "active" : ""}`}
            onClick={() => chooseType(item.id)}
          >
            <span className="type-icon">{item.icon}</span>
            <strong>{requestTypeCopy(locale, item.id).title}</strong>
            {PAYMENTS_ENABLED && <span>{requestTypeCopy(locale, item.id).priceLabel}</span>}
          </button>
        ))}
      </div>
      <input className="field" value={props.placeName} onChange={(e) => props.onPlaceName(e.target.value)} placeholder={t("placeName")} />
      {draftSpots.length > 1 ? (
        <div className="spot-summary">
          <strong>{locale === "he" ? `${draftSpots.length} נקודות צילום` : `${draftSpots.length} shot spots`}</strong>
          <ol>
            {draftSpots.map((spot, index) => (
              <li key={`${spot.lat}-${spot.lng}-${index}`}>
                {spot.headingDeg != null ? headingLabel(spot.headingDeg, locale) : (locale === "he" ? "ללא כיוון" : "No direction")}
              </li>
            ))}
          </ol>
          <button className="tiny" type="button" onClick={props.onAdjustDirection}>{t("adjustDirection")}</button>
          {PAYMENTS_ENABLED && lockedPrice != null && lockedPrice > 0 && (
            <span className="muted">{locale === "he" ? `$1 × ${spotCount} צילומים = $${spotCount}` : `$1 × ${spotCount} shots = $${spotCount}`}</span>
          )}
        </div>
      ) : (
        <div className="heading-field">
          {props.draftHeading != null ? (
            <>
              <HeadingChip headingDeg={props.draftHeading} />
              <button className="tiny" type="button" onClick={props.onAdjustDirection}>{t("adjustDirection")}</button>
              <button className="tiny" type="button" onClick={() => props.onDraftHeading(null)}>{t("clearDirection")}</button>
            </>
          ) : (
            <button className="tiny" type="button" onClick={props.onAdjustDirection}>{t("adjustDirection")}</button>
          )}
        </div>
      )}
      <textarea
        className="area"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder={requestType === "paid_drone" ? t("dronePrompt") : requestType === "special_request" ? t("specialPrompt") : t("placePrompt")}
      />
      {PAYMENTS_ENABLED && (customPrice ? (
        <input
          className="field"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder={t("customPrice")}
          inputMode="decimal"
          aria-label={t("customPrice")}
        />
      ) : (
        <input
          className="field"
          value={
            lockedPrice === 0
              ? "$0.00"
              : spotCount > 1
                ? (locale === "he" ? `$1 × ${spotCount} צילומים = $${spotCount}` : `$1 × ${spotCount} shots = $${spotCount}`)
                : "$1.00"
          }
          readOnly
          aria-label={t("lockedPrice")}
        />
      ))}
      <div className="row">
        {EXPIRY_OPTIONS.map((item) => (
          <button key={item.id} className={`chip ${expiryId === item.id ? "active" : ""}`} onClick={() => setExpiryId(item.id)}>{expiryLabel(locale, item.id)}</button>
        ))}
      </div>
      <button className="primary" disabled={busy} onClick={submit}>{busy ? t("posting") : lockedPrice === 0 ? t("postFreeRequest") : t("postRequest")}</button>
      <a className="privacy-link" href="/privacy">{locale === "he" ? "מדיניות פרטיות" : "Privacy policy"}</a>
    </div>
  );
}

function mediaFilename(blob: Blob, isVideo: boolean) {
  if (!isVideo) return "peekspot.jpg";
  if (blob instanceof File && blob.name) return blob.name;
  if (blob.type.includes("mp4")) return "peekspot.mp4";
  if (blob.type.includes("quicktime")) return "peekspot.mov";
  return "peekspot.webm";
}

function SpotSummary({ spots }: { spots: ShotSpot[] }) {
  const { locale } = useI18n();
  if (spots.length <= 1) {
    return spots[0]?.headingDeg != null ? <HeadingChip headingDeg={spots[0].headingDeg} /> : null;
  }
  return (
    <div className="spot-summary">
      <strong>{locale === "he" ? `${spots.length} נקודות צילום` : `${spots.length} shot spots`}</strong>
      <ol>
        {spots.map((spot, index) => (
          <li key={`${spot.lat}-${spot.lng}-${index}`}>
            {spot.headingDeg != null ? headingLabel(spot.headingDeg, locale) : (locale === "he" ? "ללא כיוון" : "No direction")}
          </li>
        ))}
      </ol>
    </div>
  );
}

function HeadingChip({ headingDeg }: { headingDeg: number }) {
  const { locale } = useI18n();
  return (
    <div className="heading-chip" dir="ltr">
      <span className="heading-compass" style={{ ["--heading" as string]: `${headingDeg}deg` }} aria-hidden="true">
        <span className="heading-compass-arrow" />
      </span>
      <span dir={locale === "he" ? "rtl" : "ltr"}>{headingLabel(headingDeg, locale)}</span>
    </div>
  );
}

function MediaView({ request, compact = false }: { request: PhotoRequest; compact?: boolean }) {
  const { t } = useI18n();
  if (!request.photoUrl) return null;
  if (request.mediaKind === "video") {
    return (
      <video
        className={compact ? "media-compact" : "photo-hero"}
        src={request.photoUrl}
        poster={request.posterUrl ?? undefined}
        controls
        playsInline
        preload="metadata"
        onClick={(event) => event.stopPropagation()}
      />
    );
  }
  return <img className={compact ? "media-compact" : "photo-hero"} src={request.photoUrl} alt={`${t("photoFrom")} ${request.placeName}`} />;
}

function RequestDetail(props: Parameters<typeof Panel>[0] & { request: PhotoRequest }) {
  const { locale, t } = useI18n();
  const { request, me } = props;
  const mine = me?.id === request.requesterId;
  return (
    <div className="stack">
      <div className="spread">
        <h2 className="panel-title">{request.placeName}</h2>
        <button className="tiny" onClick={props.onClose}>{t("close")}</button>
      </div>
      <div className="spread">
        <span className="type-badge">{localizedBadge(locale, request.requestType, request.bountyCents)}</span>
        <span className="muted">{request.status === "open" ? timeLeftLabel(locale, request.expiresAt) : statusLabel(locale, request.status)}</span>
      </div>
      <p>{request.prompt}</p>
      <SpotSummary spots={requestSpots(request)} />
      <p className="muted">{t("askedBy")} {request.requesterName}</p>
      {request.status === "fulfilled" && request.photoUrl && (
        <>
          <MediaView request={request} />
          <div className="muted">
            {request.locationMode === "gps" ? t("gpsVerified") : t("demoLocation")} · {request.photographerName}
          </div>
          {request.capturedAt && <div className="muted">{formatStamp(request.capturedAt)}</div>}
          {PAYMENTS_ENABLED && request.extraTipCents > 0 && <div>{t("extraTips")}: {money(request.extraTipCents)}</div>}
          {PAYMENTS_ENABLED && mine && <TipButtons requestId={request.id} onDone={props.onRefresh} onToast={props.onToast} onMe={props.onMe} />}
        </>
      )}
      {request.status === "open" && request.placeId && request.placeKind && (
        <button
          className="primary"
          onClick={() => props.onOpenPlace({
            id: request.placeId!,
            kind: request.placeKind!,
            name: request.placeName,
            lat: request.lat,
            lng: request.lng,
          })}
        >
          {locale === "he" ? "כתוב חוות דעת" : "Write a review"}
        </button>
      )}
      {request.status === "open" && !request.placeId && !mine && <FulfillForm request={request} onDone={props.onRefresh} onToast={props.onToast} onMe={props.onMe} />}
      {request.status === "open" && !request.placeId && mine && (
        <p className="muted">
          {request.mediaKind === "video" ? t("waitingVideo") : t("waitingPhoto")}
        </p>
      )}
      {request.status === "open" && request.placeId && mine && (
        <p className="muted">{locale === "he" ? "ממתינים לחוות דעת מהמקום." : "Waiting for a review from this place."}</p>
      )}
    </div>
  );
}

function FulfillForm({
  request,
  onDone,
  onToast,
  onMe,
}: {
  request: PhotoRequest;
  onDone: () => Promise<void>;
  onToast: (message: string) => void;
  onMe: (user: UserPublic) => void;
}) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const isVideo = request.mediaKind === "video";

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: isVideo,
      });
      streamRef.current = stream;
      setCameraOn(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      onToast(t("cameraUnavailable"));
    }
  }

  function startRecording() {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") {
      onToast(t("recordingUnavailable"));
      return;
    }
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const next = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
      setBlob(next);
      setPreview(URL.createObjectURL(next));
      setRecording(false);
    };
    recorder.start();
    setRecording(true);
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  async function snap() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const next = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!next) return;
    setBlob(next);
    setPreview(URL.createObjectURL(next));
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (isVideo) {
      if (file.size > 12_000_000) {
        onToast(t("videoTooBig"));
        return;
      }
      setBlob(file);
      setPreview(URL.createObjectURL(file));
      return;
    }
    const compressed = await compressImage(file);
    setBlob(compressed);
    setPreview(URL.createObjectURL(compressed));
  }

  async function submit(mode: "gps" | "demo") {
    if (!blob) {
      onToast(isVideo ? t("needVideo") : t("needPhoto"));
      return;
    }
    setBusy(true);
    try {
      let lat = request.lat;
      let lng = request.lng;
      let locationMode: "gps" | "demo" = "demo";
      if (mode === "gps" && navigator.geolocation) {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 });
        }).catch(() => null);
        if (position) {
          lat = position.coords.latitude;
          lng = position.coords.longitude;
          locationMode = "gps";
        } else {
          onToast(t("gpsUnavailable"));
        }
      }
      const form = new FormData();
      form.set("media", blob, mediaFilename(blob, isVideo));
      form.set("lat", String(lat));
      form.set("lng", String(lng));
      form.set("locationMode", locationMode);
      form.set("capturedAt", new Date().toISOString());
      const data = await api<{ me: UserPublic }>(`/api/requests/${request.id}/fulfill`, { method: "POST", body: form });
      onMe(data.me);
      await onDone();
      onToast(
        PAYMENTS_ENABLED && request.bountyCents > 0
          ? `${isVideo ? t("videoSubmitted") : t("photoSubmitted")} ${money(request.bountyCents)} ${t("addedToWallet")}`
          : isVideo ? t("videoSubmitted") : t("photoSubmitted"),
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : t("couldNotSubmit"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h3 style={{ margin: 0 }}>{isVideo ? t("recordVideo") : t("takePhoto")}</h3>
      {cameraOn && <video ref={videoRef} className="camera-preview" playsInline muted />}
      {preview && !isVideo && <img className="photo-hero" src={preview} alt={t("previewAlt")} />}
      {preview && isVideo && <video className="photo-hero" src={preview} controls playsInline />}
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className="ghost" onClick={startCamera}>{t("openCamera")}</button>
        {cameraOn && !isVideo && <button className="ghost" onClick={snap}>{t("captureFrame")}</button>}
        {cameraOn && isVideo && !recording && <button className="ghost" onClick={startRecording}>{t("startRecording")}</button>}
        {recording && <button className="ghost" onClick={stopRecording}>{t("stopRecording")}</button>}
        <label className="ghost" style={{ display: "inline-block" }}>
          {t("cameraCapture")}
          <input
            hidden
            type="file"
            accept={isVideo ? "video/*" : "image/*"}
            capture="environment"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        <label className="ghost" style={{ display: "inline-block" }}>
          {isVideo ? t("uploadVideo") : t("uploadPhoto")}
          <input hidden type="file" accept={isVideo ? "video/*" : "image/*"} onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      </div>
      <button className="primary" disabled={busy} onClick={() => submit("gps")}>{t("submitGps")}</button>
      <button className="ghost" disabled={busy} onClick={() => submit("demo")}>{t("submitDemo")}</button>
      <p className="muted">{t("demoLocationHelp")}</p>
    </div>
  );
}

function TipButtons({
  requestId,
  onDone,
  onToast,
  onMe,
}: {
  requestId: string;
  onDone: () => Promise<void>;
  onToast: (message: string) => void;
  onMe: (user: UserPublic) => void;
}) {
  const { t } = useI18n();
  async function tip(amountCents: number) {
    try {
      const data = await api<{ me: UserPublic }>(`/api/requests/${requestId}/tip`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ amountCents }),
      });
      onMe(data.me);
      await onDone();
      onToast(`${t("sentTip")} ${money(amountCents)} ${t("tipSent")}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t("couldNotTip"));
    }
  }
  return (
    <div className="row">
      <span className="muted">{t("extraTip")}</span>
      {[100, 200, 500].map((amount) => (
        <button key={amount} className="tiny" dir="ltr" onClick={() => tip(amount)}>+{money(amount)}</button>
      ))}
    </div>
  );
}

function WalletView(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  const [name, setName] = useState(props.me?.displayName ?? "");
  useEffect(() => setName(props.me?.displayName ?? ""), [props.me?.displayName]);

  async function saveName() {
    try {
      const data = await api<{ me: UserPublic }>("/api/session", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: name }),
      });
      props.onMe(data.me);
      props.onToast(t("nameUpdated"));
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t("couldNotName"));
    }
  }

  async function topup() {
    try {
      const data = await api<{ me: UserPublic }>("/api/session/topup", { method: "POST" });
      props.onMe(data.me);
      await props.onRefresh();
      props.onToast(t("creditsAdded"));
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t("couldNotTopUp"));
    }
  }

  return (
    <div className="stack">
      <h2 className="panel-title">{t("walletTitle")}</h2>
      <div className="card">
        <div className="demo-pill">{t("notRealMoney")}</div>
        <div className="muted">{t("demoBalance")}</div>
        <div style={{ fontSize: 36, fontFamily: "var(--font-fraunces), serif", margin: "8px 0" }} dir="ltr">
          {props.me ? money(props.me.walletCents, true) : "…"}
        </div>
        <button className="primary" onClick={topup}>{t("topUp")}</button>
      </div>
      <InstallAppButton />
      <div className="card">
        <div className="muted">{t("displayName")}</div>
        <div className="row" style={{ marginTop: 8 }}>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="ghost" onClick={saveName}>{t("save")}</button>
        </div>
      </div>
      <div className="stack">
        {props.ledger.length === 0 && <p className="muted">{t("noLedger")}</p>}
        {props.ledger.map((entry) => (
          <div key={entry.id} className="spread card">
            <span>{ledgerLabel(locale, entry.kind)}</span>
            <strong dir="ltr">{entry.amountCents > 0 ? "+" : ""}{money(entry.amountCents, true)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
