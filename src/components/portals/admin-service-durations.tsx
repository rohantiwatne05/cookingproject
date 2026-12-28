"use client";

import { useActionState, useState } from "react";
import { updateServiceDurations } from "@/app/actions/admin-service-durations";
import { WorkforceOfflineNotice } from "@/components/portals/workforce-offline-notice";

export function AdminServiceDurations({
  options,
}: {
  options: { minutes: number; enabled: boolean }[];
}) {
  const [state, action, pending] = useActionState(updateServiceDurations, {});
  const [enabled, setEnabled] = useState(() =>
    options.filter((option) => option.enabled).map((option) => option.minutes),
  );
  return (
    <form action={action} className="rg-card mt-6 max-w-3xl p-6 sm:p-8">
      <h2 className="font-serif text-2xl">Optional service durations</h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Enable additional choices for new bookings. The usual group-size
        durations remain available, and existing bookings do not change.
      </p>
      <fieldset disabled={pending} className="mt-4 space-y-2">
        <legend className="text-sm font-bold">Customer options</legend>
        {options.map((option) => (
          <label
            key={option.minutes}
            className="flex min-h-11 items-center gap-3"
          >
            <input
              type="checkbox"
              name="duration"
              value={option.minutes}
              checked={enabled.includes(option.minutes)}
              onChange={(event) => {
                const checked = event.target.checked;
                setEnabled((current) =>
                  checked
                    ? [...current, option.minutes]
                    : current.filter((minutes) => minutes !== option.minutes),
                );
              }}
              className="accent-primary size-5"
            />
            <span>{option.minutes} minutes</span>
          </label>
        ))}
      </fieldset>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="mt-3 text-sm"
        >
          {state.message}
        </p>
      )}
      <WorkforceOfflineNotice />
      <button
        className="rg-action rg-action--primary mt-5 disabled:opacity-60"
        disabled={pending}
      >
        {pending ? "Saving…" : "Save duration options"}
      </button>
    </form>
  );
}
