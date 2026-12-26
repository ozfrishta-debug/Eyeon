"use client";

import { useEffect, useRef, useState } from "react";
import type { PhotoRequest } from "@/lib/types";
import { localizedBadge, t, type Locale } from "@/lib/i18n";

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
  selectedRequestId: string | null;
  draftPin: { lat: number; lng: number } | null;
  searchPin: { lat: number; lng: number } | null;
  userLocation: { lat: number; lng: number; accuracy: number } | null;
  locating: boolean;
  pickerActive: boolean;
  pickerPin: { lat: number; lng: number } | null;
  pickerHeading: number;
  draftHeading: number | null;
  flyTo: { lat: number; lng: number; zoom?: number } | null;
  locale: Locale;
  onLocate: () => void;
  onMapClick: (lat: number, lng: number) => void;
  onPickerMove: (lat: number, lng: number, placeName?: string) => void;
  onPickerHeading: (headingDeg: number) => void;
  onSelectRequest: (id: string) => void;
  onViewport?: (viewport: MapViewport) => void;
};

export default function WorldMap({
  requests,
  selectedRequestId,
  draftPin,
  searchPin,
  userLocation,
  locating,
  pickerActive,
  pickerPin,
  pickerHeading,
  draftHeading,
  flyTo,
  locale,
  onLocate,
  onMapClick,
  onPickerMove,
  onPickerHeading,
  onSelectRequest,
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
  const aimRef = useRef<HTMLDivElement | null>(null);
  const aimCleanupRef = useRef<(() => void) | null>(null);
  const aimingRef = useRef(false);
  const pinDraggingRef = useRef(false);
  const pickerPinRef = useRef(pickerPin);
  const pickerHeadingRef = useRef(pickerHeading);
  const clickRef = useRef(onMapClick);
  const pickerMoveRef = useRef(onPickerMove);
  const pickerHeadingChangeRef = useRef(onPickerHeading);
  const viewportRef = useRef(onViewport);
  const localeRef = useRef(locale);
  const [ready, setReady] = useState(false);
  const [mapZoom, setMapZoom] = useState(2.4);
  const [mobileMap, setMobileMap] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>(readMapStyle);
  const mapStyleRef = useRef(mapStyle);
  clickRef.current = onMapClick;
  pickerMoveRef.current = onPickerMove;
  pickerHeadingChangeRef.current = onPickerHeading;
  if (!pinDraggingRef.current) pickerPinRef.current = pickerPin;
  if (!aimingRef.current) pickerHeadingRef.current = pickerHeading;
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

    for (const request of requests) {
        if (request.status === "expired") continue;
        const selected = request.id === selectedRequestId;
        if (request.headingDeg != null) {
          addHeadingMarker(L, layer, request.lat, request.lng, request.headingDeg, selected, compact && !selected);
        }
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
            if (pickerActive) {
              clickRef.current(request.lat, request.lng);
              return;
            }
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
            if (pickerActive) {
              clickRef.current(request.lat, request.lng);
              return;
            }
            onSelectRequest(request.id);
          });
          marker.addTo(layer);
        }
    }

    if (draftPin) {
      if (draftHeading != null) {
        addHeadingMarker(L, layer, draftPin.lat, draftPin.lng, draftHeading, true, false);
      }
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
    selectedRequestId,
    draftPin,
    draftHeading,
    searchPin,
    userLocation,
    onSelectRequest,
    locale,
    ready,
    mapZoom,
    mobileMap,
    pickerActive,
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
      marker.on("dragstart", () => {
        pinDraggingRef.current = true;
      });
      marker.on("drag", () => {
        const point = marker.getLatLng();
        pickerPinRef.current = { lat: point.lat, lng: point.lng };
        positionAimOverlay(map, aimRef.current, point.lat, point.lng);
      });
      marker.on("dragend", () => {
        pinDraggingRef.current = false;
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
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !ready) return;

    const clearAim = () => {
      aimCleanupRef.current?.();
      aimCleanupRef.current = null;
      aimRef.current?.remove();
      aimRef.current = null;
      aimingRef.current = false;
      map.dragging.enable();
      map.getContainer().classList.remove("is-aiming");
    };

    if (!pickerActive || !pickerPin) {
      clearAim();
      return;
    }

    if (!aimRef.current) {
      const overlay = document.createElement("div");
      overlay.className = "picker-aim";
      overlay.innerHTML = pickerAimMarkup();
      map.getContainer().appendChild(overlay);
      L.DomEvent.disableClickPropagation(overlay);
      L.DomEvent.disableScrollPropagation(overlay);
      aimRef.current = overlay;
      aimCleanupRef.current = bindAimOverlay(map, overlay, {
        getPin: () => pickerPinRef.current,
        setHeading: (heading) => {
          pickerHeadingRef.current = heading;
          applyAimHeading(overlay, heading);
          pickerHeadingChangeRef.current(heading);
        },
        setAiming: (aiming) => {
          aimingRef.current = aiming;
          map.getContainer().classList.toggle("is-aiming", aiming);
          if (aiming) map.dragging.disable();
          else map.dragging.enable();
        },
      });
    }

    applyAimHeading(aimRef.current, pickerHeadingRef.current);
    positionAimOverlay(map, aimRef.current, pickerPin.lat, pickerPin.lng);

    const sync = () => {
      const pin = pickerPinRef.current;
      if (!pin) return;
      positionAimOverlay(map, aimRef.current, pin.lat, pin.lng);
    };
    map.on("move zoom viewreset resize", sync);
    return () => {
      map.off("move zoom viewreset resize", sync);
    };
  }, [pickerActive, pickerPin, ready]);

  useEffect(() => {
    if (!aimRef.current || aimingRef.current) return;
    applyAimHeading(aimRef.current, pickerHeading);
  }, [pickerHeading]);

  useEffect(() => {
    return () => {
      pickerMarkerRef.current?.remove();
      pickerMarkerRef.current = null;
      aimCleanupRef.current?.();
      aimCleanupRef.current = null;
      aimRef.current?.remove();
      aimRef.current = null;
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

function headingFromDelta(dx: number, dy: number) {
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return Math.round(deg) % 360;
}

function pickerAimMarkup() {
  return `
    <svg class="picker-aim-svg" viewBox="0 0 196 196" aria-hidden="true">
      <g class="picker-aim-graphic">
        <path class="picker-aim-cone" d="M98 98 L62 28 A78 78 0 0 1 134 28 Z"></path>
        <line class="picker-aim-shaft" x1="98" y1="98" x2="98" y2="30"></line>
        <polygon class="picker-aim-head" points="98,18 90,34 106,34"></polygon>
        <path class="picker-aim-hit" d="M80 78 L34 16 A100 100 0 0 1 162 16 L116 78 A30 30 0 0 0 80 78 Z"></path>
        <path class="picker-aim-hit-arc" d="M34 16 A100 100 0 0 1 162 16"></path>
      </g>
    </svg>
  `;
}

function applyAimHeading(overlay: HTMLDivElement | null, headingDeg: number) {
  if (!overlay) return;
  overlay.style.setProperty("--heading", `${headingDeg}deg`);
  overlay.dataset.heading = String(headingDeg);
}

function positionAimOverlay(
  map: import("leaflet").Map,
  overlay: HTMLDivElement | null,
  lat: number,
  lng: number,
) {
  if (!overlay) return;
  const point = map.latLngToContainerPoint([lat, lng]);
  overlay.style.left = `${point.x}px`;
  overlay.style.top = `${point.y}px`;
}

function bindAimOverlay(
  map: import("leaflet").Map,
  overlay: HTMLDivElement,
  options: {
    getPin: () => { lat: number; lng: number } | null;
    setHeading: (heading: number) => void;
    setAiming: (aiming: boolean) => void;
  },
) {
  const hits = [...overlay.querySelectorAll<SVGElement>(".picker-aim-hit, .picker-aim-hit-arc")];
  if (hits.length === 0) return () => undefined;
  let dragging = false;
  let pointerId: number | null = null;

  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const aimFromEvent = (event: PointerEvent) => {
    const pin = options.getPin();
    if (!pin) return;
    const rect = map.getContainer().getBoundingClientRect();
    const point = map.latLngToContainerPoint([pin.lat, pin.lng]);
    const heading = headingFromDelta(event.clientX - rect.left - point.x, event.clientY - rect.top - point.y);
    options.setHeading(heading);
  };

  const onPointerDown = (event: PointerEvent) => {
    stop(event);
    dragging = true;
    pointerId = event.pointerId;
    try {
      (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
    } catch {
      // Keep rotating even if the browser skips pointer capture on SVG.
    }
    options.setAiming(true);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    aimFromEvent(event);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging || (pointerId != null && event.pointerId !== pointerId)) return;
    stop(event);
    aimFromEvent(event);
  };

  const endDrag = (event: PointerEvent) => {
    if (!dragging || (pointerId != null && event.pointerId !== pointerId)) return;
    stop(event);
    dragging = false;
    pointerId = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
    options.setAiming(false);
  };

  for (const hit of hits) {
    hit.addEventListener("pointerdown", onPointerDown);
    hit.addEventListener("mousedown", stop);
    hit.addEventListener("touchstart", stop, { passive: false });
    hit.addEventListener("touchmove", stop, { passive: false });
  }
  overlay.addEventListener("click", stop);

  return () => {
    for (const hit of hits) {
      hit.removeEventListener("pointerdown", onPointerDown);
      hit.removeEventListener("mousedown", stop);
      hit.removeEventListener("touchstart", stop);
      hit.removeEventListener("touchmove", stop);
    }
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
    overlay.removeEventListener("click", stop);
  };
}

function addHeadingMarker(
  L: typeof import("leaflet"),
  layer: import("leaflet").LayerGroup,
  lat: number,
  lng: number,
  headingDeg: number,
  selected: boolean,
  compact: boolean,
) {
  const size = compact ? 88 : 124;
  const icon = L.divIcon({
    className: "pin-wrap fov-wrap",
    html: `<div class="fov-marker ${selected ? "is-selected" : ""}" style="--heading:${headingDeg}deg">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 50 L34 16 A38 38 0 0 1 66 16 Z"></path>
        <line x1="50" y1="50" x2="50" y2="18"></line>
        <polygon points="50,10 45,20 55,20"></polygon>
      </svg>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
  L.marker([lat, lng], { icon, interactive: false, zIndexOffset: selected ? 640 : 240, keyboard: false }).addTo(layer);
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
