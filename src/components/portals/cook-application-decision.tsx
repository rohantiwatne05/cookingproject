"use client";

import { useActionState } from "react";
import {
  decideCookApplication,
  type CookApplicationDecisionState,
} from "@/app/actions/admin-cook-applications";

const initialState: CookApplicationDecisionState = {};

export function CookApplicationDecision({
  userId,
  contactVerified,
}: {
  userId: string;
  contactVerified: boolean;
}) {
  const [state, action, pending] = useActionState(
    decideCookApplication,
    initialState,
  );

  return (
    <form action={action} aria-busy={pending} className="mt-6 space-y-3">
      <input type="hidden" name="userId" value={userId} />
      {state.message && (
        <p
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {state.message}
        </p>
      )}
      {!contactVerified && (
        <p className="text-muted-foreground text-sm">
          The cook must confirm their phone or email before approval is
          available.
        </p>
      )}
      <div>
        <label
          htmlFor={`rejection-reason-${userId}`}
          className="text-sm font-semibold"
        >
          Note for the cook if rejecting{" "}
          <span className="font-normal">(optional)</span>
        </label>
        <textarea
          id={`rejection-reason-${userId}`}
          name="rejectionReason"
          rows={2}
          maxLength={500}
          className="rg-field mt-2 text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending || !contactVerified}
          className="rg-action rg-action--primary text-sm"
        >
          Approve cook
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
          className="border-border bg-background hover:bg-muted focus-visible:outline-primary/50 rounded-full border px-5 py-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          Reject application
        </button>
      </div>
    </form>
  );
}
