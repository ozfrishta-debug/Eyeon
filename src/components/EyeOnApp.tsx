"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Business, LedgerEntry, PhotoRequest, RequestType, Review, UserPublic } from "@/lib/types";
import { BOUNTY_PRESETS, CATEGORIES, EXPIRY_OPTIONS, REQUEST_TYPES } from "@/lib/types";
import { api, compressImage, formatStamp, money } from "@/lib/format";
import { categoryLabel, expiryLabel, ledgerLabel, localizedBadge, requestTypeCopy, statusLabel, timeAgoLabel, timeLeftLabel } from "@/lib/i18n";
import { useI18n } from "@/lib/locale";
import { haversineKm, validLatLng } from "@/lib/validate";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false });

type MapViewport = {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
};

function isCatalogHotel(business: Business) {
  return business.category === "Hotels" && /^biz_(plaza|hotel_|osm_)/.test(business.id);
}

function isCatalogRestaurant(business: Business) {
  return business.category === "Restaurants" && /^biz_(ichiran|katz|carmel|miznon|claro|machneyuda|douzan|pescado|peter_luger|septime|dishoom|disfrutar|rest_)/.test(business.id);
}

function isUnratedPlace(business: Business) {
  return (business.category === "Hotels" || business.category === "Restaurants") && business.reviewCount === 0;
}

type Tab = "map" | "requests" | "businesses" | "wallet";
type MapFilter = "none" | "all" | "requests" | "businesses";
type MapChoice =
  | { kind: "none" }
  | { kind: "all" }
  | { kind: "requests" }
  | { kind: "businesses" }
  | { kind: "category"; category: string };
type Sheet =
  | { kind: "none" }
  | { kind: "list" }
  | { kind: "request"; id: string }
  | { kind: "business"; id: string }
  | { kind: "create-request" }
  | { kind: "create-business" }
  | { kind: "wallet" };

type Bootstrap = {
  me: UserPublic;
  requests: PhotoRequest[];
  businesses: Business[];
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

type BusinessDetail = {
  business: Business;
  reviews: Review[];
  photos: PhotoRequest[];
  openRequests: PhotoRequest[];
};

export default function EyeOnApp() {
  const { locale, setLocale, t } = useI18n();
  const [me, setMe] = useState<UserPublic | null>(null);
  const [requests, setRequests] = useState<PhotoRequest[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [tab, setTab] = useState<Tab>("map");
  const [mapChoice, setMapChoice] = useState<MapChoice>({ kind: "none" });
  const [sheet, setSheet] = useState<Sheet>({ kind: "list" });
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ label: string; lat: number; lng: number; zoom: number; kind: "city" | "address" }>>([]);
  const [searching, setSearching] = useState(false);
  const [searchMiss, setSearchMiss] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchPin, setSearchPin] = useState<{ lat: number; lng: number; label: string; zoom: number } | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);
  const [placeName, setPlaceName] = useState("");
  const [cityGuess, setCityGuess] = useState("");
  const [pinMode, setPinMode] = useState<"request" | "business">("request");
  const [pinDropActive, setPinDropActive] = useState(false);
  const [requestPicker, setRequestPicker] = useState(false);
  const [pickerPin, setPickerPin] = useState<{ lat: number; lng: number } | null>(null);
  const [pickerLabel, setPickerLabel] = useState("");
  const [pickerCity, setPickerCity] = useState("");
  const [pickerLooking, setPickerLooking] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [sheetCollapsed, setSheetCollapsed] = useState(true);
  const [requestFilter, setRequestFilter] = useState<"open" | "fulfilled">("open");
  const [requestSort, setRequestSort] = useState<"newest" | "bounty">("newest");
  const [typeFilter, setTypeFilter] = useState<"all" | RequestType>("all");
  const [createIntent, setCreateIntent] = useState<RequestType | null>(null);
  const [bizQuery, setBizQuery] = useState("");
  const [bizCategory, setBizCategory] = useState("All");
  const [detail, setDetail] = useState<BusinessDetail | null>(null);
  const [hotelCatalog, setHotelCatalog] = useState<Business[]>([]);
  const [hotelHint, setHotelHint] = useState(false);
  const [restaurantCatalog, setRestaurantCatalog] = useState<Business[]>([]);
  const [restaurantDirectory, setRestaurantDirectory] = useState<Business[]>([]);
  const [restaurantHint, setRestaurantHint] = useState(false);
  const [viewport, setViewport] = useState<MapViewport | null>(null);
  const eventId = useRef(0);
  const toastTimer = useRef(0);
  const placeLookup = useRef(0);
  const searchLookup = useRef(0);
  const skipSearch = useRef<string | null>(null);
  const hotelLookup = useRef(0);
  const restaurantLookup = useRef(0);
  const catalogRef = useRef<Business[]>([]);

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
    if (!requestPicker) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelRequestPicker();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestPicker]);

  const applyBootstrap = useCallback((data: Bootstrap) => {
    setMe(data.me);
    setRequests(data.requests);
    setBusinesses(data.businesses);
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

  const catalogBusinesses = useMemo(() => {
    const localizedRestaurants = new Map([...restaurantDirectory, ...restaurantCatalog].map((item) => [item.id, item]));
    const localizedHotels = new Map(hotelCatalog.map((item) => [item.id, item]));
    const localizedSaved = businesses.map((item) => {
      const localized = item.category === "Restaurants" ? localizedRestaurants.get(item.id) : item.category === "Hotels" ? localizedHotels.get(item.id) : null;
      if (!localized) return item;
      return { ...item, name: localized.name, city: localized.city, address: localized.address, description: localized.description };
    });
    const seen = new Set(localizedSaved.map((item) => item.id));
    const extras = [...hotelCatalog, ...restaurantDirectory, ...restaurantCatalog].filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    return [...localizedSaved, ...extras];
  }, [businesses, hotelCatalog, restaurantCatalog, restaurantDirectory]);
  catalogRef.current = catalogBusinesses;

  const selectedRequest = sheet.kind === "request" ? requests.find((item) => item.id === sheet.id) ?? null : null;
  const selectedBusiness = sheet.kind === "business" ? catalogBusinesses.find((item) => item.id === sheet.id) ?? null : null;
  const localHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const businessHits = catalogBusinesses
      .filter((item) => `${item.name} ${item.city} ${item.address}`.toLowerCase().includes(q))
      .slice(0, 3)
      .map((item) => ({ kind: "business" as const, id: item.id, label: `${item.name}, ${item.city}` }));
    const requestHits = requests
      .filter((item) => item.status !== "expired" && `${item.placeName} ${item.prompt}`.toLowerCase().includes(q))
      .slice(0, 2)
      .map((item) => ({ kind: "request" as const, id: item.id, label: item.placeName }));
    return [...businessHits, ...requestHits];
  }, [catalogBusinesses, query, requests]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      skipSearch.current = null;
      setResults([]);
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

  useEffect(() => {
    if (sheet.kind !== "business") {
      setDetail(null);
      return;
    }
    const local = catalogRef.current.find((item) => item.id === sheet.id) ?? null;
    if (local) {
      setDetail({ business: local, reviews: [], photos: [], openRequests: [] });
    }
    api<BusinessDetail>(`/api/businesses/${sheet.id}`)
      .then((data) => {
        const localized = catalogRef.current.find((item) => item.id === data.business.id) ?? local;
        const business = localized
          ? { ...data.business, name: localized.name, city: localized.city, address: localized.address, description: localized.description }
          : data.business;
        setDetail({ ...data, business });
        setHotelCatalog((current) => current.map((hotel) => (hotel.id === business.id ? { ...hotel, ...business, name: hotel.name, city: hotel.city, address: hotel.address, description: hotel.description } : hotel)));
        setRestaurantCatalog((current) => current.map((restaurant) => (restaurant.id === business.id ? { ...restaurant, ...business, name: restaurant.name, city: restaurant.city, address: restaurant.address, description: restaurant.description } : restaurant)));
        setRestaurantDirectory((current) => current.map((restaurant) => (restaurant.id === business.id ? { ...restaurant, ...business, name: restaurant.name, city: restaurant.city, address: restaurant.address, description: restaurant.description } : restaurant)));
      })
      .catch((err: Error) => {
        if (!local) showToast(err.message);
      });
  }, [sheet]);

  const visibleRequests = useMemo(() => {
    const list = requests.filter((item) => item.status === requestFilter && (typeFilter === "all" || item.requestType === typeFilter));
    return list.sort((a, b) => {
      if (requestSort === "bounty") return b.bountyCents - a.bountyCents;
      const aTime = requestFilter === "fulfilled" ? a.fulfilledAt ?? a.createdAt : a.createdAt;
      const bTime = requestFilter === "fulfilled" ? b.fulfilledAt ?? b.createdAt : b.createdAt;
      return +new Date(bTime) - +new Date(aTime);
    });
  }, [requests, requestFilter, requestSort, typeFilter]);

  const visibleBusinesses = useMemo(() => {
    const q = bizQuery.trim().toLowerCase();
    const source = bizCategory === "Hotels" || bizCategory === "Restaurants" || bizCategory === "All" ? catalogBusinesses : businesses;
    return source.filter((item) => {
      const matchesCategory = bizCategory === "All" || item.category === bizCategory;
      const hay = `${item.name} ${item.city} ${item.category} ${item.address}`.toLowerCase();
      return matchesCategory && (!q || hay.includes(q));
    });
  }, [businesses, catalogBusinesses, bizQuery, bizCategory]);

  const mapFilter: MapFilter =
    mapChoice.kind === "none" ? "none" : mapChoice.kind === "requests" ? "requests" : mapChoice.kind === "all" ? "all" : "businesses";
  const mapCategory = mapChoice.kind === "category" ? mapChoice.category : "All";

  const mapBusinesses = useMemo(() => {
    const scoped =
      mapCategory === "Hotels"
        ? hotelCatalog
        : mapCategory === "Restaurants"
          ? restaurantCatalog.length
            ? restaurantCatalog
            : restaurantDirectory
          : mapCategory === "All"
            ? businesses
            : businesses.filter((item) => item.category === mapCategory);
    if (sheet.kind === "business" && !scoped.some((item) => item.id === sheet.id)) {
      const selected = catalogBusinesses.find((item) => item.id === sheet.id);
      if (selected) return [...scoped, selected];
    }
    return scoped;
  }, [businesses, catalogBusinesses, hotelCatalog, restaurantCatalog, restaurantDirectory, mapCategory, sheet]);

  useEffect(() => {
    if (mapChoice.kind !== "category" || mapChoice.category !== "Hotels") {
      setHotelHint(false);
      return;
    }
    if (!viewport) return;
    setHotelHint(viewport.zoom < 11);
    const lookup = ++hotelLookup.current;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        south: String(viewport.south),
        west: String(viewport.west),
        north: String(viewport.north),
        east: String(viewport.east),
        zoom: String(viewport.zoom),
        lang: locale,
      });
      if (viewport.zoom >= 11) {
        api<{ hotels: Business[] }>(`/api/hotels?south=${viewport.south}&west=${viewport.west}&north=${viewport.north}&east=${viewport.east}&zoom=3&lang=${locale}`)
          .then((data) => {
            if (lookup !== hotelLookup.current) return;
            setHotelCatalog((current) => (current.length ? current : data.hotels));
          })
          .catch(() => undefined);
      }
      const applyHotels = (data: { hotels: Business[]; zoomHint: boolean }) => {
        if (lookup !== hotelLookup.current) return;
        setHotelCatalog(data.hotels.map((hotel) => ({ ...hotel, avgRating: hotel.reviewCount ? hotel.avgRating : 0, reviewCount: hotel.reviewCount || 0 })));
        setHotelHint(viewport.zoom < 11);
      };
      api<{ hotels: Business[]; zoomHint: boolean }>(`/api/hotels?${params}`)
        .then(async (data) => {
          if (lookup !== hotelLookup.current) return;
          const osmCount = data.hotels.filter((hotel) => hotel.id.startsWith("biz_osm_")).length;
          if (viewport.zoom >= 11 && osmCount < 12) {
            await new Promise((resolve) => window.setTimeout(resolve, 700));
            if (lookup !== hotelLookup.current) return;
            const retry = await api<{ hotels: Business[]; zoomHint: boolean }>(`/api/hotels?${params}`).catch(() => data);
            applyHotels(retry.hotels.filter((hotel) => hotel.id.startsWith("biz_osm_")).length >= osmCount ? retry : data);
            return;
          }
          applyHotels(data);
        })
        .catch(() => {
          if (lookup !== hotelLookup.current) return;
          setHotelHint(viewport.zoom < 11);
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [mapChoice, viewport, locale]);

  useEffect(() => {
    let cancelled = false;
    api<{ restaurants: Business[] }>(`/api/restaurants?south=-60&west=-180&north=75&east=180&zoom=2&lang=${locale}`)
      .then((data) => {
        if (cancelled) return;
        setRestaurantDirectory(data.restaurants.map((restaurant) => ({ ...restaurant, avgRating: restaurant.reviewCount ? restaurant.avgRating : 0, reviewCount: restaurant.reviewCount || 0 })));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    if (mapChoice.kind !== "category" || mapChoice.category !== "Restaurants") {
      setRestaurantHint(false);
      return;
    }
    if (!viewport) return;
    setRestaurantHint(viewport.zoom < 11);
    const lookup = ++restaurantLookup.current;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        south: String(viewport.south),
        west: String(viewport.west),
        north: String(viewport.north),
        east: String(viewport.east),
        zoom: String(viewport.zoom),
        lang: locale,
      });
      if (viewport.zoom >= 11) {
        api<{ restaurants: Business[] }>(`/api/restaurants?south=${viewport.south}&west=${viewport.west}&north=${viewport.north}&east=${viewport.east}&zoom=3&lang=${locale}`)
          .then((data) => {
            if (lookup !== restaurantLookup.current) return;
            setRestaurantCatalog((current) => (current.length ? current : data.restaurants));
          })
          .catch(() => undefined);
      }
      const applyRestaurants = (data: { restaurants: Business[]; zoomHint: boolean }) => {
        if (lookup !== restaurantLookup.current) return;
        setRestaurantCatalog(data.restaurants.map((restaurant) => ({ ...restaurant, avgRating: restaurant.reviewCount ? restaurant.avgRating : 0, reviewCount: restaurant.reviewCount || 0 })));
        setRestaurantHint(viewport.zoom < 11);
      };
      api<{ restaurants: Business[]; zoomHint: boolean }>(`/api/restaurants?${params}`)
        .then(async (data) => {
          if (lookup !== restaurantLookup.current) return;
          const osmCount = data.restaurants.filter((restaurant) => restaurant.id.startsWith("biz_rest_osm_")).length;
          if (viewport.zoom >= 11 && osmCount < 12) {
            let best = data;
            let bestOsm = osmCount;
            for (const waitMs of [700, 1400]) {
              await new Promise((resolve) => window.setTimeout(resolve, waitMs));
              if (lookup !== restaurantLookup.current) return;
              const retry = await api<{ restaurants: Business[]; zoomHint: boolean }>(`/api/restaurants?${params}`).catch(() => best);
              const retryOsm = retry.restaurants.filter((restaurant) => restaurant.id.startsWith("biz_rest_osm_")).length;
              if (retryOsm >= bestOsm) {
                best = retry;
                bestOsm = retryOsm;
              }
              if (bestOsm >= 12) break;
            }
            applyRestaurants(best);
            return;
          }
          applyRestaurants(data);
        })
        .catch(() => {
          if (lookup !== restaurantLookup.current) return;
          setRestaurantHint(viewport.zoom < 11);
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [mapChoice, viewport, locale]);

  function chooseMap(next: MapChoice) {
    setMapChoice((current) => {
      if (next.kind === "none") return next;
      if (current.kind === next.kind && (next.kind !== "category" || (current.kind === "category" && current.category === next.category))) {
        return { kind: "none" };
      }
      return next;
    });
  }

  function chooseCategory(category: string) {
    chooseMap({ kind: "category", category });
  }

  async function searchPlaces(value: string) {
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchMiss(false);
      setSearchOpen(false);
      return [];
    }
    const lookup = ++searchLookup.current;
    setSearching(true);
    setSearchMiss(false);
    try {
      const data = await api<{ results: Array<{ label: string; lat: number; lng: number; zoom: number; kind: "city" | "address" }> }>(
        `/api/geocode?q=${encodeURIComponent(q)}&lang=${locale}`,
      );
      if (lookup !== searchLookup.current) return [];
      setResults(data.results);
      setSearchMiss(data.results.length === 0);
      return data.results;
    } catch {
      if (lookup !== searchLookup.current) return [];
      setResults([]);
      setSearchMiss(true);
      return [];
    } finally {
      if (lookup === searchLookup.current) setSearching(false);
    }
  }

  function chooseAddress(hit: { label: string; lat: number; lng: number; zoom: number }) {
    const short = (hit.label.split(",")[0] ?? hit.label).trim();
    setResults([]);
    setSearchMiss(false);
    setSearchOpen(false);
    skipSearch.current = short;
    setQuery(short);
    setSearchPin({ lat: hit.lat, lng: hit.lng, label: hit.label, zoom: hit.zoom });
    setFlyTo({ lat: hit.lat, lng: hit.lng, zoom: hit.zoom });
    setTab("map");
    setSheetCollapsed(true);
  }

  async function submitSearch() {
    const hits = await searchPlaces(query);
    if (hits[0]) {
      chooseAddress(hits[0]);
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
    if (local.kind === "business") openBusiness(local.id);
    else openRequest(local.id);
  }

  function requestAtSearchPin() {
    if (!searchPin) return;
    placeLookup.current += 1;
    setDraftPin({ lat: searchPin.lat, lng: searchPin.lng });
    setPlaceName(searchPin.label.split(",").slice(0, 3).join(","));
    setCityGuess(searchPin.label.split(",").slice(-2, -1)[0]?.trim() || "");
    setPinMode("request");
    setCreateIntent(null);
    setSheet({ kind: "create-request" });
    setSheetCollapsed(false);
    setFlyTo({ lat: searchPin.lat, lng: searchPin.lng, zoom: searchPin.zoom });
  }

  function startPinDrop(mode: "request" | "business") {
    if (mode === "request") {
      startRequestPicker();
      return;
    }
    setPinMode(mode);
    setPinDropActive(true);
    setFabOpen(false);
    setSheetCollapsed(true);
    setTab("map");
  }

  function cancelPinDrop() {
    setPinDropActive(false);
    setFabOpen(false);
    setDraftPin(null);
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
      setPickerCity(knownName.split(",").slice(-1)[0]?.trim() || "");
      setPickerLooking(false);
      return;
    }
    setPickerLooking(true);
    setPickerLabel(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    void api<{ label: string; city: string }>(`/api/geocode?lat=${lat}&lng=${lng}&lang=${locale}`)
      .then((data) => {
        if (lookup !== placeLookup.current) return;
        setPickerLabel(data.label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
        setPickerCity(data.city || "");
      })
      .catch(() => {
        if (lookup !== placeLookup.current) return;
        setPickerLabel(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
        setPickerCity("");
      })
      .finally(() => {
        if (lookup === placeLookup.current) setPickerLooking(false);
      });
  }

  function moveRequestPicker(lat: number, lng: number, placeName?: string) {
    setPickerPin({ lat, lng });
    lookupPickerPlace(lat, lng, placeName);
  }

  function startRequestPicker(at?: { lat: number; lng: number; label?: string }) {
    const start: { lat: number; lng: number; label?: string } = at
      ?? (searchPin ? { lat: searchPin.lat, lng: searchPin.lng, label: searchPin.label } : null)
      ?? (selectedBusiness ? { lat: selectedBusiness.lat, lng: selectedBusiness.lng, label: `${selectedBusiness.name}, ${selectedBusiness.city}` } : null)
      ?? mapCenter();
    setRequestPicker(true);
    setPinDropActive(false);
    setPinMode("request");
    setFabOpen(false);
    setSheetCollapsed(true);
    setTab("map");
    setSheet({ kind: "none" });
    setPickerPin({ lat: start.lat, lng: start.lng });
    lookupPickerPlace(start.lat, start.lng, start.label);
  }

  function cancelRequestPicker() {
    placeLookup.current += 1;
    setRequestPicker(false);
    setPickerPin(null);
    setPickerLabel("");
    setPickerCity("");
    setPickerLooking(false);
    setFabOpen(false);
  }

  async function confirmRequestPicker() {
    if (!pickerPin) return;
    const point = pickerPin;
    let label = pickerLabel;
    let city = pickerCity;
    if (pickerLooking || !label) {
      try {
        const data = await api<{ label: string; city: string }>(`/api/geocode?lat=${point.lat}&lng=${point.lng}&lang=${locale}`);
        label = data.label || label;
        city = data.city || city;
      } catch {
        label = label || `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;
      }
    }
    placeLookup.current += 1;
    setDraftPin({ lat: point.lat, lng: point.lng });
    setPlaceName(label || `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`);
    setCityGuess(city);
    setCreateIntent(null);
    setRequestPicker(false);
    setPickerPin(null);
    setPickerLooking(false);
    setSheet({ kind: "create-request" });
    setSheetCollapsed(false);
    setFlyTo({ lat: point.lat, lng: point.lng, zoom: 16 });
  }

  function handleMapClick(lat: number, lng: number) {
    if (requestPicker) {
      moveRequestPicker(lat, lng);
      return;
    }
    if (window.innerWidth < 960 && !pinDropActive) return;
    if (pinMode === "request") {
      startRequestPicker({ lat, lng });
      return;
    }
    void dropPin(lat, lng);
  }

  async function dropPin(lat: number, lng: number) {
    const lookup = ++placeLookup.current;
    setPinDropActive(false);
    setFabOpen(false);
    setDraftPin({ lat, lng });
    setFlyTo({ lat, lng, zoom: 14 });
    setSheetCollapsed(false);
    setCreateIntent(null);
    setSheet(pinMode === "business" ? { kind: "create-business" } : { kind: "create-request" });
    try {
      const data = await api<{ label: string; city: string }>(`/api/geocode?lat=${lat}&lng=${lng}&lang=${locale}`);
      if (lookup !== placeLookup.current) return;
      setPlaceName(data.label.split(",").slice(0, 3).join(","));
      setCityGuess(data.city);
    } catch {
      if (lookup !== placeLookup.current) return;
      setPlaceName(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    }
  }

  function openRequest(id: string) {
    const item = requests.find((entry) => entry.id === id);
    setSheetCollapsed(false);
    setSheet({ kind: "request", id });
    setTab("map");
    if (item) setFlyTo({ lat: item.lat, lng: item.lng, zoom: 13 });
  }

  function openBusiness(id: string) {
    const item = catalogBusinesses.find((entry) => entry.id === id);
    setSheetCollapsed(false);
    setSheet({ kind: "business", id });
    setTab("map");
    if (item) setFlyTo({ lat: item.lat, lng: item.lng, zoom: 14 });
  }

  async function persistHotelIfNeeded(business: Business) {
    if (!isCatalogHotel(business) || businesses.some((item) => item.id === business.id)) return;
    await api("/api/hotels", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hotel: business }),
    });
    await refresh();
  }

  async function persistRestaurantIfNeeded(business: Business) {
    if (!isCatalogRestaurant(business) || businesses.some((item) => item.id === business.id)) return;
    await api("/api/restaurants", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ restaurant: business }),
    });
    await refresh();
  }

  const sheetOpen = (tab !== "map" || sheet.kind !== "none") && !sheetCollapsed;

  const panel = (
    <Panel
      me={me}
      tab={tab}
      sheet={sheet}
      requests={visibleRequests}
      allRequests={requests}
      businesses={visibleBusinesses}
      allBusinesses={catalogBusinesses}
      ledger={ledger}
      selectedRequest={selectedRequest}
      selectedBusiness={selectedBusiness}
      detail={detail}
      requestFilter={requestFilter}
      requestSort={requestSort}
      typeFilter={typeFilter}
      bizQuery={bizQuery}
      bizCategory={bizCategory}
      draftPin={draftPin}
      placeName={placeName}
      cityGuess={cityGuess}
      initialRequestType={createIntent}
      onTab={(next) => {
        setTab(next);
        setSheetCollapsed(false);
        if (next === "requests" || next === "businesses") setSheet({ kind: "list" });
        if (next === "wallet") setSheet({ kind: "wallet" });
        if (next === "map") setSheet({ kind: "list" });
      }}
      onRequestFilter={setRequestFilter}
      onRequestSort={setRequestSort}
      onTypeFilter={setTypeFilter}
      onBizQuery={setBizQuery}
      onBizCategory={setBizCategory}
      onOpenRequest={openRequest}
      onOpenBusiness={openBusiness}
      onClose={() => setSheet({ kind: "list" })}
      onPlaceName={(value) => {
        placeLookup.current += 1;
        setPlaceName(value);
      }}
      onRefresh={refresh}
      onToast={showToast}
      onMe={setMe}
      onStartRequestAtBusiness={(business, intent = null) => {
        placeLookup.current += 1;
        setDraftPin({ lat: business.lat, lng: business.lng });
        setPlaceName(`${business.name}, ${business.city}`);
        setCityGuess(business.city);
        setPinMode("request");
        setCreateIntent(intent);
        setSheet({ kind: "create-request" });
        setFlyTo({ lat: business.lat, lng: business.lng, zoom: 15 });
        void persistHotelIfNeeded(business).catch(() => undefined);
        void persistRestaurantIfNeeded(business).catch(() => undefined);
      }}
      linkedBusinessId={
        sheet.kind === "create-request" && draftPin
          ? catalogBusinesses.find(
              (item) => Math.abs(item.lat - draftPin.lat) < 0.0003 && Math.abs(item.lng - draftPin.lng) < 0.0003,
            )?.id ?? null
          : null
      }
    />
  );

  return (
    <div className={`app-shell ${pinDropActive || requestPicker ? "is-pinning" : ""} ${sheetOpen ? "sheet-open" : ""}`}>
      <WorldMap
        requests={requests}
        businesses={mapBusinesses}
        filter={mapFilter}
        selectedRequestId={selectedRequest?.id ?? null}
        selectedBusinessId={selectedBusiness?.id ?? null}
        draftPin={draftPin}
        searchPin={searchPin}
        userLocation={userLocation}
        locating={locating}
        pickerActive={requestPicker}
        pickerPin={pickerPin}
        flyTo={flyTo}
        locale={locale}
        onLocate={locateMe}
        onMapClick={handleMapClick}
        onPickerMove={moveRequestPicker}
        onSelectRequest={openRequest}
        onSelectBusiness={openBusiness}
        onViewport={setViewport}
      />

      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 28.2S7.2 20.4 7.2 13.6a8.8 8.8 0 1 1 17.6 0C24.8 20.4 16 28.2 16 28.2Z" fill="#ff7a45" />
            <ellipse cx="16" cy="13.2" rx="5.6" ry="3.7" fill="#10141c" />
            <circle cx="16" cy="13.2" r="2.15" fill="#f4efe6" />
            <circle cx="16.7" cy="12.55" r="0.65" fill="#ff7a45" />
          </svg>
          <strong>SpotPeek</strong>
          <span className="demo-pill">{t("demoMode")}</span>
        </div>
        <button
          className="lang-switch"
          type="button"
          aria-label={t("language")}
          onClick={() => setLocale(locale === "he" ? "en" : "he")}
        >
          <span className={`lang-full ${locale === "he" ? "active" : ""}`}>עברית</span>
          <span className={`lang-short ${locale === "he" ? "active" : ""}`}>עב</span>
          <span aria-hidden="true">/</span>
          <span className={locale === "en" ? "active" : ""}>EN</span>
        </button>
        <button className="wallet-chip" dir="ltr" onClick={() => {
          setFabOpen(false);
          setPinDropActive(false);
          setTab("wallet");
          setSheet({ kind: "wallet" });
          setSheetCollapsed(false);
        }}>
          {me ? money(me.walletCents, true) : "…"}
        </button>
      </header>

      <div className="search-wrap">
        <div className="search-box-row">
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
          <button className="search-go" type="button" onClick={() => void submitSearch()}>
            {t("searchAction")}
          </button>
        </div>
        {searchOpen && (results.length > 0 || localHits.length > 0 || searching || searchMiss) && query.trim().length >= 2 && (
          <div className="search-results">
            {localHits.map((item) => (
              <button
                key={`${item.kind}-${item.id}`}
                onClick={() => {
                  setResults([]);
                  setSearchMiss(false);
                  setSearchOpen(false);
                  if (item.kind === "business") openBusiness(item.id);
                  else openRequest(item.id);
                }}
              >
                <span className="search-kind">{item.kind === "business" ? t("searchBusinessHit") : t("searchRequestHit")}</span>
                {item.label}
              </button>
            ))}
            {results.map((item) => (
              <button key={`${item.lat}-${item.lng}-${item.label}`} onClick={() => chooseAddress(item)}>
                <span className="search-kind">{t("searchAddress")}</span>
                {item.label}
              </button>
            ))}
            {searching && results.length === 0 && localHits.length === 0 && <div className="search-empty">{t("searchingPlaces")}</div>}
            {!searching && searchMiss && localHits.length === 0 && <div className="search-empty">{t("noSearchResults")}</div>}
          </div>
        )}
      </div>

      <div className="filter-row">
        {(["all", "requests", "businesses"] as const).map((item) => (
          <button
            key={item}
            className={`chip ${mapChoice.kind === item ? "active" : ""}`}
            onClick={() => chooseMap({ kind: item })}
          >
            {item === "all" ? t("all") : item === "requests" ? t("requests") : t("businesses")}
          </button>
        ))}
      </div>

      <div className="category-row">
        {["All", ...CATEGORIES].map((item) => (
          <button
            key={item}
            className={`chip ${mapChoice.kind === "category" && mapChoice.category === item ? "active" : ""}`}
            onClick={() => chooseCategory(item)}
          >
            {categoryLabel(locale, item)}
          </button>
        ))}
      </div>

      <div className="mode-row">
        <button className={`chip ${pinMode === "request" ? "active" : ""}`} onClick={() => startRequestPicker()}>
          {t("tapMapRequest")}
        </button>
        <button className={`chip ${pinMode === "business" ? "active" : ""}`} onClick={() => setPinMode("business")}>
          {t("tapMapBusiness")}
        </button>
      </div>

      <div className="mobile-filter-row">
        <button className={`chip ${mapChoice.kind === "all" ? "active" : ""}`} onClick={() => chooseMap({ kind: "all" })}>
          {t("all")}
        </button>
        <button className={`chip ${mapChoice.kind === "requests" ? "active" : ""}`} onClick={() => chooseMap({ kind: "requests" })}>
          {t("requests")}
        </button>
        <button className={`chip ${mapChoice.kind === "businesses" ? "active" : ""}`} onClick={() => chooseMap({ kind: "businesses" })}>
          {t("businesses")}
        </button>
        {CATEGORIES.map((item) => (
          <button
            key={item}
            className={`chip ${mapChoice.kind === "category" && mapChoice.category === item ? "active" : ""}`}
            onClick={() => chooseCategory(item)}
          >
            {categoryLabel(locale, item)}
          </button>
        ))}
      </div>

      {pinDropActive && (
        <div className="pin-banner" role="status">
          <span>{pinMode === "business" ? t("pinHintBusiness") : t("pinHintRequest")}</span>
          <button type="button" aria-label={t("cancelPin")} onClick={cancelPinDrop}>×</button>
        </div>
      )}

      {requestPicker && pickerPin && (
        <div className="pin-picker" role="dialog" aria-label={t("pinPickerHint")}>
          <div className="pin-picker-copy">
            <strong>{t("pinPickerHint")}</strong>
            <span>{pickerLooking ? t("lookingUpPlace") : pickerLabel}</span>
          </div>
          <button className="ghost" type="button" onClick={cancelRequestPicker}>{t("cancelPin")}</button>
          <button className="primary" type="button" onClick={confirmRequestPicker}>{t("confirmLocation")}</button>
        </div>
      )}

      {searchPin && !pinDropActive && !requestPicker && sheet.kind !== "create-request" && (
        <div className="search-banner" role="status">
          <span>{searchPin.label}</span>
          <button className="primary" type="button" onClick={requestAtSearchPin}>{t("requestHere")}</button>
          <button className="ghost" type="button" onClick={() => setSearchPin(null)}>{t("clearSearchPin")}</button>
        </div>
      )}

      {hotelHint && mapChoice.kind === "category" && mapChoice.category === "Hotels" && !pinDropActive && (
        <div className="hotel-hint" role="status">{t("hotelZoomHint")}</div>
      )}

      {restaurantHint && mapChoice.kind === "category" && mapChoice.category === "Restaurants" && !pinDropActive && (
        <div className="hotel-hint" role="status">{t("restaurantZoomHint")}</div>
      )}

      <aside className="sidebar">
        <div className="spread">
          <div>
            <div className="muted">{t("signedInAs")}</div>
            <strong>{me?.displayName ?? "…"}</strong>
          </div>
          <div className="demo-pill">{t("demoWallet")} {me ? money(me.walletCents, true) : ""}</div>
        </div>
        <div className="desktop-actions">
          <button className="primary" onClick={() => startRequestPicker()}>{t("requestMedia")}</button>
          <button className="ghost" onClick={() => { setPinMode("business"); setSheet({ kind: "list" }); setTab("businesses"); }}>
            {t("businesses")}
          </button>
          <button className="ghost" onClick={() => { setTab("wallet"); setSheet({ kind: "wallet" }); }}>{t("wallet")}</button>
        </div>
        <div className="row" style={{ marginBottom: 10 }}>
          {(["map", "requests", "businesses"] as Tab[]).map((item) => (
            <button key={item} className={`chip ${tab === item ? "active" : ""}`} onClick={() => {
              setTab(item);
              setSheet(item === "wallet" ? { kind: "wallet" } : { kind: "list" });
            }}>
              {item === "map" ? t("live") : item === "requests" ? t("requests") : t("directory")}
            </button>
          ))}
        </div>
        {panel}
      </aside>

      {sheetOpen && (
        <section className="sheet" key={`${tab}-${sheet.kind}-${"id" in sheet ? sheet.id : ""}`}>
          <div className="sheet-toolbar">
            <button className="sheet-handle" aria-label={t("hidePanel")} onClick={() => setSheetCollapsed(true)} />
            <button className="tiny" onClick={() => setSheetCollapsed(true)}>{t("hide")}</button>
          </div>
          {panel}
        </section>
      )}

      {(sheetCollapsed || sheet.kind === "none") && !pinDropActive ? (
        <div className="fab-wrap">
          {fabOpen && (
            <div className="fab-menu">
              <button type="button" onClick={() => startPinDrop("request")}>{t("fabRequest")}</button>
              <button type="button" onClick={() => startPinDrop("business")}>{t("fabAddBusiness")}</button>
            </div>
          )}
          <button className="fab" type="button" aria-label={t("dropPin")} aria-expanded={fabOpen} onClick={() => setFabOpen((open) => !open)}>
            {fabOpen ? "×" : "+"}
          </button>
        </div>
      ) : null}

      <nav className="bottom-nav">
        {([
          ["map", t("map")],
          ["requests", t("requests")],
          ["businesses", t("places")],
          ["wallet", t("walletNav")],
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => {
              setFabOpen(false);
              setPinDropActive(false);
              setRequestPicker(false);
              setPickerPin(null);
              setTab(id);
              if (id === "map") {
                setSheetCollapsed(true);
                setSheet({ kind: "none" });
                return;
              }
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
              {id === "businesses" && (
                <svg viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V20H4Z" /><path d="M10 20v-6h4v6" /></svg>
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
  allRequests: PhotoRequest[];
  businesses: Business[];
  allBusinesses: Business[];
  ledger: LedgerEntry[];
  selectedRequest: PhotoRequest | null;
  selectedBusiness: Business | null;
  detail: BusinessDetail | null;
  requestFilter: "open" | "fulfilled";
  requestSort: "newest" | "bounty";
  typeFilter: "all" | RequestType;
  bizQuery: string;
  bizCategory: string;
  draftPin: { lat: number; lng: number } | null;
  placeName: string;
  cityGuess: string;
  initialRequestType: RequestType | null;
  linkedBusinessId: string | null;
  onTab: (tab: Tab) => void;
  onRequestFilter: (value: "open" | "fulfilled") => void;
  onRequestSort: (value: "newest" | "bounty") => void;
  onTypeFilter: (value: "all" | RequestType) => void;
  onBizQuery: (value: string) => void;
  onBizCategory: (value: string) => void;
  onOpenRequest: (id: string) => void;
  onOpenBusiness: (id: string) => void;
  onClose: () => void;
  onPlaceName: (value: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onMe: (user: UserPublic) => void;
  onStartRequestAtBusiness: (business: Business, intent?: RequestType | null) => void;
}) {
  const { sheet, tab } = props;

  if (sheet.kind === "create-request") {
    return <CreateRequestForm {...props} />;
  }
  if (sheet.kind === "create-business") {
    return <CreateBusinessForm {...props} />;
  }
  if (sheet.kind === "request" && props.selectedRequest) {
    return <RequestDetail {...props} request={props.selectedRequest} />;
  }
  if (sheet.kind === "business" && (props.detail || props.selectedBusiness)) {
    return <BusinessDetailView {...props} />;
  }
  if (sheet.kind === "wallet" || tab === "wallet") {
    return <WalletView {...props} />;
  }
  if (tab === "businesses") {
    return <BusinessList {...props} />;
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
        <button className={`chip ${props.requestSort === "bounty" ? "active" : ""}`} onClick={() => props.onRequestSort("bounty")}>{t("highestBounty")}</button>
      </div>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className={`chip ${props.typeFilter === "all" ? "active" : ""}`} onClick={() => props.onTypeFilter("all")}>{t("allTypes")}</button>
        {REQUEST_TYPES.map((item) => (
          <button key={item.id} className={`chip ${props.typeFilter === item.id ? "active" : ""}`} onClick={() => props.onTypeFilter(item.id)}>
            {requestTypeCopy(locale, item.id).title}
          </button>
        ))}
      </div>
      {props.requests.length === 0 && <p className="muted">{t("noRequests")}</p>}
      {props.requests.map((item) => (
        <div key={item.id} className="card">
          <button style={{ width: "100%", textAlign: "start", color: "inherit", background: "none", border: 0, padding: 0 }} onClick={() => props.onOpenRequest(item.id)}>
            <div className="spread">
              <strong>{item.placeName}</strong>
              <span className="type-badge">{localizedBadge(locale, item.requestType, item.bountyCents)}</span>
            </div>
            <div>{item.prompt}</div>
            <div className="muted">{item.status === "open" ? timeLeftLabel(locale, item.expiresAt) : timeAgoLabel(locale, item.fulfilledAt ?? item.createdAt)} · {item.requesterName}</div>
          </button>
          {item.status === "fulfilled" && item.photoUrl && <MediaView request={item} compact />}
        </div>
      ))}
    </div>
  );
}

function BusinessList(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  return (
    <div className="stack">
      <h2 className="panel-title">{t("businesses")}</h2>
      <input className="field" value={props.bizQuery} placeholder={t("searchBusiness")} onChange={(e) => props.onBizQuery(e.target.value)} />
      <div className="row" style={{ flexWrap: "wrap" }}>
        {["All", ...CATEGORIES].map((item) => (
          <button key={item} className={`chip ${props.bizCategory === item ? "active" : ""}`} onClick={() => props.onBizCategory(item)}>{categoryLabel(locale, item)}</button>
        ))}
      </div>
      {props.businesses.length === 0 && <p className="muted">{t("noBusinesses")}</p>}
      {props.businesses.map((item) => (
        <button key={item.id} className="card" style={{ width: "100%", textAlign: "start", color: "inherit" }} onClick={() => props.onOpenBusiness(item.id)}>
          <div className="spread">
            <strong>{item.name}</strong>
            <span className="stars" dir="ltr">{item.reviewCount ? `${item.avgRating.toFixed(1)} ★` : isUnratedPlace(item) ? t("noHotelRating") : t("newBusiness")}</span>
          </div>
          <div className="muted">{categoryLabel(locale, item.category)} · {item.city}{item.reviewCount ? ` · ${item.reviewCount} ${t("reviewsCount")}` : isUnratedPlace(item) ? "" : ` · ${item.reviewCount} ${t("reviewsCount")}`}</div>
        </button>
      ))}
    </div>
  );
}

function CreateRequestForm(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  const [prompt, setPrompt] = useState("");
  const [requestType, setRequestType] = useState<RequestType>(props.initialRequestType ?? "special_request");
  const [bounty, setBounty] = useState(props.initialRequestType === "business_review" ? 0 : 300);
  const [custom, setCustom] = useState("");
  const [expiryId, setExpiryId] = useState<(typeof EXPIRY_OPTIONS)[number]["id"]>("2h");
  const [busy, setBusy] = useState(false);
  const [pickedBusinessId, setPickedBusinessId] = useState<string | null>(props.linkedBusinessId);
  const [businessName, setBusinessName] = useState("");
  const reviewRequest = requestType === "business_review";
  const customPrice = requestType === "special_request" || requestType === "paid_video" || reviewRequest;
  const lockedPrice = requestType === "free_photo" || requestType === "free_video" ? 0 : requestType === "paid_photo_1" ? 100 : null;
  const nearbyBusinesses = useMemo(() => {
    if (!props.draftPin) return [];
    return props.allBusinesses
      .map((item) => ({ item, km: haversineKm(props.draftPin!.lat, props.draftPin!.lng, item.lat, item.lng) }))
      .filter((entry) => entry.km <= 3)
      .sort((a, b) => a.km - b.km)
      .slice(0, 6);
  }, [props.allBusinesses, props.draftPin]);
  const linkedBusiness = props.allBusinesses.find((item) => item.id === (pickedBusinessId ?? props.linkedBusinessId)) ?? null;

  useEffect(() => {
    if (requestType === "business_review") {
      setBounty(0);
      setCustom("");
    }
  }, [requestType]);

  async function submit() {
    if (!props.draftPin) return;
    setBusy(true);
    try {
      const bountyCents = lockedPrice ?? (custom ? Math.round(Number(custom) * 100) : bounty);
      if (bountyCents == null || !Number.isInteger(bountyCents) || bountyCents < 0 || (customPrice && !reviewRequest && bountyCents <= 0)) {
        props.onToast(reviewRequest ? t("chooseReviewPrice") : t("setPriceAboveZero"));
        setBusy(false);
        return;
      }
      const typedBusinessName = businessName.trim();
      if (reviewRequest && !typedBusinessName && !pickedBusinessId && !props.linkedBusinessId) {
        props.onToast(t("pickBusiness"));
        setBusy(false);
        return;
      }
      const linkedId = reviewRequest
        ? typedBusinessName
          ? null
          : pickedBusinessId ?? props.linkedBusinessId
        : props.linkedBusinessId;
      const linkedPlace = props.allBusinesses.find((item) => item.id === linkedId) ?? null;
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
          businessId: linkedId,
          businessName: reviewRequest ? typedBusinessName || linkedBusiness?.name || null : null,
          city: props.cityGuess,
          hotel: linkedPlace && linkedPlace.category === "Hotels" ? linkedPlace : null,
          restaurant: linkedPlace && linkedPlace.category === "Restaurants" ? linkedPlace : null,
        }),
      });
      props.onMe(data.me);
      await props.onRefresh();
      props.onToast(bountyCents > 0 ? t("requestPostedHold") : t("freeRequestPosted"));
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
        {REQUEST_TYPES.map((item) => (
          <button
            key={item.id}
            className={`type-card ${requestType === item.id ? "active" : ""}`}
            onClick={() => setRequestType(item.id)}
          >
            <span className="type-icon">{item.icon}</span>
            <strong>{requestTypeCopy(locale, item.id).title}</strong>
            <span>{requestTypeCopy(locale, item.id).priceLabel}</span>
          </button>
        ))}
      </div>
      {reviewRequest && (
        <div className="stack">
          <strong>{t("businessToReview")}</strong>
          {linkedBusiness && !businessName.trim() && <div className="muted">{t("linkedTo")} {linkedBusiness.name}, {linkedBusiness.city}</div>}
          {nearbyBusinesses.length > 0 && (
            <div className="row" style={{ flexWrap: "wrap" }}>
              {nearbyBusinesses.map(({ item, km }) => (
                <button
                  key={item.id}
                  className={`chip ${pickedBusinessId === item.id ? "active" : ""}`}
                  onClick={() => {
                    setPickedBusinessId(item.id);
                    setBusinessName("");
                    props.onPlaceName(`${item.name}, ${item.city}`);
                  }}
                >
                  {item.name} · {km < 1 ? `${Math.round(km * 1000)} ${t("meters")}` : `${km.toFixed(1)} ${t("km")}`}
                </button>
              ))}
            </div>
          )}
          <input
            className="field"
            value={businessName}
            onChange={(e) => {
              setBusinessName(e.target.value);
              if (e.target.value.trim()) setPickedBusinessId(null);
            }}
            placeholder={t("enterBusinessName")}
          />
        </div>
      )}
      <input className="field" value={props.placeName} onChange={(e) => props.onPlaceName(e.target.value)} placeholder={t("placeName")} />
      <textarea
        className="area"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder={reviewRequest ? t("reviewPrompt") : props.linkedBusinessId ? t("businessPrompt") : t("placePrompt")}
      />
      {customPrice ? (
        <>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {reviewRequest && (
              <button className={`chip ${!custom && bounty === 0 ? "active" : ""}`} onClick={() => { setBounty(0); setCustom(""); }}>
                {t("free")}
              </button>
            )}
            {BOUNTY_PRESETS.map((item) => (
              <button key={item} className={`chip ${!custom && bounty === item ? "active" : ""}`} onClick={() => { setBounty(item); setCustom(""); }}>
                {money(item)}
              </button>
            ))}
          </div>
          <input className="field" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={t("customPrice")} inputMode="decimal" />
        </>
      ) : (
        <input className="field" value={lockedPrice === 0 ? "$0.00" : "$1.00"} readOnly aria-label={t("lockedPrice")} />
      )}
      <div className="row">
        {EXPIRY_OPTIONS.map((item) => (
          <button key={item.id} className={`chip ${expiryId === item.id ? "active" : ""}`} onClick={() => setExpiryId(item.id)}>{expiryLabel(locale, item.id)}</button>
        ))}
      </div>
      <button className="primary" disabled={busy} onClick={submit}>{busy ? t("posting") : bounty === 0 && reviewRequest && !custom ? t("postFreeReview") : lockedPrice === 0 ? t("postFreeRequest") : t("postRequest")}</button>
    </div>
  );
}

function mediaFilename(blob: Blob, isVideo: boolean) {
  if (!isVideo) return "spotpeek.jpg";
  if (blob instanceof File && blob.name) return blob.name;
  if (blob.type.includes("mp4")) return "spotpeek.mp4";
  if (blob.type.includes("quicktime")) return "spotpeek.mov";
  return "spotpeek.webm";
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

function CreateBusinessForm(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Cafes");
  const [city, setCity] = useState(props.cityGuess);
  const [address, setAddress] = useState(props.placeName);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCity(props.cityGuess);
    setAddress(props.placeName);
  }, [props.cityGuess, props.placeName]);

  async function submit() {
    if (!props.draftPin) return;
    setBusy(true);
    try {
      const data = await api<{ business: Business }>("/api/businesses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          city,
          address,
          description,
          lat: props.draftPin.lat,
          lng: props.draftPin.lng,
        }),
      });
      await props.onRefresh();
      props.onToast(t("businessAdded"));
      props.onOpenBusiness(data.business.id);
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t("couldNotAddBusiness"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="spread">
        <h2 className="panel-title">{t("addBusiness")}</h2>
        <button className="tiny" onClick={props.onClose}>{t("close")}</button>
      </div>
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("businessName")} />
      <select className="select" value={category} onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}>
        {CATEGORIES.map((item) => <option key={item} value={item}>{categoryLabel(locale, item)}</option>)}
      </select>
      <input className="field" value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("city")} />
      <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("address")} />
      <textarea className="area" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("shortDescription")} />
      <button className="primary" disabled={busy} onClick={submit}>{busy ? t("saving") : t("pinBusiness")}</button>
    </div>
  );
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
      <p className="muted">{t("askedBy")} {request.requesterName}{request.businessName ? ` · ${request.businessName}` : ""}</p>
      {request.businessId && (
        <button className="ghost" onClick={() => props.onOpenBusiness(request.businessId!)}>{t("viewBusiness")}</button>
      )}
      {request.status === "fulfilled" && request.requestType === "business_review" && (
        <div className="card">
          <div className="spread">
            <strong className="stars" dir="ltr">{request.reviewStars ?? "–"} ★</strong>
            <span className="live-badge">{t("liveVerified")}</span>
          </div>
          {request.reviewBody && <p>{request.reviewBody}</p>}
        </div>
      )}
      {request.status === "fulfilled" && (request.photoUrl || request.requestType === "business_review") && (
        <>
          {request.photoUrl && <MediaView request={request} />}
          <div className="muted">
            {request.locationMode === "gps" ? t("gpsVerified") : t("demoLocation")} · {request.photographerName}
          </div>
          {request.capturedAt && <div className="muted">{formatStamp(request.capturedAt)}</div>}
          {request.extraTipCents > 0 && <div>{t("extraTips")}: {money(request.extraTipCents)}</div>}
          {mine && <TipButtons requestId={request.id} onDone={props.onRefresh} onToast={props.onToast} onMe={props.onMe} />}
        </>
      )}
      {request.status === "open" && !mine && <FulfillForm request={request} onDone={props.onRefresh} onToast={props.onToast} onMe={props.onMe} />}
      {request.status === "open" && mine && (
        <p className="muted">
          {request.requestType === "business_review" ? t("waitingReview") : request.mediaKind === "video" ? t("waitingVideo") : t("waitingPhoto")}
        </p>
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
  const isReview = request.requestType === "business_review";
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewMedia, setReviewMedia] = useState<"photo" | "video">("photo");
  const isVideo = isReview ? reviewMedia === "video" : request.mediaKind === "video";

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
    if (isReview) {
      const videoFile = file.type.startsWith("video/");
      setReviewMedia(videoFile ? "video" : "photo");
      if (videoFile) {
        if (file.size > 12_000_000) {
          onToast(t("videoTooBig"));
          return;
        }
        setBlob(file);
        setPreview(URL.createObjectURL(file));
        return;
      }
    }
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
    if (isReview) {
      if (reviewText.trim().length < 8) {
        onToast(t("writeReviewFirst"));
        return;
      }
    } else if (!blob) {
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
      if (blob) form.set("media", blob, mediaFilename(blob, isVideo));
      if (isReview) {
        form.set("stars", String(reviewStars));
        form.set("reviewBody", reviewText.trim());
      }
      form.set("lat", String(lat));
      form.set("lng", String(lng));
      form.set("locationMode", locationMode);
      form.set("capturedAt", new Date().toISOString());
      const data = await api<{ me: UserPublic }>(`/api/requests/${request.id}/fulfill`, { method: "POST", body: form });
      onMe(data.me);
      await onDone();
      onToast(
        request.bountyCents > 0
          ? `${isReview ? t("reviewSubmitted") : isVideo ? t("videoSubmitted") : t("photoSubmitted")} ${money(request.bountyCents)} ${t("addedToWallet")}`
          : isReview ? t("reviewSubmitted") : isVideo ? t("videoSubmitted") : t("photoSubmitted"),
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : t("couldNotSubmit"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h3 style={{ margin: 0 }}>{isReview ? t("writeReview") : isVideo ? t("recordVideo") : t("takePhoto")}</h3>
      {isReview && (
        <>
          <div className="row star-row" style={{ flexWrap: "wrap" }} dir="ltr">
            {[1, 2, 3, 4, 5].map((value) => (
              <button key={value} className={`chip ${reviewStars === value ? "active" : ""}`} onClick={() => setReviewStars(value)}>{value} ★</button>
            ))}
          </div>
          <textarea
            className="area"
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder={t("reviewPlaceholder")}
          />
          <p className="muted">{t("optionalMedia")}</p>
        </>
      )}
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
            accept={isReview ? "image/*,video/*" : isVideo ? "video/*" : "image/*"}
            capture="environment"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        <label className="ghost" style={{ display: "inline-block" }}>
          {isReview ? t("uploadPhotoOrVideo") : isVideo ? t("uploadVideo") : t("uploadPhoto")}
          <input hidden type="file" accept={isReview ? "image/*,video/*" : isVideo ? "video/*" : "image/*"} onChange={(e) => onFile(e.target.files?.[0])} />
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

function BusinessDetailView(props: Parameters<typeof Panel>[0]) {
  const { locale, t } = useI18n();
  const business = props.detail?.business ?? props.selectedBusiness;
  const [stars, setStars] = useState(5);
  const [body, setBody] = useState("");
  if (!business) return null;
  const current = business;

  async function rate() {
    try {
      await api(`/api/businesses/${current.id}/reviews`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stars,
          body,
          hotel: current.category === "Hotels" ? current : null,
          restaurant: current.category === "Restaurants" ? current : null,
        }),
      });
      const detail = await api<BusinessDetail>(`/api/businesses/${current.id}`);
      await props.onRefresh();
      props.onToast(t("ratingSaved"));
      setBody("");
      props.onOpenBusiness(current.id);
      void detail;
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t("couldNotRate"));
    }
  }

  return (
    <div className="stack">
      <div className="spread">
        <h2 className="panel-title">{business.name}</h2>
        <button className="tiny" onClick={props.onClose}>{t("close")}</button>
      </div>
      <div className="muted">{categoryLabel(locale, business.category)} · {business.address === business.city ? business.city : `${business.address}, ${business.city}`}</div>
      <div className="stars">
        {business.reviewCount ? <span dir="ltr">{business.avgRating.toFixed(1)} ★ · {business.reviewCount} {t("reviewsCount")}</span> : isUnratedPlace(business) ? t("noHotelRating") : t("noRatings")}
      </div>
      <p>{business.description}</p>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button className="primary" onClick={() => props.onStartRequestAtBusiness(business)}>{t("requestLiveMedia")}</button>
        <button className="primary" onClick={() => props.onStartRequestAtBusiness(business, "business_review")}>{t("requestLiveReview")}</button>
      </div>
      {(props.detail?.photos.length ?? 0) > 0 && (
        <div className="stack">
          <strong>{t("recentLiveMedia")}</strong>
          {props.detail!.photos.map((photo) => (
            <div key={photo.id} className="card">
              <MediaView request={photo} />
              <button className="tiny" onClick={() => props.onOpenRequest(photo.id)}>{localizedBadge(locale, photo.requestType, photo.bountyCents)}</button>
            </div>
          ))}
        </div>
      )}
      {(props.detail?.openRequests.length ?? 0) > 0 && (
        <div className="stack">
          <strong>{t("openRequestsHere")}</strong>
          {props.detail!.openRequests.map((item) => (
            <button key={item.id} className="card" style={{ width: "100%", textAlign: "start", color: "inherit" }} onClick={() => props.onOpenRequest(item.id)}>
              {item.prompt} · {localizedBadge(locale, item.requestType, item.bountyCents)}
            </button>
          ))}
        </div>
      )}
      <div className="card">
        <strong>{t("ratePlace")}</strong>
        <div className="row star-row" style={{ margin: "8px 0" }} dir="ltr">
          {[1, 2, 3, 4, 5].map((value) => (
            <button key={value} className={`chip ${stars === value ? "active" : ""}`} onClick={() => setStars(value)}>{value} ★</button>
          ))}
        </div>
        <textarea className="area" value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("optionalReview")} />
        <button className="primary" style={{ marginTop: 8 }} onClick={rate}>{t("saveRating")}</button>
      </div>
      <div className="stack">
        {(props.detail?.reviews ?? []).map((review) => (
          <div key={review.id} className="card">
            <div className="spread">
              <strong>{review.displayName}</strong>
              <span className="stars" dir="ltr">{review.stars} ★</span>
            </div>
            {review.liveVerified && <div className="live-badge">{t("liveVerified")}</div>}
            {review.body && <div>{review.body}</div>}
            {review.mediaUrl && review.mediaKind === "video" && (
              <video className="media-compact" src={review.mediaUrl} controls playsInline preload="metadata" />
            )}
            {review.mediaUrl && review.mediaKind !== "video" && (
              <img className="media-compact" src={review.mediaUrl} alt={`${t("reviewPhotoFrom")} ${review.displayName}`} />
            )}
            <div className="muted">
              {review.liveVerified ? `${review.locationMode === "gps" ? t("gpsVerified") : t("demoLocation")} · ` : ""}
              {timeAgoLabel(locale, review.createdAt)}
            </div>
          </div>
        ))}
      </div>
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
