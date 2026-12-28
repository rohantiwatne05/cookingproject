"use client";

import { useActionState } from "react";
import { reassignOccurrence } from "@/app/actions/admin-occurrence";

export function AdminOccurrenceReassignment({
  bookingId,
  cooks,
  serviceDate,
}: {
  bookingId: string;
  cooks: { id: string; display_name: string }[];
  serviceDate?: string;
}) {
  const [state, action, pending] = useActionState(reassignOccurrence, {});
  const id = `occurrence-${bookingId}-${serviceDate ?? "series"}`;
  return (
    <details className="border-border mt-5 border-t pt-4">
      <summary className="text-primary cursor-pointer font-semibold">
        Reassign one visit
      </summary>
      <form action={action} className="mt-4 grid gap-4">
        <input type="hidden" name="bookingId" value={bookingId} />
        <p className="text-muted-foreground text-sm">
          Only the selected visit changes. The replacement must be eligible and
          available, including travel.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-date`} className="text-sm font-bold">
              Visit date
            </label>
            <input
              id={`${id}-date`}
              name="serviceDate"
              type="date"
              defaultValue={serviceDate}
              required
              className="rg-field mt-2"
            />
          </div>
          <div>
            <label htmlFor={`${id}-cook`} className="text-sm font-bold">
              Replacement cook
            </label>
            <select
              id={`${id}-cook`}
              name="cookId"
              required
              defaultValue=""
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
        </div>
        <div>
          <label htmlFor={`${id}-reason`} className="text-sm font-bold">
            Reason
          </label>
          <textarea
            id={`${id}-reason`}
            name="reason"
            required
            maxLength={500}
            rows={2}
            className="rg-field mt-2"
          />
        </div>
        {state.message && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className="text-sm"
          >
            {state.message}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || cooks.length === 0}
          className="rg-action rg-action--secondary justify-self-start"
        >
          {pending ? "Reassigning…" : "Reassign visit"}
        </button>
      </form>
    </details>
  );
}
