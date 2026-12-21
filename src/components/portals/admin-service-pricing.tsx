"use client";

import { useActionState } from "react";
import { IndianRupee, LoaderCircle, Save } from "lucide-react";
import {
  updateServiceBasePrices,
  type ServicePricingSettingsState,
} from "@/app/actions/admin-pricing";
import type { ServiceBasePrices } from "@/lib/pricing";

const priceFields = [
  { key: "oneTime", label: "One-time visit" },
  { key: "weekly", label: "Weekly plan" },
  { key: "monthly", label: "Monthly plan" },
] as const;

export function AdminServicePricing({
  initialPrices,
}: {
  initialPrices: ServiceBasePrices;
}) {
  const [state, action, pending] = useActionState(updateServiceBasePrices, {
    prices: initialPrices,
  } satisfies ServicePricingSettingsState);
  const prices = state.prices ?? initialPrices;

  return (
    <form
      key={`${prices.oneTime}-${prices.weekly}-${prices.monthly}`}
      action={action}
      className="rg-card mt-6 max-w-3xl p-6 sm:p-8"
    >
      <span className="bg-sun-soft/70 text-warning-foreground grid size-11 place-items-center rounded-full">
        <IndianRupee size={20} aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-serif text-2xl">60-minute launch base prices</h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Set the customer-facing launch price for each plan. Longer sessions
        scale with cooking time; the crossed-out comparison prices stay
        unchanged.
      </p>

      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-primary/20 bg-sage-soft/35"
          }`}
        >
          {state.message}
        </p>
      )}

      <div className="mt-6 grid gap-5 sm:grid-cols-3">
        {priceFields.map(({ key, label }) => (
          <div key={key}>
            <label
              htmlFor={`service-price-${key}`}
              className="block text-sm font-bold"
            >
              {label}
            </label>
            <div className="relative mt-2">
              <span className="text-muted-foreground absolute inset-y-0 left-4 flex items-center font-semibold">
                ₹
              </span>
              <input
                id={`service-price-${key}`}
                name={key}
                type="number"
                min={1}
                max={1_000_000}
                step={1}
                defaultValue={prices[key]}
                required
                inputMode="numeric"
                className="rg-field pl-9 font-bold"
              />
            </div>
          </div>
        ))}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary mt-6 disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
        ) : (
          <Save size={17} aria-hidden="true" />
        )}
        {pending ? "Saving prices…" : "Save base prices"}
      </button>
    </form>
  );
}
