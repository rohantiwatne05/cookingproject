"use client";

import { useEffect, useRef, useState } from "react";
import {
  isPlaceConfirmationCurrent,
  loadGoogleMaps,
} from "@/lib/google-maps-browser";

type Preview =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      distance: number;
      duration: number;
      arrival: number;
      warnings: string[];
    };

export function CookRoutePreview({
  placeId,
  confirmedAt,
  browserKey,
  now,
}: {
  placeId: string | null;
  confirmedAt: string | null;
  browserKey: string;
  now: number;
}) {
  const [preview, setPreview] = useState<Preview>({ status: "idle" });
  const mapRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);
  const cleanup = useRef<(() => void) | null>(null);
  const current =
    Boolean(placeId) && isPlaceConfirmationCurrent(confirmedAt, now);

  useEffect(
    () => () => {
      requestId.current += 1;
      cleanup.current?.();
    },
    [placeId, current],
  );

  function stop() {
    requestId.current += 1;
    cleanup.current?.();
    cleanup.current = null;
    mapRef.current?.replaceChildren();
    setPreview({ status: "idle" });
  }

  function start() {
    if (!placeId || !current) return;
    if (!navigator.geolocation) {
      setPreview({
        status: "error",
        message: "Your browser does not support location access.",
      });
      return;
    }
    cleanup.current?.();
    cleanup.current = null;
    mapRef.current?.replaceChildren();
    const id = ++requestId.current;
    setPreview({ status: "loading" });
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const maps = await loadGoogleMaps(browserKey);
          const [{ Map }, { LatLngBounds }, { Place }, { Route }] =
            await Promise.all([
              maps.importLibrary("maps"),
              maps.importLibrary("core"),
              maps.importLibrary("places"),
              maps.importLibrary("routes"),
            ]);
          if (id !== requestId.current || !mapRef.current) return;
          const origin = { lat: coords.latitude, lng: coords.longitude };
          const { routes } = await Route.computeRoutes({
            origin,
            destination: new Place({ id: placeId }),
            travelMode: "DRIVING",
            fields: ["path", "distanceMeters", "durationMillis", "warnings"],
          });
          if (id !== requestId.current || !mapRef.current) return;
          const route = routes?.[0];
          if (
            !route?.path?.length ||
            route.distanceMeters === undefined ||
            route.durationMillis === undefined ||
            !Number.isFinite(route.distanceMeters) ||
            !Number.isFinite(route.durationMillis) ||
            route.distanceMeters < 0 ||
            route.durationMillis < 0
          ) {
            setPreview({
              status: "error",
              message:
                "No route was found. Check the address with the customer.",
            });
            return;
          }
          const map = new Map(mapRef.current, {
            center: origin,
            zoom: 12,
            mapId: "DEMO_MAP_ID",
          });
          const polylines = route.createPolylines();
          polylines.forEach((line) => line.setMap(map));
          cleanup.current = () =>
            polylines.forEach((line) => line.setMap(null));
          const markers = await route.createWaypointAdvancedMarkers();
          if (id !== requestId.current) {
            polylines.forEach((line) => line.setMap(null));
            markers.forEach((marker) => {
              marker.map = null;
            });
            return;
          }
          markers.forEach((marker) => {
            marker.map = map;
          });
          const bounds = new LatLngBounds();
          route.path.forEach((point) => bounds.extend(point));
          map.fitBounds(bounds);
          cleanup.current = () => {
            polylines.forEach((line) => line.setMap(null));
            markers.forEach((marker) => {
              marker.map = null;
            });
          };
          setPreview({
            status: "ready",
            distance: route.distanceMeters,
            duration: route.durationMillis,
            arrival: Date.now() + route.durationMillis,
            warnings: route.warnings ?? [],
          });
        } catch {
          if (id === requestId.current) {
            cleanup.current?.();
            cleanup.current = null;
            setPreview({
              status: "error",
              message:
                "Could not load the route. Check your connection and try again.",
            });
          }
        }
      },
      (error) => {
        if (id !== requestId.current) return;
        setPreview({
          status: "error",
          message:
            error.code === error.PERMISSION_DENIED
              ? "Location permission was denied. Allow it in your browser and try again."
              : "Your location is unavailable. Try again when you have a GPS signal.",
        });
      },
      { enableHighAccuracy: false, maximumAge: 30_000, timeout: 12_000 },
    );
  }

  if (!current) {
    return (
      <p className="text-muted-foreground mt-3 text-sm">
        The customer needs to confirm their location before you can preview a
        route.
      </p>
    );
  }
  if (!browserKey) {
    return (
      <p className="text-muted-foreground mt-3 text-sm">
        Route preview is not configured. Contact RasoiGo for help.
      </p>
    );
  }

  return (
    <div className="mt-4">
      <p className="text-muted-foreground text-sm">
        Preview while stationary. Your browser shares your current location and
        the customer&apos;s selected place with Google Maps. This is not live
        navigation; confirm the exact entrance with the customer.
      </p>
      {preview.status === "idle" || preview.status === "error" ? (
        <button
          type="button"
          onClick={start}
          className="rg-action rg-action--secondary mt-3"
        >
          {preview.status === "error" ? "Try route again" : "Preview route"}
        </button>
      ) : (
        <button
          type="button"
          onClick={stop}
          className="rg-action rg-action--secondary mt-3"
        >
          Close preview
        </button>
      )}
      {preview.status === "loading" && (
        <p role="status" className="mt-2 text-sm">
          Finding your route...
        </p>
      )}
      {preview.status === "error" && (
        <p role="alert" className="mt-2 text-sm text-red-800">
          {preview.message}
        </p>
      )}
      {preview.status === "ready" && (
        <div role="status" className="mt-2 text-sm">
          <p className="font-semibold">
            {(preview.distance / 1000).toFixed(1)} km · about{" "}
            {Math.max(1, Math.ceil(preview.duration / 60_000))} min by road ·
            estimated arrival{" "}
            {new Intl.DateTimeFormat("en-IN", {
              timeStyle: "short",
              timeZone: "Asia/Kolkata",
            }).format(preview.arrival)}
          </p>
          {preview.warnings.map((warning) => (
            <p key={warning} className="mt-1">
              {warning}
            </p>
          ))}
          <p className="mt-1">
            Estimate at the time of this preview.{" "}
            <span translate="no" className="notranslate whitespace-nowrap">
              Google Maps
            </span>
          </p>
        </div>
      )}
      <div
        ref={mapRef}
        className={
          preview.status === "idle" || preview.status === "error"
            ? "hidden"
            : `mt-3 h-72 w-full rounded-xl ${preview.status === "ready" ? "" : "invisible"}`
        }
      />
    </div>
  );
}
