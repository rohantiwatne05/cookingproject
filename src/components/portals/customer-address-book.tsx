"use client";

import { useActionState, useState } from "react";
import { LoaderCircle, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { z } from "zod";
import {
  addCustomerAddress,
  editCustomerAddress,
  makeCustomerAddressDefault,
  removeCustomerAddress,
  type CustomerAddressActionState,
} from "@/app/actions/customer-addresses";
import type { CustomerAddress } from "@/lib/database/customer-addresses";
import { addressSuggestionSchema } from "@/lib/geocoding/google";
import type { CustomerAddressField } from "@/lib/validation/customer-address";
import type { ServiceArea } from "@/lib/validation/service-area";
import { GoogleAddressSearch } from "@/components/portals/google-address-search";

const initialState: CustomerAddressActionState = {};
const reverseGeocodeResponseSchema = z.object({
  data: addressSuggestionSchema,
});
const reverseGeocodeErrorSchema = z.object({ error: z.string() });
const emptyValues: AddressFormValues = {
  label: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  state: "",
  postalCode: "",
  serviceAreaId: "",
};

const fields: {
  name: Exclude<CustomerAddressField, "serviceAreaId">;
  label: string;
  required: boolean;
  maxLength: number;
  autoComplete?: string;
  inputMode?: "numeric";
  wide?: boolean;
}[] = [
  { name: "label", label: "Address label", required: true, maxLength: 40 },
  {
    name: "addressLine1",
    label: "House, flat, or building",
    required: true,
    maxLength: 200,
    autoComplete: "address-line1",
    wide: true,
  },
  {
    name: "addressLine2",
    label: "Street or area",
    required: false,
    maxLength: 200,
    autoComplete: "address-line2",
    wide: true,
  },
  {
    name: "landmark",
    label: "Landmark",
    required: false,
    maxLength: 100,
    wide: true,
  },
  {
    name: "city",
    label: "City",
    required: true,
    maxLength: 100,
    autoComplete: "address-level2",
  },
  {
    name: "state",
    label: "State",
    required: true,
    maxLength: 100,
    autoComplete: "address-level1",
  },
  {
    name: "postalCode",
    label: "PIN code",
    required: true,
    maxLength: 6,
    autoComplete: "postal-code",
    inputMode: "numeric",
  },
];

type AddressFormValues = Record<CustomerAddressField, string>;

function geolocationErrorMessage(error: GeolocationPositionError) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Location permission was denied. Allow access in your browser or enter the address manually.";
    case error.POSITION_UNAVAILABLE:
      return "Your location is unavailable right now. You can enter the address manually.";
    case error.TIMEOUT:
      return "Finding your location took too long. Please try again or enter it manually.";
    default:
      return "We couldn't access your location. You can enter the address manually.";
  }
}

function valuesFromAddress(address: CustomerAddress): AddressFormValues {
  return {
    label: address.label,
    addressLine1: address.address_line_1,
    addressLine2: address.address_line_2 ?? "",
    landmark: address.landmark ?? "",
    city: address.city,
    state: address.state,
    postalCode: address.postal_code,
    serviceAreaId: address.service_area_id ?? "",
  };
}

function ActionMessage({ state }: { state: CustomerAddressActionState }) {
  if (!state.message) {
    return null;
  }

  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${
        state.status === "error"
          ? "border-red-300 bg-red-50 text-red-900"
          : "border-primary/30 bg-card text-foreground"
      }`}
    >
      {state.message}
    </p>
  );
}

function AddressForm({
  address,
  browserKey,
  localities,
}: {
  address?: CustomerAddress;
  browserKey: string;
  localities: ServiceArea[];
}) {
  const [values, setValues] = useState(
    address ? valuesFromAddress(address) : emptyValues,
  );
  const [searchVersion, setSearchVersion] = useState(0);
  const serverAction = address
    ? editCustomerAddress.bind(null, address.id)
    : addCustomerAddress;
  const [state, action, pending] = useActionState(
    async (previousState: CustomerAddressActionState, formData: FormData) => {
      const result = await serverAction(previousState, formData);
      if (result.status === "success") {
        setSearchVersion((version) => version + 1);
      }
      if (!address && result.status === "success") {
        setValues(emptyValues);
      }
      return result;
    },
    initialState,
  );
  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const formId = address ? `address-${address.id}` : "new-address";
  const matchingLocalities = localities.filter(
    (locality) =>
      locality.postal_codes.includes(values.postalCode.trim()) &&
      locality.city.toLowerCase() === values.city.trim().toLowerCase() &&
      locality.state.toLowerCase() === values.state.trim().toLowerCase(),
  );
  const localityError = state.fieldErrors?.serviceAreaId?.[0];

  async function fillAddressFromLocation(latitude: number, longitude: number) {
    try {
      let response: Response;
      try {
        response = await fetch("/api/geocode/reverse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude, longitude }),
          signal: AbortSignal.timeout(15_000),
        });
      } catch (error) {
        if (
          error instanceof TypeError ||
          (error instanceof Error &&
            (error.name === "AbortError" || error.name === "TimeoutError"))
        ) {
          setLocationNotice({
            status: "error",
            message: "Location lookup is unavailable. Please try again.",
          });
          return;
        }
        throw error;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch (error) {
        if (error instanceof SyntaxError || error instanceof TypeError) {
          setLocationNotice({
            status: "error",
            message: "Location lookup returned an invalid response.",
          });
          return;
        }
        throw error;
      }

      if (!response.ok) {
        const errorResult = reverseGeocodeErrorSchema.safeParse(payload);
        setLocationNotice({
          status: "error",
          message: errorResult.success
            ? errorResult.data.error
            : "Google Maps couldn't identify an address. You can enter it manually.",
        });
        return;
      }

      const result = reverseGeocodeResponseSchema.safeParse(payload);
      if (!result.success) {
        setLocationNotice({
          status: "error",
          message: "Location lookup returned an invalid address.",
        });
        return;
      }

      setValues((current) => ({
        ...current,
        addressLine1: result.data.data.addressLine1 || current.addressLine1,
        addressLine2: result.data.data.addressLine2 || current.addressLine2,
        city: result.data.data.city || current.city,
        state: result.data.data.state || current.state,
        postalCode: result.data.data.postalCode || current.postalCode,
      }));
      setLocationNotice({
        status: "success",
        message:
          "Google Maps suggestion found. Review it and fill in anything missing.",
      });
    } finally {
      setIsLocating(false);
    }
  }

  function useCurrentLocation() {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice({
        status: "error",
        message:
          "Location isn't supported by this browser. You can enter the address manually.",
      });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        void fillAddressFromLocation(coords.latitude, coords.longitude);
      },
      (error) => {
        setIsLocating(false);
        setLocationNotice({
          status: "error",
          message: geolocationErrorMessage(error),
        });
      },
      { enableHighAccuracy: false, maximumAge: 30_000, timeout: 12_000 },
    );
  }

  return (
    <form action={action} aria-busy={pending} className="mt-5 space-y-5">
      <ActionMessage state={state} />
      <GoogleAddressSearch key={searchVersion} browserKey={browserKey} />
      <div className="space-y-2">
        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={pending || isLocating}
          className="border-primary text-primary hover:bg-muted focus-visible:outline-primary/50 inline-flex items-center justify-center gap-2 rounded-full border px-5 py-3 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          {isLocating ? (
            <>
              Finding your address
              <LoaderCircle
                size={18}
                aria-hidden="true"
                className="animate-spin"
              />
            </>
          ) : (
            <>
              Use current location
              <MapPin size={18} aria-hidden="true" />
            </>
          )}
        </button>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Your coordinates are sent to Google Maps to suggest an address. Review
          and edit the details before saving.
        </p>
        {locationNotice && (
          <p
            role={locationNotice.status === "error" ? "alert" : "status"}
            className={`text-sm leading-relaxed ${
              locationNotice.status === "error"
                ? "text-red-800"
                : "rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3 text-[#3c4043]"
            }`}
          >
            {locationNotice.message}
            {locationNotice.status === "success" && (
              <span
                translate="no"
                className="notranslate ml-2 inline-block text-[14px] font-normal whitespace-nowrap text-[#5e5e5e]"
              >
                Google Maps
              </span>
            )}
          </p>
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map((field) => {
          const fieldId = `${formId}-${field.name}`;
          const error = state.fieldErrors?.[field.name]?.[0];

          return (
            <div
              key={field.name}
              className={field.wide ? "sm:col-span-2" : undefined}
            >
              <label htmlFor={fieldId} className="text-sm font-bold">
                {field.label}
                {!field.required && (
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    (optional)
                  </span>
                )}
              </label>
              <input
                id={fieldId}
                name={field.name}
                type="text"
                value={values[field.name]}
                required={field.required}
                maxLength={field.maxLength}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                pattern={field.name === "postalCode" ? "[0-9]{6}" : undefined}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${fieldId}-error` : undefined}
                className="rg-field mt-2 text-sm"
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [field.name]: event.target.value,
                  }))
                }
              />
              {error && (
                <p
                  id={`${fieldId}-error`}
                  className="mt-1 text-sm text-red-800"
                >
                  {error}
                </p>
              )}
            </div>
          );
        })}
        <div className="sm:col-span-2">
          <label
            htmlFor={`${formId}-serviceAreaId`}
            className="text-sm font-bold"
          >
            Locality
          </label>
          <select
            id={`${formId}-serviceAreaId`}
            name="serviceAreaId"
            value={values.serviceAreaId}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                serviceAreaId: event.target.value,
              }))
            }
            aria-invalid={Boolean(localityError)}
            aria-describedby={`${formId}-locality-help${localityError ? ` ${formId}-locality-error` : ""}`}
            className="rg-field mt-2 text-sm"
          >
            <option value="">Choose a locality</option>
            {values.serviceAreaId &&
              !matchingLocalities.some(
                (area) => area.id === values.serviceAreaId,
              ) && (
                <option value={values.serviceAreaId} disabled>
                  Previously selected locality no longer matches
                </option>
              )}
            {matchingLocalities.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
          <p
            id={`${formId}-locality-help`}
            className="text-muted-foreground mt-1 text-sm"
          >
            {matchingLocalities.length
              ? "Choose a locality before booking. You can save the address without one."
              : "Enter your city, state and PIN to see matching localities. You can still save this address."}
          </p>
          {localityError && (
            <p
              id={`${formId}-locality-error`}
              className="mt-1 text-sm text-red-800"
            >
              {localityError}
            </p>
          )}
        </div>
      </div>
      {!address && (
        <p className="text-muted-foreground text-sm leading-relaxed">
          Saving an address does not confirm booking availability.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary"
      >
        {pending ? (
          <>
            Saving address
            <LoaderCircle
              size={18}
              aria-hidden="true"
              className="animate-spin"
            />
          </>
        ) : address ? (
          <>
            Save changes
            <Pencil size={18} aria-hidden="true" />
          </>
        ) : (
          <>
            Add address
            <Plus size={18} aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}

function AddressCard({
  address,
  browserKey,
  localities,
}: {
  address: CustomerAddress;
  browserKey: string;
  localities: ServiceArea[];
}) {
  const [defaultState, defaultAction, defaultPending] = useActionState(
    makeCustomerAddressDefault.bind(null, address.id),
    initialState,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    removeCustomerAddress.bind(null, address.id),
    initialState,
  );

  return (
    <li>
      <article
        aria-labelledby={`address-title-${address.id}`}
        className="border-border bg-background rounded-2xl border p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h3
                id={`address-title-${address.id}`}
                className="text-lg font-bold"
              >
                {address.label}
              </h3>
              {address.is_default && (
                <span className="bg-muted text-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold">
                  <Star size={13} aria-hidden="true" />
                  Default
                </span>
              )}
            </div>
            <div className="text-muted-foreground mt-3 space-y-1 text-sm leading-relaxed">
              <p>{address.address_line_1}</p>
              {address.address_line_2 && <p>{address.address_line_2}</p>}
              {address.landmark && <p>Near {address.landmark}</p>}
              <p>
                {address.city}, {address.state} {address.postal_code}
              </p>
              <p>
                {localities.find((area) => area.id === address.service_area_id)
                  ?.name ?? "Choose an active locality before booking"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3">
            {!address.is_default && (
              <form action={defaultAction} aria-busy={defaultPending}>
                <button
                  type="submit"
                  disabled={defaultPending}
                  className="text-primary hover:text-foreground text-sm font-bold underline underline-offset-4 disabled:cursor-wait disabled:opacity-70"
                >
                  {defaultPending ? "Updating…" : "Make default"}
                </button>
              </form>
            )}
            <details>
              <summary className="text-primary hover:text-foreground min-h-11 cursor-pointer items-center py-2 text-sm font-bold underline underline-offset-4">
                Edit
              </summary>
              <AddressForm
                address={address}
                browserKey={browserKey}
                localities={localities}
              />
            </details>
            <form
              action={deleteAction}
              aria-busy={deletePending}
              onSubmit={(event) => {
                if (!window.confirm(`Delete "${address.label}"?`)) {
                  event.preventDefault();
                }
              }}
            >
              <button
                type="submit"
                disabled={deletePending}
                className="text-muted-foreground inline-flex items-center gap-1 text-sm font-bold hover:text-red-800 disabled:cursor-wait disabled:opacity-70"
              >
                <Trash2 size={15} aria-hidden="true" />
                {deletePending ? "Deleting" : "Delete"}
              </button>
            </form>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <ActionMessage state={defaultState} />
          <ActionMessage state={deleteState} />
        </div>
      </article>
    </li>
  );
}

export function CustomerAddressBook({
  addresses,
  browserKey,
  localities,
}: {
  addresses: CustomerAddress[];
  browserKey: string;
  localities: ServiceArea[];
}) {
  return (
    <div className="mt-8 max-w-3xl space-y-10">
      <section aria-labelledby="saved-addresses-heading">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="saved-addresses-heading" className="font-serif text-2xl">
            Saved addresses
          </h2>
          {addresses.length > 0 && (
            <span className="text-muted-foreground text-sm">
              {addresses.length}{" "}
              {addresses.length === 1 ? "address" : "addresses"}
            </span>
          )}
        </div>
        {addresses.length === 0 ? (
          <p className="text-muted-foreground mt-3 leading-relaxed">
            No saved addresses yet. Add one below to get started.
          </p>
        ) : (
          <ul className="mt-5 space-y-4">
            {addresses.map((address) => (
              <AddressCard
                key={address.id}
                address={address}
                browserKey={browserKey}
                localities={localities}
              />
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="add-address-heading"
        className="border-border bg-background rounded-2xl border p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="bg-muted text-primary grid size-10 shrink-0 place-items-center rounded-full">
            <Plus size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="add-address-heading" className="font-serif text-2xl">
              Add another address
            </h2>
            <p className="text-muted-foreground mt-1 leading-relaxed">
              Save a home or workplace for future cooking visits.
            </p>
          </div>
        </div>
        <AddressForm browserKey={browserKey} localities={localities} />
      </section>
    </div>
  );
}
