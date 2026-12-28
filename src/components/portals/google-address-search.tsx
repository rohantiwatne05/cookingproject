"use client";

import { useEffect, useRef, useState } from "react";
import {
  loadGoogleMaps,
  type PlaceSelectEvent,
} from "@/lib/google-maps-browser";

export function GoogleAddressSearch({ browserKey }: { browserKey: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedAddress, setSelectedAddress] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !searchRef.current) return;
    const container = searchRef.current;
    let active = true;
    let selectionVersion = 0;
    setLoading(true);
    setError("");

    async function initialize() {
      try {
        const maps = await loadGoogleMaps(browserKey);
        const { PlaceAutocompleteElement } = await maps.importLibrary("places");
        if (!active) return;

        const autocomplete = new PlaceAutocompleteElement();
        autocomplete.placeholder = "Search for an address";
        autocomplete.includedRegionCodes = ["in"];
        autocomplete.setAttribute(
          "aria-label",
          "Search Google Maps for an address",
        );
        autocomplete.addEventListener("input", () => {
          selectionVersion += 1;
          setLoading(false);
          setSelectedAddress("");
          setError("");
        });
        autocomplete.addEventListener("gmp-error", () => {
          selectionVersion += 1;
          setLoading(false);
          setSelectedAddress("");
          setError("Google Maps search is unavailable. Try again later.");
        });
        autocomplete.addEventListener("gmp-select", (event) => {
          const version = ++selectionVersion;
          setSelectedAddress("");
          setError("");
          setLoading(true);
          const place = (event as PlaceSelectEvent).placePrediction.toPlace();
          void place
            .fetchFields({ fields: ["formattedAddress"] })
            .then(() => {
              if (!active || version !== selectionVersion) return;
              if (!place.formattedAddress) {
                setError("This place has no address. Try another search.");
                return;
              }
              setSelectedAddress(place.formattedAddress);
            })
            .catch(() => {
              if (active && version === selectionVersion) {
                setError("Could not load this address. Select it again.");
              }
            })
            .finally(() => {
              if (active && version === selectionVersion) setLoading(false);
            });
        });
        container.replaceChildren(autocomplete);
        setLoading(false);
      } catch {
        if (active) {
          setLoading(false);
          setError("Google Maps search is unavailable. Close and try again.");
        }
      }
    }

    void initialize();
    return () => {
      active = false;
      container.replaceChildren();
    };
  }, [open, browserKey]);

  return (
    <div className="space-y-2">
      {browserKey ? (
        <button
          type="button"
          className="rg-action rg-action--secondary"
          onClick={() => {
            setOpen(!open);
            setSelectedAddress("");
            setError("");
          }}
        >
          {open ? "Close Google Maps search" : "Search Google Maps"}
        </button>
      ) : (
        <p className="text-muted-foreground text-sm">
          Google Maps search is unavailable. You can enter your address below.
        </p>
      )}
      {open && (
        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">
            Google receives your search. Use the result as a reference, then
            enter your full address below.
          </p>
          <div ref={searchRef} />
          {loading && (
            <p role="status" className="text-muted-foreground text-sm">
              Loading Google Maps...
            </p>
          )}
          {selectedAddress && (
            <div
              role="status"
              className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3 text-sm text-[#3c4043]"
            >
              <p>{selectedAddress}</p>
              <p
                translate="no"
                className="notranslate mt-1 text-[14px] font-normal whitespace-nowrap text-[#5e5e5e]"
              >
                Google Maps
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-800">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
