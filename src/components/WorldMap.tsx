"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PhotoRequest } from "@/lib/types";
import { PLACE_MIN_ZOOM, type MapPlace } from "@/lib/overpass";
import { PAYMENTS_ENABLED } from "@/lib/config";
import { localizedBadge, t, type Locale } from "@/lib/i18n";
import { requestSpots, type ShotSpot } from "@/lib/spots";

export type PickerMarker = {
  id: string;
  lat: number;
  lng: number;
  heading: number;
};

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

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function truncatePlaceLabel(name: string) {
  const chars = Array.from(name.trim());
  if (chars.length <= 22) return chars.join("");
  return `${chars.slice(0, 22).join("")}…`;
}

function rectsOverlap(a: DOMRect, b: DOMRect, pad = 2) {
  return !(a.right + pad <= b.left || a.left - pad >= b.right || a.bottom + pad <= b.top || a.top - pad >= b.bottom);
}

type PlaceMarkerEntry = {
  place: MapPlace;
  marker: import("leaflet").Marker;
  label: string;
};

function placeMarkerIcon(
  L: typeof import("leaflet"),
  place: MapPlace,
  label: string,
  side: "right" | "left" | "hidden",
  labelWidth: number,
) {
  const hidden = side === "hidden";
  const left = side === "left";
  const width = hidden ? 32 : 36 + labelWidth;
  const anchorX = left ? width - 16 : 16;
  const kind = place.kind === "hotel" ? "is-hotel" : "is-restaurant";
  return L.divIcon({
    className: "pin-wrap",
    html: `<button class="place-marker ${kind}${left ? " is-left" : ""}${hidden ? " is-label-hidden" : ""}" type="button" aria-label="${escapeAttr(place.name)}"><span class="place-pin ${kind}">${place.kind === "hotel" ? "🏨" : "🍽️"}</span><span class="place-pin-label">${escapeAttr(label)}</span></button>`,
    iconSize: [width, 32],
    iconAnchor: [anchorX, 16],
  });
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
  draftSpots: ShotSpot[];
  searchPin: { lat: number; lng: number } | null;
  userLocation: { lat: number; lng: number; accuracy: number } | null;
  locating: boolean;
  pickerActive: boolean;
  placePickActive?: boolean;
  pickerMarkers: PickerMarker[];
  activePickerId: string | null;
  draftHeading: number | null;
  flyTo: { lat: number; lng: number; zoom?: number } | null;
  locale: Locale;
  onLocate: () => void;
  onMapClick: (lat: number, lng: number) => void;
  onPickerMove: (id: string, lat: number, lng: number, placeName?: string) => void;
  onPickerHeading: (id: string, headingDeg: number) => void;
  onSelectPicker: (id: string) => void;
  onSelectRequest: (id: string) => void;
  onSelectPlace?: (place: MapPlace) => void;
  onViewport?: (viewport: MapViewport) => void;
  places?: MapPlace[];
  showRestaurants?: boolean;
  showHotels?: boolean;
  selectedPlaceId?: string | null;
};

export default function WorldMap({
  requests,
  selectedRequestId,
  draftPin,
  draftSpots,
  searchPin,
  userLocation,
  locating,
  pickerActive,
  placePickActive = false,
  pickerMarkers,
  activePickerId,
  draftHeading,
  flyTo,
  locale,
  onLocate,
  onMapClick,
  onPickerMove,
  onPickerHeading,
  onSelectPicker,
  onSelectRequest,
  onSelectPlace,
  onViewport,
  places = [],
  showRestaurants = true,
  showHotels = true,
  selectedPlaceId = null,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const zoomRef = useRef<import("leaflet").Control.Zoom | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const placeLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const streetRef = useRef<import("leaflet").LayerGroup | null>(null);
  const satelliteRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const pickerMarkersRef = useRef(new Map<string, import("leaflet").Marker>());
  const pickerIconRef = useRef(new Map<string, string>());
  const aimOverlaysRef = useRef(new Map<string, { overlay: HTMLDivElement; cleanup: () => void }>());
  const aimingRef = useRef(false);
  const pinDraggingRef = useRef<string | null>(null);
  const pickerStateRef = useRef(pickerMarkers);
  const clickRef = useRef(onMapClick);
  const pickerMoveRef = useRef(onPickerMove);
  const pickerHeadingChangeRef = useRef(onPickerHeading);
  const pickerSelectRef = useRef(onSelectPicker);
  const viewportRef = useRef(onViewport);
  const placeSelectRef = useRef(onSelectPlace);
  const selectedPlaceIdRef = useRef(selectedPlaceId);
  const placeMarkersRef = useRef<PlaceMarkerEntry[]>([]);
  const localeRef = useRef(locale);
  const [ready, setReady] = useState(false);
  const [mapZoom, setMapZoom] = useState(2.4);
  const [mobileMap, setMobileMap] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>(readMapStyle);
  const mapStyleRef = useRef(mapStyle);
  clickRef.current = onMapClick;
  pickerMoveRef.current = onPickerMove;
  pickerHeadingChangeRef.current = onPickerHeading;
  pickerSelectRef.current = onSelectPicker;
  if (!pinDraggingRef.current && !aimingRef.current) pickerStateRef.current = pickerMarkers;
  viewportRef.current = onViewport;
  placeSelectRef.current = onSelectPlace;
  selectedPlaceIdRef.current = selectedPlaceId;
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
      placeLayerRef.current = L.layerGroup().addTo(map);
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
        const spots = requestSpots(request);
        const numbered = spots.length > 1;
        spots.forEach((spot, index) => {
          if (spot.headingDeg != null) {
            addHeadingMarker(L, layer, spot.lat, spot.lng, spot.headingDeg, selected, compact && !selected, numbered ? index + 1 : null);
          }
          if (numbered) {
            addSpotMarker(L, layer, spot.lat, spot.lng, index + 1, selected, () => {
            if (pickerActive) {
              clickRef.current(spot.lat, spot.lng);
              return;
            }
            if (placePickActive) return;
            onSelectRequest(request.id);
            });
          }
        });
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
            if (placePickActive) return;
            onSelectRequest(request.id);
          });
          marker.addTo(layer);
        } else if (request.status === "open") {
          const compactPin = compact && !selected;
          const price = PAYMENTS_ENABLED && request.bountyCents > 0 ? `$${Math.round(request.bountyCents / 100)}` : "•";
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
            if (placePickActive) return;
            onSelectRequest(request.id);
          });
          marker.addTo(layer);
        }
    }

    if (!pickerActive && (draftSpots.length > 0 || draftPin)) {
      const spots = draftSpots.length > 0
        ? draftSpots
        : draftPin
          ? [{ lat: draftPin.lat, lng: draftPin.lng, headingDeg: draftHeading }]
          : [];
      const numbered = spots.length > 1;
      spots.forEach((spot, index) => {
        if (spot.headingDeg != null) {
          addHeadingMarker(L, layer, spot.lat, spot.lng, spot.headingDeg, true, false, numbered ? index + 1 : null);
        }
        const icon = L.divIcon({
          className: "pin-wrap",
          html: numbered
            ? `<div class="draft-pin is-numbered">${index + 1}</div>`
            : `<div class="draft-pin"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        L.marker([spot.lat, spot.lng], { icon, zIndexOffset: 800 }).addTo(layer);
      });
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
    draftSpots,
    searchPin,
    userLocation,
    onSelectRequest,
    locale,
    ready,
    mapZoom,
    mobileMap,
    pickerActive,
    placePickActive,
  ]);

  useLayoutEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = placeLayerRef.current;
    if (!L || !map || !layer) return;
    layer.clearLayers();
    const entries: PlaceMarkerEntry[] = [];
    for (const place of places) {
      if (place.kind === "restaurant" && !showRestaurants) continue;
      if (place.kind === "hotel" && !showHotels) continue;
      const label = truncatePlaceLabel(place.name);
      const marker = L.marker([place.lat, place.lng], {
        icon: placeMarkerIcon(L, place, label, "right", 120),
        zIndexOffset: place.id === selectedPlaceId ? 640 : 520,
      });
      marker.on("click", (event) => {
        L.DomEvent.stopPropagation(event);
        if (pickerActive) {
          clickRef.current(place.lat, place.lng);
          return;
        }
        placeSelectRef.current?.(place);
      });
      marker.addTo(layer);
      entries.push({ place, marker, label });
    }
    placeMarkersRef.current = entries;
    layoutPlaceLabels(L, map, entries, selectedPlaceId);
  }, [places, showRestaurants, showHotels, pickerActive, ready, selectedPlaceId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const relayout = () => {
      const L = leafletRef.current;
      if (L) layoutPlaceLabels(L, map, placeMarkersRef.current, selectedPlaceIdRef.current);
    };
    map.on("moveend", relayout);
    map.on("zoomend", relayout);
    return () => {
      map.off("moveend", relayout);
      map.off("zoomend", relayout);
    };
  }, [ready]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !ready) return;
    const markers = pickerMarkersRef.current;
    if (!pickerActive || pickerMarkers.length === 0) {
      for (const marker of markers.values()) marker.remove();
      markers.clear();
      pickerIconRef.current.clear();
      return;
    }
    const numbered = pickerMarkers.length > 1;
    const seen = new Set<string>();
    pickerMarkers.forEach((item, index) => {
      seen.add(item.id);
      const size = numbered ? 22 : 18;
      const html = pickerPinHtml(numbered, index + 1, false);
      const icon = L.divIcon({
        className: "pin-wrap",
        html,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });
      let marker = markers.get(item.id);
      if (marker && pickerIconRef.current.get(item.id) !== html) {
        marker.remove();
        markers.delete(item.id);
        marker = undefined;
      }
      if (!marker) {
        marker = L.marker([item.lat, item.lng], {
          icon,
          draggable: true,
          pane: pickerMarkerPane(map),
          zIndexOffset: item.id === activePickerId ? 1300 : 1200,
          autoPan: true,
        }).addTo(map);
        const markerId = item.id;
        marker.on("click", (event) => {
          L.DomEvent.stopPropagation(event);
          pickerSelectRef.current(markerId);
        });
        marker.on("dragstart", () => {
          pinDraggingRef.current = markerId;
          pickerSelectRef.current(markerId);
        });
        marker.on("drag", () => {
          const point = marker!.getLatLng();
          pickerStateRef.current = pickerStateRef.current.map((entry) => (
            entry.id === markerId ? { ...entry, lat: point.lat, lng: point.lng } : entry
          ));
          positionAimOverlay(map, aimOverlaysRef.current.get(markerId)?.overlay ?? null, point.lat, point.lng);
        });
        marker.on("dragend", () => {
          pinDraggingRef.current = null;
          const point = marker!.getLatLng();
          pickerMoveRef.current(markerId, point.lat, point.lng);
        });
        markers.set(item.id, marker);
        pickerIconRef.current.set(item.id, html);
        marker.getElement()?.querySelector(".picker-pin")?.classList.toggle("is-active", item.id === activePickerId);
      } else {
        marker.setZIndexOffset(item.id === activePickerId ? 1300 : 1200);
        if (pinDraggingRef.current !== item.id) {
          const current = marker.getLatLng();
          if (Math.abs(current.lat - item.lat) > 1e-7 || Math.abs(current.lng - item.lng) > 1e-7) {
            marker.setLatLng([item.lat, item.lng]);
          }
        }
      }
      marker.getElement()?.querySelector(".picker-pin")?.classList.toggle("is-active", item.id === activePickerId);
    });
    for (const [id, marker] of markers) {
      if (!seen.has(id)) {
        marker.remove();
        markers.delete(id);
        pickerIconRef.current.delete(id);
      }
    }
  }, [pickerActive, pickerMarkers, activePickerId, ready]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !ready) return;

    const clearAims = () => {
      for (const entry of aimOverlaysRef.current.values()) {
        entry.cleanup();
        entry.overlay.remove();
      }
      aimOverlaysRef.current.clear();
      aimingRef.current = false;
      map.dragging.enable();
      map.getContainer().classList.remove("is-aiming");
    };

    if (!pickerActive || pickerMarkers.length === 0) {
      clearAims();
      return;
    }

    const seen = new Set<string>();
    for (const item of pickerMarkers) {
      seen.add(item.id);
      let entry = aimOverlaysRef.current.get(item.id);
      if (!entry) {
        const overlay = document.createElement("div");
        overlay.className = "picker-aim";
        overlay.innerHTML = pickerAimMarkup();
        pickerAimPane(map).appendChild(overlay);
        L.DomEvent.disableClickPropagation(overlay);
        L.DomEvent.disableScrollPropagation(overlay);
        const markerId = item.id;
        const cleanup = bindAimOverlay(map, overlay, {
          getPin: () => pickerStateRef.current.find((spot) => spot.id === markerId) ?? null,
          setHeading: (heading) => {
            pickerStateRef.current = pickerStateRef.current.map((spot) => (
              spot.id === markerId ? { ...spot, heading } : spot
            ));
            applyAimHeading(overlay, heading);
            pickerHeadingChangeRef.current(markerId, heading);
          },
          setAiming: (aiming) => {
            aimingRef.current = aiming;
            map.getContainer().classList.toggle("is-aiming", aiming);
            if (aiming) {
              pickerSelectRef.current(markerId);
              map.dragging.disable();
            } else {
              map.dragging.enable();
            }
          },
        });
        entry = { overlay, cleanup };
        aimOverlaysRef.current.set(item.id, entry);
      }
      entry.overlay.classList.toggle("is-active", item.id === activePickerId);
      if (!aimingRef.current) applyAimHeading(entry.overlay, item.heading);
      positionAimOverlay(map, entry.overlay, item.lat, item.lng);
    }
    for (const [id, entry] of aimOverlaysRef.current) {
      if (!seen.has(id)) {
        entry.cleanup();
        entry.overlay.remove();
        aimOverlaysRef.current.delete(id);
      }
    }

    const sync = () => {
      for (const item of pickerStateRef.current) {
        const overlay = aimOverlaysRef.current.get(item.id)?.overlay ?? null;
        positionAimOverlay(map, overlay, item.lat, item.lng);
      }
    };
    map.on("move zoom viewreset resize", sync);
    return () => {
      map.off("move zoom viewreset resize", sync);
    };
  }, [pickerActive, pickerMarkers, activePickerId, ready]);

  useEffect(() => {
    if (aimingRef.current) return;
    for (const item of pickerMarkers) {
      const overlay = aimOverlaysRef.current.get(item.id)?.overlay;
      if (overlay) applyAimHeading(overlay, item.heading);
    }
  }, [pickerMarkers]);

  useEffect(() => {
    const markers = pickerMarkersRef.current;
    const aims = aimOverlaysRef.current;
    return () => {
      for (const marker of markers.values()) marker.remove();
      markers.clear();
      for (const entry of aims.values()) {
        entry.cleanup();
        entry.overlay.remove();
      }
      aims.clear();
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

function pickerPinHtml(numbered: boolean, index: number, active: boolean) {
  const classes = ["picker-pin"];
  if (numbered) classes.push("is-numbered");
  if (active) classes.push("is-active");
  return `<div class="${classes.join(" ")}">${numbered ? index : ""}</div>`;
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
  const point = map.latLngToLayerPoint([lat, lng]);
  overlay.style.left = `${point.x}px`;
  overlay.style.top = `${point.y}px`;
}

function pickerAimPane(map: import("leaflet").Map) {
  let pane = map.getPane("pickerAim");
  if (!pane) {
    pane = map.createPane("pickerAim");
    pane.style.zIndex = "650";
  }
  return pane;
}

function pickerMarkerPane(map: import("leaflet").Map) {
  const name = "pickerMarker";
  if (!map.getPane(name)) {
    const pane = map.createPane(name);
    pane.style.zIndex = "700";
  }
  return name;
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

function visibleOverlayBoxes() {
  const boxes: DOMRect[] = [];
  const nodes = document.querySelectorAll(".search-wrap, .fab-wrap, .map-controls, .map-style-switch, .bottom-nav, .sheet, .sidebar, .leaflet-control-zoom, .leaflet-control-attribution, .locate-btn");
  for (const node of nodes) {
    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const box = node.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) boxes.push(box);
  }
  return boxes;
}

function layoutPlaceLabels(
  L: typeof import("leaflet"),
  map: import("leaflet").Map,
  entries: PlaceMarkerEntry[],
  selectedPlaceId: string | null,
) {
  const showLabels = map.getZoom() >= PLACE_MIN_ZOOM;
  if (!showLabels || entries.length === 0) {
    for (const entry of entries) {
      entry.marker.setIcon(placeMarkerIcon(L, entry.place, entry.label, "hidden", 32));
    }
    return;
  }

  const center = map.getCenter();
  const mapBox = map.getContainer().getBoundingClientRect();
  const chrome = visibleOverlayBoxes();
  const ranked = [...entries].sort((a, b) => {
    const selected = Number(b.place.id === selectedPlaceId) - Number(a.place.id === selectedPlaceId);
    if (selected) return selected;
    return map.distance(center, [a.place.lat, a.place.lng]) - map.distance(center, [b.place.lat, b.place.lng]);
  });

  const occupied: DOMRect[] = [...chrome];
  const pinBoxes = new Map<string, DOMRect>();
  for (const entry of entries) {
    entry.marker.setIcon(placeMarkerIcon(L, entry.place, entry.label, "right", 148));
    const pin = entry.marker.getElement()?.querySelector(".place-pin");
    if (!pin) continue;
    const box = pin.getBoundingClientRect();
    pinBoxes.set(entry.place.id, box);
    occupied.push(box);
  }

  for (const entry of ranked) {
    const selected = entry.place.id === selectedPlaceId;
    const labelNode = entry.marker.getElement()?.querySelector(".place-pin-label") as HTMLElement | null;
    const labelWidth = Math.max(28, Math.ceil(labelNode?.scrollWidth || labelNode?.getBoundingClientRect().width || 80));
    const ownPin = pinBoxes.get(entry.place.id);
    const fits = (side: "right" | "left") => {
      entry.marker.setIcon(placeMarkerIcon(L, entry.place, entry.label, side, labelWidth));
      const label = entry.marker.getElement()?.querySelector(".place-pin-label");
      if (!label) return false;
      const box = label.getBoundingClientRect();
      const inside = box.left >= mapBox.left + 2 && box.right <= mapBox.right - 2 && box.top >= mapBox.top + 2 && box.bottom <= mapBox.bottom - 2;
      if (!inside) return false;
      return !occupied.some((other) => other !== ownPin && rectsOverlap(box, other, 3));
    };
    if (fits("right") || fits("left")) {
      const label = entry.marker.getElement()?.querySelector(".place-pin-label");
      if (label) occupied.push(label.getBoundingClientRect());
      continue;
    }
    if (selected) {
      entry.marker.setIcon(placeMarkerIcon(L, entry.place, entry.label, "right", labelWidth));
      const label = entry.marker.getElement()?.querySelector(".place-pin-label");
      if (label) occupied.push(label.getBoundingClientRect());
      continue;
    }
    entry.marker.setIcon(placeMarkerIcon(L, entry.place, entry.label, "hidden", labelWidth));
  }
}

function addHeadingMarker(
  L: typeof import("leaflet"),
  layer: import("leaflet").LayerGroup,
  lat: number,
  lng: number,
  headingDeg: number,
  selected: boolean,
  compact: boolean,
  label: number | null = null,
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
      ${label != null ? `<span class="fov-index">${label}</span>` : ""}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
  L.marker([lat, lng], { icon, interactive: false, zIndexOffset: selected ? 640 : 240, keyboard: false }).addTo(layer);
}

function addSpotMarker(
  L: typeof import("leaflet"),
  layer: import("leaflet").LayerGroup,
  lat: number,
  lng: number,
  label: number,
  selected: boolean,
  onClick: () => void,
) {
  const icon = L.divIcon({
    className: "pin-wrap",
    html: `<button class="request-spot ${selected ? "is-selected" : ""}" type="button">${label}</button>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
  const marker = L.marker([lat, lng], { icon, zIndexOffset: selected ? 720 : 320 });
  marker.on("click", (event) => {
    L.DomEvent.stopPropagation(event);
    onClick();
  });
  marker.addTo(layer);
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
