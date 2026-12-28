"use client";

import { useActionState, useState } from "react";
import {
  updateMonthlyPackagePricing,
  type MonthlyPackageSetting,
} from "@/app/actions/admin-monthly-package-pricing";

function PackagePricingForm({ initial }: { initial: MonthlyPackageSetting }) {
  const [state, action, pending] = useActionState(updateMonthlyPackagePricing, {
    setting: initial,
  });
  const setting = state.setting ?? initial;
  const [price, setPrice] = useState((initial.price_paise / 100).toFixed(2));
  const [duration, setDuration] = useState(String(initial.duration_days));
  const [visits, setVisits] = useState(String(initial.visit_count));
  const [enabled, setEnabled] = useState(initial.enabled);
  return (
    <form action={action} className="border-border rounded-xl border p-4">
      <h3 className="font-semibold">
        {setting.frequency === "monthly_once" ? "Once daily" : "Twice daily"}
      </h3>
      <p className="text-muted-foreground mt-1 text-sm">
        Version {setting.version} · Updated{" "}
        {new Intl.DateTimeFormat("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kolkata",
        }).format(new Date(setting.updated_at))}{" "}
        IST
      </p>
      <input type="hidden" name="frequency" value={setting.frequency} />
      <input type="hidden" name="version" value={setting.version} />
      <fieldset
        disabled={pending}
        className="mt-4 grid gap-4 disabled:opacity-70 sm:grid-cols-3"
      >
        <label className="text-sm font-bold">
          Package price (₹)
          <input
            className="rg-field mt-1"
            name="price"
            type="number"
            min="0.01"
            max="1000000"
            step="0.01"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
          />
        </label>
        <label className="text-sm font-bold">
          Duration (days)
          <input
            className="rg-field mt-1"
            name="duration"
            type="number"
            min="1"
            max="366"
            step="1"
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
            required
          />
        </label>
        <label className="text-sm font-bold">
          Included visits
          <input
            className="rg-field mt-1"
            name="visits"
            type="number"
            min="1"
            max="732"
            step="1"
            value={visits}
            onChange={(event) => setVisits(event.target.value)}
            required
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-bold sm:col-span-3">
          <input
            type="checkbox"
            name="enabled"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="accent-primary size-5"
          />
          Enable package estimates
        </label>
      </fieldset>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="mt-3 text-sm"
        >
          {state.message}
        </p>
      )}
      <button
        disabled={pending}
        className="rg-action rg-action--primary mt-4 disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save package settings"}
      </button>
    </form>
  );
}

export function AdminMonthlyPackagePricing({
  settings,
}: {
  settings: MonthlyPackageSetting[];
}) {
  return (
    <section
      className="rg-card mt-6 max-w-3xl p-6 sm:p-8"
      aria-labelledby="monthly-pricing-title"
    >
      <h2 id="monthly-pricing-title" className="font-serif text-2xl">
        Monthly package pricing
      </h2>
      <p className="text-muted-foreground mt-2 text-sm">
        Prices cover the complete package. Enabling estimates does not enable
        bookings; scheduling is not ready. Non-standard duration or visit counts
        need scheduling support before launch.
      </p>
      <div className="mt-4 grid gap-4">
        {settings.map((setting) => (
          <PackagePricingForm key={setting.frequency} initial={setting} />
        ))}
      </div>
    </section>
  );
}
