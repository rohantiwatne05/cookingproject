"use client";

import { useActionState } from "react";
import { reconcileHistoricalVisit } from "@/app/actions/admin-payout";

type Visit = {
  visit_id: string;
  booking_id: string;
  cook_id: string;
  service_date: string;
};

function Review({ visit, cook }: { visit: Visit; cook: string }) {
  const [state, action, pending] = useActionState(reconcileHistoricalVisit, {});
  const prefix = `reconcile-${visit.visit_id}`;
  return (
    <form
      action={action}
      className="border-border space-y-3 rounded-xl border p-4"
    >
      <input type="hidden" name="visitId" value={visit.visit_id} />
      <p className="font-semibold break-words">
        {cook} · {visit.service_date} · Booking {visit.booking_id}
      </p>
      <label htmlFor={`${prefix}-decision`} className="block text-sm font-bold">
        Decision
      </label>
      <select
        id={`${prefix}-decision`}
        name="decision"
        required
        defaultValue=""
        className="rg-field"
      >
        <option value="">Choose after reviewing payment records</option>
        <option value="verified_unpaid">
          Verified unpaid — allow future payout
        </option>
        <option value="verified_paid">
          Verified already paid — keep blocked
        </option>
      </select>
      <label htmlFor={`${prefix}-evidence`} className="block text-sm font-bold">
        Evidence reference and review notes
      </label>
      <textarea
        id={`${prefix}-evidence`}
        name="evidence"
        required
        minLength={10}
        maxLength={500}
        className="rg-field"
      />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="attested" required className="mt-1" />
        <span>I reviewed the payment records and verified this decision.</span>
      </label>
      {state.message && (
        <p role={state.status === "error" ? "alert" : "status"}>
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--secondary"
      >
        {pending ? "Recording…" : "Record review"}
      </button>
    </form>
  );
}

export function AdminHistoricalReconciliation({
  visits,
  cooks,
}: {
  visits: Visit[];
  cooks: { id: string; display_name: string }[];
}) {
  return (
    <section className="rg-card mt-6 space-y-4 p-6">
      <h2 className="font-serif text-2xl">Review earlier visits</h2>
      <p className="text-muted-foreground text-sm">
        Unlinked visits are not assumed unpaid. Check existing payments before
        recording an irreversible decision.
      </p>
      {visits.length === 0 ? (
        <p>No earlier visits need review on this page.</p>
      ) : (
        visits.map((visit) => (
          <Review
            key={visit.visit_id}
            visit={visit}
            cook={
              cooks.find((cook) => cook.id === visit.cook_id)?.display_name ??
              "Cook unavailable"
            }
          />
        ))
      )}
    </section>
  );
}
