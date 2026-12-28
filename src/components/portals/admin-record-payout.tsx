"use client";

import { useActionState, useState } from "react";
import { IndianRupee, LoaderCircle } from "lucide-react";
import { recordCookPayout } from "@/app/actions/admin-payout";

export function AdminRecordPayout({
  cooks,
  visits,
}: {
  cooks: { id: string; display_name: string }[];
  visits: {
    visit_id: string;
    booking_id: string;
    cook_id: string;
    service_date: string;
  }[];
}) {
  const [state, action, pending] = useActionState(recordCookPayout, {});
  const [cookId, setCookId] = useState("");
  const cookVisits = visits.filter((visit) => visit.cook_id === cookId);

  return (
    <form action={action} className="rg-card mt-6 max-w-xl space-y-5 p-6">
      <span className="bg-sage-soft text-primary grid size-11 place-items-center rounded-full">
        <IndianRupee size={21} aria-hidden="true" />
      </span>
      <div>
        <h2 className="font-serif text-2xl">Record a cook payout</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          This is an offline settlement record; it does not transfer money.
          Earlier visits remain blocked until an administrator verifies their
          payment history.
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
          value={cookId}
          onChange={(event) => setCookId(event.target.value)}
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
      {cookId && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold">Completed unpaid visits</legend>
          {cookVisits.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No eligible unpaid visits are available for this cook.
            </p>
          ) : (
            cookVisits.map((visit) => (
              <label
                key={visit.visit_id}
                className="border-border flex min-h-11 items-center gap-3 rounded-xl border p-3 text-sm"
              >
                <input type="checkbox" name="visitIds" value={visit.visit_id} />
                <span className="min-w-0 break-all">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(`${visit.service_date}T00:00:00+05:30`))}
                  {" · Booking "}
                  {visit.booking_id}
                </span>
              </label>
            ))
          )}
        </fieldset>
      )}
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
          Transfer reference or evidence
        </label>
        <textarea
          id="payout-reference"
          name="referenceNote"
          rows={3}
          maxLength={500}
          required
          className="rg-field mt-2"
        />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="transferConfirmed" required className="mt-1" />
        <span>I confirm the transfer was completed and the reference is accurate.</span>
      </label>
      <button
        type="submit"
        disabled={pending || cookVisits.length === 0}
        className="rg-action rg-action--primary disabled:opacity-60"
      >
        {pending && <LoaderCircle className="animate-spin" size={17} />}
        {pending ? "Recording…" : "Record payout"}
      </button>
    </form>
  );
}
