"use client";

import { useActionState, useSyncExternalStore } from "react";
import { updateWorkforceSettings } from "@/app/actions/admin-workforce-settings";
import type { loadWorkforcePlanningSettings } from "@/lib/database/workforce";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function AdminWorkforceSettings({
  settings,
}: {
  settings: Awaited<ReturnType<typeof loadWorkforcePlanningSettings>>;
}) {
  const [state, action, pending] = useActionState(updateWorkforceSettings, {});
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  return (
    <details className="rg-card mt-5 p-5">
      <summary className="cursor-pointer font-semibold">
        Edit planning settings
      </summary>
      <form action={action} className="mt-4 space-y-4">
        <p className="text-muted-foreground text-sm">
          Times use India time. Meal windows cannot overlap and do not restrict
          booking times.
        </p>
        {settings.windows.map((window) => (
          <fieldset key={window.id} className="grid gap-3 sm:grid-cols-2">
            <legend className="font-semibold">{window.label}</legend>
            <label className="text-sm font-bold">
              Start
              <input
                className="rg-field mt-1"
                name={`${window.id}_start`}
                defaultValue={window.start}
                placeholder="06:00"
                required
                pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00"
              />
            </label>
            <label className="text-sm font-bold">
              End
              <input
                className="rg-field mt-1"
                name={`${window.id}_end`}
                defaultValue={window.end}
                placeholder="15:00"
                required
                pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00"
              />
            </label>
          </fieldset>
        ))}
        <label className="block text-sm font-bold">
          Hiring reserve (%)
          <input
            className="rg-field mt-1 max-w-36"
            name="reserve"
            type="number"
            min="0"
            max="99"
            step="1"
            defaultValue={settings.reserve}
            required
          />
        </label>
        {state.message && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className="text-sm"
          >
            {state.message}
          </p>
        )}
        {!online && (
          <p role="status" className="text-sm">
            Reconnect before saving.
          </p>
        )}
        <button
          className="rg-action rg-action--primary disabled:opacity-60"
          disabled={pending || !online}
        >
          {pending ? "Saving…" : "Save planning settings"}
        </button>
      </form>
    </details>
  );
}
