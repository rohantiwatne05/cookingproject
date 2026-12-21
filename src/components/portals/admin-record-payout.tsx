"use client";

import { useActionState } from "react";
import { IndianRupee, LoaderCircle } from "lucide-react";
import { recordCookPayout } from "@/app/actions/admin-payout";

export function AdminRecordPayout({
  cooks,
}: {
  cooks: { id: string; display_name: string }[];
}) {
  const [state, action, pending] = useActionState(recordCookPayout, {});

  return (
    <form action={action} className="rg-card mt-6 max-w-xl space-y-5 p-6">
      <span className="bg-sage-soft text-primary grid size-11 place-items-center rounded-full">
        <IndianRupee size={21} aria-hidden="true" />
      </span>
      <div>
        <h2 className="font-serif text-2xl">Record a cook payout</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          This is an offline settlement record; it does not transfer money.
        </p>
      </div>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="bg-muted rounded-xl px-4 py-3 text-sm"
        >
          {state.message}
        </p>
      )}
      <div>
        <label htmlFor="payout-cook" className="text-sm font-bold">
          Cook
        </label>
        <select
          id="payout-cook"
          name="cookId"
          required
          className="rg-field mt-2"
        >
          <option value="">Choose a cook</option>
          {cooks.map((cook) => (
            <option key={cook.id} value={cook.id}>
              {cook.display_name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="payout-amount" className="text-sm font-bold">
            Amount paid
          </label>
          <input
            id="payout-amount"
            name="amount"
            type="number"
            min={0}
            step="0.01"
            required
            className="rg-field mt-2"
          />
        </div>
        <div>
          <label htmlFor="payout-period" className="text-sm font-bold">
            Period
          </label>
          <input
            id="payout-period"
            name="periodLabel"
            required
            placeholder="1–15 Dec 2026"
            className="rg-field mt-2"
          />
        </div>
      </div>
      <div>
        <label htmlFor="payout-reference" className="text-sm font-bold">
          Reference note <span className="font-normal">(optional)</span>
        </label>
        <textarea
          id="payout-reference"
          name="referenceNote"
          rows={3}
          maxLength={500}
          className="rg-field mt-2"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary disabled:opacity-60"
      >
        {pending && <LoaderCircle className="animate-spin" size={17} />}
        {pending ? "Recording…" : "Record payout"}
      </button>
    </form>
  );
}
