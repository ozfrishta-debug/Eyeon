"use client";

import { useEffect, useRef, useState } from "react";
import type { Business, PhotoRequest } from "@/lib/types";
import { categoryIcon, categoryPinClass } from "@/lib/types";
import { localizedBadge, t, type Locale } from "@/lib/i18n";

type MapFilter = "none" | "all" | "requests" | "businesses";
type MapStyle = "map" | "satellite";

export type MapViewport = {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
};

const MAP_STYLE_KEY = "eyeon_map_style";
const TILE_REFERRER_POLICY = "strict-origin-when-cross-origin" as const;

function readMapStyle(): MapStyle {
  if (typeof window === "undefined") return "map";
  try {
    return window.localStorage.getItem(MAP_STYLE_KEY) === "satellite" ? "satellite" : "map";
  } catch {
    return "map";
  }
}

function storeMapStyle(style: MapStyle) {
  try {
    window.localStorage.setItem(MAP_STYLE_KEY, style);
  } catch {
    // Keep the in-memory choice when storage is unavailable.
  }
}

type Props = {
  requests: PhotoRequest[];
  businesses: Business[];
  filter: MapFilter;
  selectedRequestId: string | null;
  selectedBusinessId: string | null;
  draftPin: { lat: number; lng: number } | null;
  searchPin: { lat: number; lng: number } | null;
  userLocation: { lat: number; lng: number; accuracy: number } | null;
  locating: boolean;
  pickerActive: boolean;
  pickerPin: { lat: number; lng: number } | null;
  flyTo: { lat: number; lng: number; zoom?: number } | null;
  locale: Locale;
  onLocate: () => void;
  onMapClick: (lat: number, lng: number) => void;
  onPickerMove: (lat: number, lng: number, placeName?: string) => void;
  onSelectRequest: (id: string) => void;
  onSelectBusiness: (id: string) => void;
  onViewport?: (viewport: MapViewport) => void;
};

export default function WorldMap({
  requests,
  businesses,
  filter,
  selectedRequestId,
  selectedBusinessId,
  draftPin,
  searchPin,
  userLocation,
  locating,
  pickerActive,
  pickerPin,
  flyTo,
  locale,
  onLocate,
  onMapClick,
  onPickerMove,
  onSelectRequest,
  onSelectBusiness,
  onViewport,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const zoomRef = useRef<import("leaflet").Control.Zoom | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const streetRef = useRef<import("leaflet").LayerGroup | null>(null);
  const satelliteRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const pickerMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const clickRef = useRef(onMapClick);
  const pickerActiveRef = useRef(pickerActive);
  const pickerMoveRef = useRef(onPickerMove);
  const viewportRef = useRef(onViewport);
  const localeRef = useRef(locale);
  const [ready, setReady] = useState(false);
  const [mapZoom, setMapZoom] = useState(2.4);
  const [mobileMap, setMobileMap] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>(readMapStyle);
  const mapStyleRef = useRef(mapStyle);
  clickRef.current = onMapClick;
  pickerActiveRef.current = pickerActive;
  pickerMoveRef.current = onPickerMove;
  viewportRef.current = onViewport;
  localeRef.current = locale;
  mapStyleRef.current = mapStyle;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !rootRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(rootRef.current, {
        zoomControl: false,
        worldCopyJump: true,
        minZoom: 2,
      }).setView([22, 12], 2.4);
      zoomRef.current = L.control.zoom({ position: localeRef.current === "he" ? "bottomright" : "bottomleft" }).addTo(map);
      // The published host sends Referrer-Policy: no-referrer. OpenStreetMap
      // rejects tile requests that omit Referer and returns an "Access blocked"
      // image with HTTP 200, so every tile layer opts back into sending the origin.
      const street = L.layerGroup();
      const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
        referrerPolicy: TILE_REFERRER_POLICY,
        crossOrigin: true,
      }).addTo(street);
      let fallbackOn = false;
      const switchToFallback = () => {
        if (cancelled || fallbackOn || mapRef.current !== map) return;
        fallbackOn = true;
        street.removeLayer(osm);
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Tiles &copy; Esri",
          maxZoom: 19,
          referrerPolicy: TILE_REFERRER_POLICY,
        }).addTo(street);
      };
      let tileErrors = 0;
      osm.on("tileerror", () => {
        tileErrors += 1;
        if (tileErrors >= 2) switchToFallback();
      });
      osm.on("tileload", (event) => {
        const tile = event.tile as HTMLImageElement;
        if (tile.naturalWidth === 256 && tile.naturalHeight === 256 && tileLooksBlocked(tile)) switchToFallback();
      });
      const satellite = L.layerGroup([
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Tiles &copy; Esri",
          maxZoom: 19,
          referrerPolicy: TILE_REFERRER_POLICY,
        }),
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", {
          attribution: "",
          maxZoom: 19,
          opacity: 0.92,
          referrerPolicy: TILE_REFERRER_POLICY,
        }),
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
          attribution: "",
          maxZoom: 19,
          referrerPolicy: TILE_REFERRER_POLICY,
        }),
      ]);
      streetRef.current = street;
      satelliteRef.current = satellite;
      (mapStyleRef.current === "satellite" ? satellite : street).addTo(map);
      map.on("click", (event) => clickRef.current(event.latlng.lat, event.latlng.lng));
      const emitViewport = () => {
        const bounds = map.getBounds();
        let west = bounds.getWest();
        let east = bounds.getEast();
        if (east - west >= 360) {
          west = -180;
          east = 180;
        } else {
          while (west < -180) west += 360;
          while (east > 180) east -= 360;
          if (west >= east) {
            west = -180;
            east = 180;
          }
        }
        viewportRef.current?.({
          south: Math.max(-85, bounds.getSouth()),
          west,
          north: Math.min(85, bounds.getNorth()),
          east,
          zoom: map.getZoom(),
        });
      };
      map.on("zoomend", () => {
        setMapZoom(map.getZoom());
        emitViewport();
      });
      map.on("moveend", emitViewport);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapZoom(map.getZoom());
      setReady(true);
      emitViewport();
      setTimeout(() => map.invalidateSize(), 80);
      requestAnimationFrame(() => map.invalidateSize());
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const layer = layerRef.current;
    if (!L || !layer) return;
    layer.clearLayers();

    const compact = mobileMap && mapZoom < 7;

    if (filter === "all" || filter === "requests" || selectedRequestId) {
      for (const request of requests) {
        if (request.status === "expired") continue;
        const selected = request.id === selectedRequestId;
        if (filter !== "all" && filter !== "requests" && !selected) continue;
        if (request.status === "fulfilled" && request.photoUrl) {
          const poster = request.mediaKind === "video" ? request.posterUrl ?? "" : request.photoUrl;
          const size = compact && !selected ? 28 : 46;
          const icon = L.divIcon({
            className: "pin-wrap",
            html: `<button class="photo-pin ${compact && !selected ? "is-compact" : ""} ${selected ? "is-selected" : ""}" type="button">${
              poster ? `<img src="${poster}" alt="" />` : `<span class="video-pin-label">${t(locale, "videoPin")}</span>`
            }</button>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });
          const marker = L.marker([request.lat, request.lng], { icon, zIndexOffset: selected ? 600 : 200 });
          marker.on("click", (event) => {
            L.DomEvent.stopPropagation(event);
            onSelectRequest(request.id);
          });
          marker.addTo(layer);
        } else if (request.status === "open") {
          const compactPin = compact && !selected;
          const price = request.bountyCents > 0 ? `$${Math.round(request.bountyCents / 100)}` : "•";
          const icon = L.divIcon({
            className: "pin-wrap",
            html: compactPin
              ? `<button class="bounty-pin is-compact" type="button"><span>${price}</span></button>`
              : `<button class="bounty-pin ${selected ? "is-selected" : ""}" type="button" dir="${locale === "he" ? "rtl" : "ltr"}"><span>${localizedBadge(locale, request.requestType, request.bountyCents)}</span></button>`,
            iconSize: compactPin ? [34, 34] : [locale === "he" ? 132 : 108, 30],
            iconAnchor: compactPin ? [17, 17] : [locale === "he" ? 66 : 54, 30],
          });
          const marker = L.marker([request.lat, request.lng], { icon, zIndexOffset: selected ? 700 : 300 });
          marker.on("click", (event) => {
            L.DomEvent.stopPropagation(event);
            onSelectRequest(request.id);
          });
          marker.addTo(layer);
        }
      }
    }

    if (filter === "all" || filter === "businesses" || selectedBusinessId) {
      for (const business of businesses) {
        const selected = business.id === selectedBusinessId;
        if (filter !== "all" && filter !== "businesses" && !selected) continue;
        const unratedPlace = (business.category === "Hotels" || business.category === "Restaurants") && business.reviewCount === 0;
        const rating = business.reviewCount ? business.avgRating.toFixed(1) : unratedPlace ? "" : t(locale, "newBusiness");
        const compactPin = compact && !selected;
        const iconOnly = compactPin || unratedPlace;
        const icon = L.divIcon({
          className: "pin-wrap",
          html: iconOnly
            ? `<button class="biz-pin ${compactPin ? "is-compact" : "is-icon"} ${categoryPinClass(business.category)} ${selected ? "is-selected" : ""}" type="button" dir="ltr"><span>${categoryIcon(business.category)}</span></button>`
            : `<button class="biz-pin ${categoryPinClass(business.category)} ${selected ? "is-selected" : ""}" type="button" dir="ltr"><span>${categoryIcon(business.category)} ${rating}</span></button>`,
          iconSize: iconOnly ? [compactPin ? 30 : 36, compactPin ? 30 : 28] : [78, 28],
          iconAnchor: iconOnly ? [compactPin ? 15 : 18, compactPin ? 15 : 28] : [39, 42],
        });
        const marker = L.marker([business.lat, business.lng], { icon, zIndexOffset: selected ? 650 : 250 });
        marker.on("click", (event) => {
          L.DomEvent.stopPropagation(event);
          if (pickerActiveRef.current) {
            pickerMoveRef.current(business.lat, business.lng, `${business.name}, ${business.city}`);
            return;
          }
          onSelectBusiness(business.id);
        });
        marker.addTo(layer);
      }
    }

    if (draftPin) {
      const icon = L.divIcon({
        className: "pin-wrap",
        html: `<div class="draft-pin"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      L.marker([draftPin.lat, draftPin.lng], { icon, zIndexOffset: 800 }).addTo(layer);
    }
    if (searchPin) {
      const icon = L.divIcon({
        className: "pin-wrap",
        html: `<div class="search-pin"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 22],
      });
      L.marker([searchPin.lat, searchPin.lng], { icon, zIndexOffset: 820 }).addTo(layer);
    }
    if (userLocation) {
      const radius = Number.isFinite(userLocation.accuracy) ? Math.max(userLocation.accuracy, 18) : 28;
      L.circle([userLocation.lat, userLocation.lng], {
        radius,
        color: "#2f80ff",
        weight: 1,
        opacity: 0.55,
        fillColor: "#2f80ff",
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(layer);
      const icon = L.divIcon({
        className: "pin-wrap",
        html: `<div class="user-location-dot"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker([userLocation.lat, userLocation.lng], { icon, zIndexOffset: 860, interactive: false }).addTo(layer);
    }
  }, [
    requests,
    businesses,
    filter,
    selectedRequestId,
    selectedBusinessId,
    draftPin,
    searchPin,
    userLocation,
    onSelectRequest,
    onSelectBusiness,
    locale,
    ready,
    mapZoom,
    mobileMap,
  ]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !ready) return;
    if (!pickerActive || !pickerPin) {
      pickerMarkerRef.current?.remove();
      pickerMarkerRef.current = null;
      return;
    }
    if (!pickerMarkerRef.current) {
      const icon = L.divIcon({
        className: "pin-wrap",
        html: `<div class="picker-pin"></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30],
      });
      const marker = L.marker([pickerPin.lat, pickerPin.lng], {
        icon,
        draggable: true,
        zIndexOffset: 900,
        autoPan: true,
      }).addTo(map);
      marker.on("dragend", () => {
        const point = marker.getLatLng();
        pickerMoveRef.current(point.lat, point.lng);
      });
      pickerMarkerRef.current = marker;
      return;
    }
    const current = pickerMarkerRef.current.getLatLng();
    if (Math.abs(current.lat - pickerPin.lat) > 1e-7 || Math.abs(current.lng - pickerPin.lng) > 1e-7) {
      pickerMarkerRef.current.setLatLng([pickerPin.lat, pickerPin.lng]);
    }
  }, [pickerActive, pickerPin, ready]);

  useEffect(() => {
    return () => {
      pickerMarkerRef.current?.remove();
      pickerMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    zoomRef.current?.setPosition(locale === "he" ? "bottomright" : "bottomleft");
    mapRef.current?.invalidateSize();
  }, [locale]);

  useEffect(() => {
    // Leaflet adds its own classes to this node. Toggle ours in the DOM so React
    // does not replace the class list and drop `leaflet-container`.
    rootRef.current?.classList.toggle("is-satellite", mapStyle === "satellite");
    const map = mapRef.current;
    const street = streetRef.current;
    const satellite = satelliteRef.current;
    if (!map || !street || !satellite) return;
    if (mapStyle === "satellite") {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(satellite)) satellite.addTo(map);
    } else {
      if (map.hasLayer(satellite)) map.removeLayer(satellite);
      if (!map.hasLayer(street)) street.addTo(map);
    }
    storeMapStyle(mapStyle);
    map.invalidateSize();
  }, [mapStyle, ready]);

  useEffect(() => {
    if (!flyTo || !mapRef.current) return;
    const map = mapRef.current;
    map.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 13, { duration: 0.8 });
    map.once("moveend", () => {
      const bounds = map.getBounds();
      viewportRef.current?.({
        south: Math.max(-85, bounds.getSouth()),
        west: Math.max(-180, Math.min(180, bounds.getWest())),
        north: Math.min(85, bounds.getNorth()),
        east: Math.max(-180, Math.min(180, bounds.getEast())),
        zoom: map.getZoom(),
      });
    });
  }, [flyTo]);

  useEffect(() => {
    const onResize = () => {
      setMobileMap(window.innerWidth < 960);
      mapRef.current?.invalidateSize();
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const observer = new ResizeObserver(() => mapRef.current?.invalidateSize());
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={rootRef} className="world-map" />
      <div className="map-controls">
        <div className="map-style-switch" role="group" aria-label={t(locale, "mapStyle")}>
          <button
            type="button"
            className={mapStyle === "map" ? "active" : ""}
            aria-pressed={mapStyle === "map"}
            onClick={() => setMapStyle("map")}
          >
            {t(locale, "map")}
          </button>
          <button
            type="button"
            className={mapStyle === "satellite" ? "active" : ""}
            aria-pressed={mapStyle === "satellite"}
            onClick={() => setMapStyle("satellite")}
          >
            {t(locale, "satellite")}
          </button>
        </div>
        <button
          type="button"
          className={`locate-btn ${locating ? "is-locating" : ""}`}
          aria-label={t(locale, "myLocation")}
          title={t(locale, "myLocation")}
          aria-busy={locating}
          disabled={locating}
          onClick={onLocate}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" fill="currentColor" />
            <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 2.4v3.2M12 18.4v3.2M2.4 12h3.2M18.4 12h3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </>
  );
}

function tileLooksBlocked(tile: HTMLImageElement) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = tile.naturalWidth;
    canvas.height = tile.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(tile, 0, 0);
    // Blocked OSM tiles are a white card with yellow-and-black hazard stripes on both edges.
    const sample = ctx.getImageData(0, 48, 10, 80).data;
    let stripe = 0;
    for (let i = 0; i < sample.length; i += 4) {
      const yellow = sample[i] > 210 && sample[i + 1] > 180 && sample[i + 2] < 90;
      const black = sample[i] < 45 && sample[i + 1] < 45 && sample[i + 2] < 45;
      if (yellow || black) stripe += 1;
    }
    return stripe >= 80;
  } catch {
    return false;
  }
}
