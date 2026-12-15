"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Map, MapPin, Minus, Plus, Satellite, Search } from "lucide-react";
import type { CourierProvince } from "./courier-pricing";
import type { CourierDeliveryLocation, CourierPlaceSearchResult } from "./courier-cart-types";
import { COURIER_DELIVERY_MAP_CENTERS, locationToWorldPixels, worldPixelsToLocation } from "./courier-cart-utils";

export function CourierDeliveryMap({
  province,
  value,
  onSelect,
}: {
  province: CourierProvince;
  value: CourierDeliveryLocation | null;
  onSelect: (location: CourierDeliveryLocation) => void;
}) {
  const t = useTranslations("CourierCart");
  const mapRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const [center, setCenter] = useState(
    COURIER_DELIVERY_MAP_CENTERS[province],
  );
  const [zoom, setZoom] = useState(14);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [mapLoadError, setMapLoadError] = useState(false);
  const [mapType, setMapType] = useState<"street" | "satellite">("street");
  const [placeSearchQuery, setPlaceSearchQuery] = useState("");
  const [placeSearchResults, setPlaceSearchResults] = useState<
    CourierPlaceSearchResult[]
  >([]);
  const [placeSearchMessage, setPlaceSearchMessage] = useState<
    "error" | "empty" | null
  >(null);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const searchAbortControllerRef = useRef<AbortController | null>(null);
  const centerPixels = locationToWorldPixels(center, zoom);
  const centerTileX = Math.floor(centerPixels.x / 256);
  const centerTileY = Math.floor(centerPixels.y / 256);
  const tileCount = 2 ** zoom;
  const tiles = [];

  for (let yOffset = -2; yOffset <= 2; yOffset += 1) {
    for (let xOffset = -2; xOffset <= 2; xOffset += 1) {
      const tileX = centerTileX + xOffset;
      const tileY = centerTileY + yOffset;
      if (tileY < 0 || tileY >= tileCount) continue;
      const wrappedTileX = ((tileX % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}-${tileX}-${tileY}`,
        src:
          mapType === "street"
            ? `https://tile.openstreetmap.org/${zoom}/${wrappedTileX}/${tileY}.png`
            : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${tileY}/${wrappedTileX}`,
        left: tileX * 256 - centerPixels.x,
        top: tileY * 256 - centerPixels.y,
      });
    }
  }

  useEffect(
    () => () => searchAbortControllerRef.current?.abort(),
    [],
  );

  const handlePlaceSearch = async () => {
    const query = placeSearchQuery.trim();
    if (!query) return;

    searchAbortControllerRef.current?.abort();
    const controller = new AbortController();
    searchAbortControllerRef.current = controller;
    setIsSearchingPlaces(true);
    setPlaceSearchMessage(null);
    setPlaceSearchResults([]);

    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        limit: "5",
        q: query,
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error("Place search request failed");

      const results: CourierPlaceSearchResult[] = await response.json();
      if (searchAbortControllerRef.current !== controller) return;
      setPlaceSearchResults(results);
      if (results.length === 0) setPlaceSearchMessage("empty");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (searchAbortControllerRef.current === controller) {
        setPlaceSearchMessage("error");
      }
    } finally {
      if (searchAbortControllerRef.current === controller) {
        setIsSearchingPlaces(false);
      }
    }
  };

  const selectPlace = (result: CourierPlaceSearchResult) => {
    const location = {
      latitude: Number(result.lat),
      longitude: Number(result.lon),
    };
    if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
      setPlaceSearchMessage("error");
      return;
    }
    setCenter(location);
    setZoom(16);
    onSelect(location);
    setPlaceSearchResults([]);
    setPlaceSearchQuery(result.display_name);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      centerX: centerPixels.x,
      centerY: centerPixels.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setDragOffset({
      x: event.clientX - drag.clientX,
      y: event.clientY - drag.clientY,
    });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    const mapBounds = mapRef.current?.getBoundingClientRect();
    if (!drag || !mapBounds || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.clientX;
    const deltaY = event.clientY - drag.clientY;
    dragStartRef.current = null;
    setDragOffset({ x: 0, y: 0 });

    if (Math.hypot(deltaX, deltaY) < 4) {
      onSelect(
        worldPixelsToLocation(
          drag.centerX + event.clientX - mapBounds.left - mapBounds.width / 2,
          drag.centerY + event.clientY - mapBounds.top - mapBounds.height / 2,
          zoom,
        ),
      );
      return;
    }

    setCenter(
      worldPixelsToLocation(
        drag.centerX - deltaX,
        drag.centerY - deltaY,
        zoom,
      ),
    );
  };

  const selectedPixels = value
    ? locationToWorldPixels(value, zoom)
    : null;

  return (
    <div className="space-y-3">
      <div
        className="flex max-w-3xl gap-2"
        role="search"
      >
        <label htmlFor="courier-place-search" className="sr-only">
          {t("searchPlace")}
        </label>
        <input
          id="courier-place-search"
          type="search"
          value={placeSearchQuery}
          onChange={(event) => {
            searchAbortControllerRef.current?.abort();
            searchAbortControllerRef.current = null;
            setIsSearchingPlaces(false);
            setPlaceSearchQuery(event.target.value);
            setPlaceSearchMessage(null);
            setPlaceSearchResults([]);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void handlePlaceSearch();
            }
          }}
          placeholder={t("searchPlacePlaceholder")}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
        <button
          type="button"
          onClick={() => void handlePlaceSearch()}
          disabled={isSearchingPlaces || !placeSearchQuery.trim()}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {isSearchingPlaces ? t("searchingPlaces") : t("searchPlace")}
        </button>
      </div>
      {placeSearchMessage && (
        <p
          role={placeSearchMessage === "error" ? "alert" : "status"}
          className={`max-w-3xl text-sm ${
            placeSearchMessage === "error" ? "text-red-600" : "text-slate-600"
          }`}
        >
          {t(
            placeSearchMessage === "error"
              ? "placeSearchError"
              : "placeSearchEmpty",
          )}
        </p>
      )}
      {placeSearchResults.length > 0 && (
        <ul
          aria-label={t("placeSearchResults")}
          className="max-w-3xl divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white"
        >
          {placeSearchResults.map((result) => (
            <li key={result.place_id}>
              <button
                type="button"
                onClick={() => selectPlace(result)}
                className="w-full px-3 py-2 text-left text-sm text-primary hover:bg-slate-50"
              >
                {result.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        ref={mapRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartRef.current = null;
          setDragOffset({ x: 0, y: 0 });
        }}
        className={`relative h-[360px] w-full max-w-3xl touch-none overflow-hidden rounded-xl border border-slate-300 bg-slate-100 ${
          // eslint-disable-next-line react-hooks/refs
          dragStartRef.current ? "cursor-grabbing" : "cursor-grab"
        }`}
        aria-label={t("deliveryMap")}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`,
          }}
        >
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.src}
              alt=""
              draggable={false}
              onError={() => setMapLoadError(true)}
              className="absolute h-64 w-64 max-w-none select-none"
              style={{
                left: `calc(50% + ${tile.left}px)`,
                top: `calc(50% + ${tile.top}px)`,
              }}
            />
          ))}
          {selectedPixels && (
            <span
              className="absolute text-red-600 drop-shadow"
              style={{
                left: `calc(50% + ${selectedPixels.x - centerPixels.x}px)`,
                top: `calc(50% + ${selectedPixels.y - centerPixels.y}px)`,
                transform: "translate(-50%, -100%)",
              }}
            >
              <MapPin className="h-8 w-8 fill-red-100" aria-hidden="true" />
            </span>
          )}
        </div>
        <div
          className="absolute left-3 top-3 z-10 flex overflow-hidden rounded-lg border border-slate-300 bg-white shadow"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setMapType("street")}
            aria-pressed={mapType === "street"}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
              mapType === "street"
                ? "bg-primary text-white"
                : "text-primary hover:bg-slate-100"
            }`}
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            {t("streetView")}
          </button>
          <button
            type="button"
            onClick={() => setMapType("satellite")}
            aria-pressed={mapType === "satellite"}
            className={`inline-flex items-center gap-1.5 border-l border-slate-200 px-3 py-2 text-xs font-medium ${
              mapType === "satellite"
                ? "bg-primary text-white"
                : "text-primary hover:bg-slate-100"
            }`}
          >
            <Satellite className="h-4 w-4" aria-hidden="true" />
            {t("satelliteView")}
          </button>
        </div>
        <div
          className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setZoom((current) => Math.min(18, current + 1))}
            disabled={zoom >= 18}
            className="p-2 text-primary hover:bg-slate-100 disabled:opacity-40"
            aria-label={t("zoomIn")}
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((current) => Math.max(5, current - 1))}
            disabled={zoom <= 5}
            className="border-t border-slate-200 p-2 text-primary hover:bg-slate-100 disabled:opacity-40"
            aria-label={t("zoomOut")}
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
        <div
          className="absolute bottom-1 right-1 z-10 rounded bg-white/90 px-1.5 py-0.5 text-[10px] text-slate-700"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            © OpenStreetMap contributors
          </a>
          {mapType === "satellite" && (
            <>
              {" · "}
              <a
                href="https://www.esri.com/en-us/legal/terms/full-master-agreement"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                © Esri, Maxar, Earthstar Geographics
              </a>
            </>
          )}
        </div>
      </div>
      {mapLoadError && (
        <p role="status" className="mt-2 text-sm text-red-600">
          {t("mapLoadError")}
        </p>
      )}
    </div>
  );
}
