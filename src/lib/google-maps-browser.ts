"use client";

type LatLng = { lat: number; lng: number };
type MapInstance = {
  fitBounds: (bounds: Bounds) => void;
};
type Bounds = { extend: (point: LatLng) => void };
type MapMarker = { map: MapInstance | null };
type Polyline = { setMap: (map: MapInstance | null) => void };
type Route = {
  path?: LatLng[];
  distanceMeters?: number;
  durationMillis?: number;
  warnings?: string[];
  createPolylines: () => Polyline[];
  createWaypointAdvancedMarkers: () => Promise<MapMarker[]>;
};
type Place = {
  id?: string;
  formattedAddress?: string;
  location?: { lat: () => number; lng: () => number };
  fetchFields: (options: { fields: string[] }) => Promise<unknown>;
};
export type PlaceSelectEvent = Event & {
  placePrediction: { toPlace: () => Place };
};
type Autocomplete = HTMLElement & {
  placeholder: string;
  includedRegionCodes: string[];
};
type MapsApi = {
  importLibrary(name: "maps"): Promise<{
    Map: new (
      element: HTMLElement,
      options: { center: LatLng; zoom: number; mapId: string },
    ) => MapInstance;
  }>;
  importLibrary(name: "core"): Promise<{ LatLngBounds: new () => Bounds }>;
  importLibrary(name: "marker"): Promise<{
    AdvancedMarkerElement: new (options: {
      map: MapInstance;
      position: LatLng;
      title: string;
    }) => MapMarker;
  }>;
  importLibrary(name: "places"): Promise<{
    PlaceAutocompleteElement: new () => Autocomplete;
    Place: new (options: { id: string }) => Place;
  }>;
  importLibrary(name: "routes"): Promise<{
    Route: {
      computeRoutes: (request: {
        origin: LatLng;
        destination: Place;
        travelMode: "DRIVING";
        fields: string[];
      }) => Promise<{ routes?: Route[] }>;
    };
  }>;
};

declare global {
  interface Window {
    google?: { maps: MapsApi };
    rasoiGoMapsReady?: () => void;
  }
}

let loading: Promise<MapsApi> | null = null;

export function loadGoogleMaps(key: string): Promise<MapsApi> {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (loading) return loading;

  const request = new Promise<MapsApi>((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = window.setTimeout(
      () => fail("Google Maps took too long to load."),
      15_000,
    );
    function fail(message: string) {
      window.clearTimeout(timeout);
      delete window.rasoiGoMapsReady;
      script.remove();
      reject(new Error(message));
    }
    window.rasoiGoMapsReady = () => {
      window.clearTimeout(timeout);
      delete window.rasoiGoMapsReady;
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error("Google Maps could not be loaded."));
    };
    const params = new URLSearchParams({
      key,
      v: "weekly",
      loading: "async",
      callback: "rasoiGoMapsReady",
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => fail("Google Maps could not be loaded.");
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  loading = request;
  return request;
}

export function isPlaceConfirmationCurrent(
  confirmedAt: string | null,
  now: number,
) {
  if (!confirmedAt) return false;
  const timestamp = Date.parse(confirmedAt);
  return (
    Number.isFinite(timestamp) &&
    timestamp <= now &&
    now - timestamp < 30 * 24 * 60 * 60 * 1000
  );
}
