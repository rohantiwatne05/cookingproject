"use client";

import { useActionState, useState } from "react";
import { CalendarDays, LoaderCircle, Save } from "lucide-react";
import { updateCookAvailability } from "@/app/actions/cook-portal";
import { cookWeekdays } from "@/lib/validation/cook-application";
import type { Database } from "@/types/database";

type CookProfile = Database["public"]["Tables"]["cook_profiles"]["Row"];

export function CookAvailabilitySettings({
  profile,
}: {
  profile: Pick<
    CookProfile,
    | "service_postal_codes"
    | "available_weekdays"
    | "available_from"
    | "available_to"
    | "evening_available_from"
    | "evening_available_to"
  >;
}) {
  const [state, action, pending] = useActionState(updateCookAvailability, {});
  const [postalCodes, setPostalCodes] = useState(
    profile.service_postal_codes.join(", "),
  );
  const [weekdays, setWeekdays] = useState(profile.available_weekdays);
  const [morningFrom, setMorningFrom] = useState(
    profile.evening_available_from ? profile.available_from.slice(0, 5) : "",
  );
  const [morningTo, setMorningTo] = useState(
    profile.evening_available_from ? profile.available_to.slice(0, 5) : "",
  );
  const [eveningFrom, setEveningFrom] = useState(
    profile.evening_available_from?.slice(0, 5) ?? "",
  );
  const [eveningTo, setEveningTo] = useState(
    profile.evening_available_to?.slice(0, 5) ?? "",
  );

  return (
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      className="rg-card mt-8 max-w-3xl space-y-6 p-5 sm:p-7"
    >
      <div className="flex items-start gap-4">
        <span className="bg-sage-soft text-primary grid size-11 shrink-0 place-items-center rounded-full">
          <CalendarDays size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-serif text-2xl">Service availability</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            Set two windows on your working days, with up to 8 hours in total.
            Confirmed bookings will not change.
          </p>
        </div>
      </div>

      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-primary/20 bg-sage-soft/35"
          }`}
        >
          {state.message}
        </p>
      )}
      {!profile.evening_available_from && state.status !== "success" && (
        <p
          role="status"
          className="border-border bg-muted rounded-xl border px-4 py-3 text-sm"
        >
          Set both windows to be available for new bookings.
        </p>
      )}

      <div>
        <label htmlFor="cook-service-pins" className="text-sm font-bold">
          Service PIN codes
        </label>
        <input
          id="cook-service-pins"
          name="servicePostalCodes"
          required
          value={postalCodes}
          onChange={(event) => setPostalCodes(event.target.value)}
          inputMode="numeric"
          className="rg-field mt-2"
        />
        <p className="text-muted-foreground mt-1 text-sm">
          Separate up to 20 six-digit PIN codes with commas.
        </p>
      </div>

      <fieldset>
        <legend className="font-bold">Working days</legend>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {cookWeekdays.map(({ value, label }) => (
            <label
              key={value}
              className="border-border bg-background flex min-h-12 items-center gap-2 rounded-xl border px-3 py-3 text-sm"
            >
              <input
                type="checkbox"
                name="availableWeekdays"
                value={value}
                checked={weekdays.includes(value)}
                onChange={(event) =>
                  setWeekdays((days) =>
                    event.target.checked
                      ? [...days, value]
                      : days.filter((day) => day !== value),
                  )
                }
                className="accent-primary size-4"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-bold">Morning (6 am to 4 pm)</legend>
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="cook-available-from" className="text-sm font-bold">
              Morning from
            </label>
            <input
              id="cook-available-from"
              name="availableFrom"
              type="time"
              required
              min="06:00"
              max="16:00"
              value={morningFrom}
              onChange={(event) => setMorningFrom(event.target.value)}
              className="rg-field mt-2"
            />
          </div>
          <div>
            <label htmlFor="cook-available-to" className="text-sm font-bold">
              Morning until
            </label>
            <input
              id="cook-available-to"
              name="availableTo"
              type="time"
              required
              min="06:00"
              max="16:00"
              value={morningTo}
              onChange={(event) => setMorningTo(event.target.value)}
              className="rg-field mt-2"
            />
          </div>
        </div>
      </fieldset>
      <fieldset>
        <legend className="font-bold">Evening (4 pm to 9 pm)</legend>
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="cook-evening-from" className="text-sm font-bold">
              Evening from
            </label>
            <input
              id="cook-evening-from"
              name="eveningFrom"
              type="time"
              required
              min="16:00"
              max="21:00"
              value={eveningFrom}
              onChange={(event) => setEveningFrom(event.target.value)}
              className="rg-field mt-2"
            />
          </div>
          <div>
            <label htmlFor="cook-evening-to" className="text-sm font-bold">
              Evening until
            </label>
            <input
              id="cook-evening-to"
              name="eveningTo"
              type="time"
              required
              min="16:00"
              max="21:00"
              value={eveningTo}
              onChange={(event) => setEveningTo(event.target.value)}
              className="rg-field mt-2"
            />
          </div>
        </div>
      </fieldset>
      <p className="text-muted-foreground text-sm">
        Availability times use India Standard Time.
      </p>

      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
        ) : (
          <Save size={17} aria-hidden="true" />
        )}
        {pending ? "Saving…" : "Save availability"}
      </button>
    </form>
  );
}
