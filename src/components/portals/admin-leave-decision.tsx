"use client";

import { useActionState } from "react";
import { reviewCookLeave } from "@/app/actions/cook-leave";

export function AdminLeaveDecision({ id }: { id: string }) {
  const [state, action, pending] = useActionState(reviewCookLeave, {});
  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`leave-note-${id}`} className="block text-sm font-bold">
        Review note (optional)
      </label>
      <textarea
        id={`leave-note-${id}`}
        name="note"
        maxLength={500}
        className="rg-field"
      />
      {state.message && (
        <p role={state.status === "error" ? "alert" : "status"}>
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          name="decision"
          value="approved"
          disabled={pending}
          className="rg-action rg-action--primary"
        >
          {pending ? "Saving…" : "Approve"}
        </button>
        <button
          name="decision"
          value="rejected"
          disabled={pending}
          className="rg-action"
        >
          Reject
        </button>
      </div>
    </form>
  );
}
