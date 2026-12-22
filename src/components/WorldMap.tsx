"use client";

import { useEffect, useRef, useState } from "react";
import type { Business, PhotoRequest } from "@/lib/types";
import { categoryIcon, categoryPinClass } from "@/lib/types";
import { localizedBadge, t, type Locale } from "@/lib/i18n";

type MapFilter = "all" | "requests" | "businesses";

type Props = {
  requests: PhotoRequest[];
  businesses: Business[];
  filter: MapFilter;
  selectedRequestId: string | null;
  selectedBusinessId: string | null;
  draftPin: { lat: number; lng: number } | null;
  flyTo: { lat: number; lng: number; zoom?: number } | null;
  locale: Locale;
  onMapClick: (lat: number, lng: number) => void;
  onSelectRequest: (id: string) => void;
  onSelectBusiness: (id: string) => void;
};

export default function WorldMap({
  requests,
  businesses,
  filter,
  selectedRequestId,
  selectedBusinessId,
  draftPin,
  flyTo,
  locale,
  onMapClick,
  onSelectRequest,
  onSelectBusiness,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const zoomRef = useRef<import("leaflet").Control.Zoom | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const clickRef = useRef(onMapClick);
  const localeRef = useRef(locale);
  const [ready, setReady] = useState(false);
  clickRef.current = onMapClick;
  localeRef.current = locale;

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
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);
      map.on("click", (event) => clickRef.current(event.latlng.lat, event.latlng.lng));
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
      setTimeout(() => map.invalidateSize(), 80);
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

    if (filter !== "businesses") {
      for (const request of requests) {
        if (request.status === "expired") continue;
        const selected = request.id === selectedRequestId;
        if (request.status === "fulfilled" && request.photoUrl) {
          const poster = request.mediaKind === "video" ? request.posterUrl ?? "" : request.photoUrl;
          const icon = L.divIcon({
            className: "pin-wrap",
            html: `<button class="photo-pin ${selected ? "is-selected" : ""}" type="button">${
              poster ? `<img src="${poster}" alt="" />` : `<span class="video-pin-label">${t(locale, "videoPin")}</span>`
            }</button>`,
            iconSize: [46, 46],
            iconAnchor: [23, 23],
          });
          const marker = L.marker([request.lat, request.lng], { icon, zIndexOffset: selected ? 600 : 200 });
          marker.on("click", (event) => {
            L.DomEvent.stopPropagation(event);
            onSelectRequest(request.id);
          });
          marker.addTo(layer);
        } else if (request.status === "open") {
          const icon = L.divIcon({
            className: "pin-wrap",
            html: `<button class="bounty-pin ${selected ? "is-selected" : ""}" type="button" dir="${locale === "he" ? "rtl" : "ltr"}"><span>${localizedBadge(locale, request.requestType, request.bountyCents)}</span></button>`,
            iconSize: [locale === "he" ? 132 : 108, 30],
            iconAnchor: [locale === "he" ? 66 : 54, 30],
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

    if (filter !== "requests") {
      for (const business of businesses) {
        const selected = business.id === selectedBusinessId;
        const rating = business.reviewCount ? business.avgRating.toFixed(1) : t(locale, "newBusiness");
        const icon = L.divIcon({
          className: "pin-wrap",
          html: `<button class="biz-pin ${categoryPinClass(business.category)} ${selected ? "is-selected" : ""}" type="button" dir="ltr"><span>${categoryIcon(business.category)} ${rating}</span></button>`,
          iconSize: [78, 28],
          iconAnchor: [39, 42],
        });
        const marker = L.marker([business.lat, business.lng], { icon, zIndexOffset: selected ? 650 : 250 });
        marker.on("click", (event) => {
          L.DomEvent.stopPropagation(event);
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
  }, [
    requests,
    businesses,
    filter,
    selectedRequestId,
    selectedBusinessId,
    draftPin,
    onSelectRequest,
    onSelectBusiness,
    locale,
    ready,
  ]);

  useEffect(() => {
    zoomRef.current?.setPosition(locale === "he" ? "bottomright" : "bottomleft");
    mapRef.current?.invalidateSize();
  }, [locale]);

  useEffect(() => {
    if (!flyTo || !mapRef.current) return;
    mapRef.current.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 13, { duration: 0.8 });
  }, [flyTo]);

  useEffect(() => {
    const onResize = () => mapRef.current?.invalidateSize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return <div ref={rootRef} className="world-map" />;
}
