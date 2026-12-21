"use client";

import { useActionState } from "react";
import { LoaderCircle, Save } from "lucide-react";
import { updateCookSupportRequest } from "@/app/actions/admin-support";

type SupportRequest = {
  id: string;
  status: string;
  admin_note: string | null;
};

export function AdminSupportRequestForm({
  request,
}: {
  request: SupportRequest;
}) {
  const [state, action, pending] = useActionState(updateCookSupportRequest, {});

  return (
    <form action={action} className="border-border mt-5 border-t pt-5">
      <input type="hidden" name="requestId" value={request.id} />
      <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
        <div>
          <label htmlFor={`status-${request.id}`} className="text-sm font-bold">
            Status
          </label>
          <select
            id={`status-${request.id}`}
            name="status"
            defaultValue={request.status}
            className="rg-field mt-2"
          >
            <option value="open">Open</option>
            <option value="in_review">In review</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
        <div>
          <label htmlFor={`note-${request.id}`} className="text-sm font-bold">
            Reply to cook
          </label>
          <textarea
            id={`note-${request.id}`}
            name="adminNote"
            rows={3}
            maxLength={1000}
            defaultValue={request.admin_note ?? ""}
            className="rg-field mt-2 resize-y"
          />
        </div>
      </div>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-3 text-sm ${
            state.status === "error" ? "text-red-800" : "text-muted-foreground"
          }`}
        >
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary mt-4 text-sm disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="animate-spin" size={16} aria-hidden="true" />
        ) : (
          <Save size={16} aria-hidden="true" />
        )}
        {pending ? "Saving…" : "Save update"}
      </button>
    </form>
  );
}
