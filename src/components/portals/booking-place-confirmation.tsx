"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { confirmBookingPlace } from "@/app/actions/booking-place";
import {
  isPlaceConfirmationCurrent,
  loadGoogleMaps,
  type PlaceSelectEvent,
} from "@/lib/google-maps-browser";

export function BookingPlaceConfirmation({
  bookingId,
  confirmedAt,
  browserKey,
  now,
  address,
}: {
  bookingId: string;
  confirmedAt: string | null;
  browserKey: string;
  now: number;
  address: string;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<{
    id: string;
    address: string;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const current = isPlaceConfirmationCurrent(confirmedAt, now);

  useEffect(() => {
    if (!open || !searchRef.current || !mapRef.current) return;
    let active = true;
    let selectionVersion = 0;
    const searchContainer = searchRef.current;
    const mapContainer = mapRef.current;
    setLoading(true);
    setNotice("");

    async function initialize() {
      try {
        const maps = await loadGoogleMaps(browserKey);
        const [
          { PlaceAutocompleteElement },
          { Map },
          { AdvancedMarkerElement },
        ] = await Promise.all([
          maps.importLibrary("places"),
          maps.importLibrary("maps"),
          maps.importLibrary("marker"),
        ]);
        if (!active) return;
        const autocomplete = new PlaceAutocompleteElement();
        autocomplete.placeholder = "Search for your cooking address";
        autocomplete.includedRegionCodes = ["in"];
        autocomplete.setAttribute(
          "aria-label",
          "Search for your cooking address",
        );
        searchContainer.replaceChildren(autocomplete);
        autocomplete.addEventListener("input", () => {
          selectionVersion += 1;
          setSelected(null);
        });
        autocomplete.addEventListener("gmp-select", (event) => {
          const version = ++selectionVersion;
          setSelected(null);
          setNotice("Checking this location...");
          const place = (event as PlaceSelectEvent).placePrediction.toPlace();
          void place
            .fetchFields({ fields: ["id", "formattedAddress", "location"] })
            .then(() => {
              if (!active || version !== selectionVersion) return;
              if (!place.id || !place.formattedAddress || !place.location) {
                setNotice("This place has no usable location. Choose another.");
                return;
              }
              const center = {
                lat: place.location.lat(),
                lng: place.location.lng(),
              };
              const map = new Map(mapContainer, {
                center,
                zoom: 17,
                mapId: "DEMO_MAP_ID",
              });
              new AdvancedMarkerElement({
                map,
                position: center,
                title: "Selected place",
              });
              setSelected({ id: place.id, address: place.formattedAddress });
              setNotice("");
            })
            .catch(() => {
              if (active && version === selectionVersion)
                setNotice("Could not load this place. Choose it again.");
            });
        });
        setLoading(false);
      } catch {
        if (active) {
          setLoading(false);
          setNotice("Could not load Google Maps. Close and try again.");
        }
      }
    }

    void initialize();
    return () => {
      active = false;
      searchContainer.replaceChildren();
      mapContainer.replaceChildren();
    };
  }, [open, browserKey]);

  function save() {
    if (!selected) return;
    startTransition(async () => {
      const result = await confirmBookingPlace(bookingId, selected.id, address);
      if (result.error) {
        setNotice(result.error);
        return;
      }
      setOpen(false);
      setSelected(null);
      setNotice("Location confirmed.");
    });
  }

  return (
    <div className="border-border mt-4 rounded-xl border p-4">
      <p className="font-semibold">Cooking location</p>
      <p className="text-muted-foreground mt-1 text-sm">{address}</p>
      <p className="text-muted-foreground mt-1 text-sm">
        {current
          ? "Your selected place is available to your assigned cook."
          : "Confirm a place for your cook to preview a route. Your booking stays active if you do this later."}
      </p>
      {!browserKey ? (
        <p className="mt-2 text-sm">
          Location confirmation is not configured. Contact RasoiGo for help.
        </p>
      ) : (
        <button
          type="button"
          className="text-primary mt-2 min-h-11 font-bold underline underline-offset-4"
          onClick={() => {
            setOpen(!open);
            setSelected(null);
            setNotice("");
          }}
        >
          {open
            ? "Close location search"
            : current
              ? "Change location"
              : "Confirm location"}
        </button>
      )}
      {open && (
        <div className="space-y-3">
          <p className="text-muted-foreground text-sm">
            Google receives your search. Choose the closest correct place and
            check the map; an adjusted pin cannot currently be saved. Tell your
            cook any extra directions.
          </p>
          <div ref={searchRef} />
          {loading && <p role="status">Loading location search...</p>}
          <div
            ref={mapRef}
            className={`h-64 w-full rounded-xl ${selected ? "" : "invisible"}`}
          />
          {selected && (
            <>
              <p className="text-sm">
                {selected.address}{" "}
                <span translate="no" className="notranslate whitespace-nowrap">
                  Google Maps
                </span>
              </p>
              <button
                type="button"
                onClick={save}
                disabled={pending}
                className="rg-action rg-action--primary"
              >
                {pending ? "Saving..." : "Confirm this place"}
              </button>
            </>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="mt-2 text-sm">
          {notice}
        </p>
      )}
    </div>
  );
}
