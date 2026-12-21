"use client";

import { useActionState } from "react";
import { LoaderCircle, Percent, Save } from "lucide-react";
import {
  updateCookPayoutPercentage,
  type PayoutSettingsState,
} from "@/app/actions/admin-payout";

export function AdminPayoutSettings({
  initialPercentage,
}: {
  initialPercentage: number;
}) {
  const [state, action, pending] = useActionState(updateCookPayoutPercentage, {
    percentage: initialPercentage,
  } satisfies PayoutSettingsState);

  return (
    <form action={action} className="rg-card mt-8 max-w-xl p-6">
      <span className="bg-sun-soft/70 text-warning-foreground grid size-11 place-items-center rounded-full">
        <Percent size={20} aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-serif text-2xl">Cook payout percentage</h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Applied to the launch price of each completed visit. Weekly
        subscriptions are split equally across their selected weekdays.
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

      <label
        htmlFor="cook-payout-percentage"
        className="mt-6 block text-sm font-bold"
      >
        Cook receives
      </label>
      <div className="relative mt-2 max-w-xs">
        <input
          id="cook-payout-percentage"
          name="percentage"
          type="number"
          min={0}
          max={100}
          step="0.5"
          defaultValue={state.percentage ?? initialPercentage}
          required
          className="rg-field pr-12 text-lg font-bold"
        />
        <span className="text-muted-foreground absolute inset-y-0 right-4 flex items-center font-bold">
          %
        </span>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary mt-5 disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
        ) : (
          <Save size={17} aria-hidden="true" />
        )}
        {pending ? "Saving…" : "Save payout setting"}
      </button>
    </form>
  );
}
