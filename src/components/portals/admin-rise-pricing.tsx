"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { LoaderCircle, Save } from "lucide-react";
import { updateRiseHourlyRate } from "@/app/actions/admin-pricing";
import { risePlans, type RiseHourlyRates } from "@/lib/rise-pricing";

function subscribeToConnection(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function RateForm({
  plan,
  initialRate,
  online,
}: {
  plan: (typeof risePlans)[number];
  initialRate: number | null;
  online: boolean;
}) {
  const [value, setValue] = useState(initialRate?.toString() ?? "");
  const [state, action, pending] = useActionState(updateRiseHourlyRate, {});
  const message =
    state.status === "success" && value !== state.rate?.toString()
      ? null
      : state.message;
  const messageId = `rise-rate-${plan.id}-message`;

  return (
    <form action={action} className="border-border border-t py-4">
      <input type="hidden" name="plan" value={plan.id} />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
        <div>
          <label htmlFor={`rise-rate-${plan.id}`} className="text-sm font-bold">
            {plan.label}
          </label>
          <p className="text-muted-foreground mt-1 text-sm">
            {initialRate === null && state.rate === undefined
              ? "Rate not set"
              : "Rate per cooking hour"}
          </p>
        </div>
        <div className="relative">
          <span className="text-muted-foreground absolute inset-y-0 left-4 flex items-center font-semibold">
            ₹
          </span>
          <input
            id={`rise-rate-${plan.id}`}
            name="rate"
            type="number"
            min={1}
            max={1_000_000}
            step={1}
            inputMode="numeric"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={pending}
            required
            aria-describedby={message ? messageId : undefined}
            className="rg-field pl-9 font-bold"
          />
        </div>
        <button
          type="submit"
          disabled={pending || !online}
          aria-label={`Save hourly rate for ${plan.label}`}
          className="rg-action rg-action--secondary disabled:opacity-60"
        >
          {pending ? (
            <LoaderCircle
              className="animate-spin"
              size={16}
              aria-hidden="true"
            />
          ) : (
            <Save size={16} aria-hidden="true" />
          )}
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      {message && (
        <p
          id={messageId}
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-2 text-sm ${
            state.status === "error" ? "text-red-800" : "text-muted-foreground"
          }`}
        >
          {message}
        </p>
      )}
    </form>
  );
}

export function AdminRisePricing({ rates }: { rates: RiseHourlyRates }) {
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );

  return (
    <section className="rg-card mt-6 max-w-3xl p-6 sm:p-8">
      <h2 className="font-serif text-2xl">RISE hourly rates</h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Set a cooking-hour rate for each new plan. Travel and buffer time are
        excluded from the customer price. RISE booking is not active yet; these
        rates do not change current bookings or existing prices.
      </p>
      {!online && (
        <p role="alert" className="mt-4 text-sm text-red-800">
          You’re offline. Reconnect before saving an hourly rate.
        </p>
      )}
      <div className="mt-5">
        {risePlans.map((plan) => (
          <RateForm
            key={plan.id}
            plan={plan}
            initialRate={rates[plan.id]}
            online={online}
          />
        ))}
      </div>
    </section>
  );
}
