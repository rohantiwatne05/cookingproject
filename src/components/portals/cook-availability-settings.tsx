"use client";

import { useActionState } from "react";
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
  >;
}) {
  const [state, action, pending] = useActionState(updateCookAvailability, {});

  return (
    <form
      action={action}
      className="rg-card mt-8 max-w-3xl space-y-6 p-5 sm:p-7"
    >
      <div className="flex items-start gap-4">
        <span className="bg-sage-soft text-primary grid size-11 shrink-0 place-items-center rounded-full">
          <CalendarDays size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-serif text-2xl">Service availability</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            Changes are checked against your confirmed bookings before saving.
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

      <div>
        <label htmlFor="cook-service-pins" className="text-sm font-bold">
          Service PIN codes
        </label>
        <input
          id="cook-service-pins"
          name="servicePostalCodes"
          required
          defaultValue={profile.service_postal_codes.join(", ")}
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
                defaultChecked={profile.available_weekdays.includes(value)}
                className="accent-primary size-4"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="cook-available-from" className="text-sm font-bold">
            Available from
          </label>
          <input
            id="cook-available-from"
            name="availableFrom"
            type="time"
            required
            defaultValue={profile.available_from.slice(0, 5)}
            className="rg-field mt-2"
          />
        </div>
        <div>
          <label htmlFor="cook-available-to" className="text-sm font-bold">
            Available until
          </label>
          <input
            id="cook-available-to"
            name="availableTo"
            type="time"
            required
            defaultValue={profile.available_to.slice(0, 5)}
            className="rg-field mt-2"
          />
        </div>
      </div>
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
