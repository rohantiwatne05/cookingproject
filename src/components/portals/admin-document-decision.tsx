"use client";

import { useActionState } from "react";
import {
  deleteCookDocument,
  reviewCookDocument,
} from "@/app/actions/cook-documents";

export function AdminDocumentDecision({ documentId }: { documentId: string }) {
  const [state, action, pending] = useActionState(reviewCookDocument, {});
  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="documentId" value={documentId} />
      <label htmlFor={`note-${documentId}`} className="block text-sm font-bold">
        Review note (optional)
      </label>
      <textarea
        id={`note-${documentId}`}
        name="note"
        maxLength={500}
        className="rg-field"
      />
      <label
        htmlFor={`expiry-${documentId}`}
        className="block text-sm font-bold"
      >
        Expiry date when approving (optional)
      </label>
      <input
        id={`expiry-${documentId}`}
        name="expiresOn"
        type="date"
        className="rg-field"
      />
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="text-sm"
        >
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="rg-action rg-action--primary"
          name="decision"
          value="approved"
          disabled={pending}
        >
          Approve
        </button>
        <button
          className="rg-action"
          name="decision"
          value="rejected"
          disabled={pending}
        >
          Reject
        </button>
        <button
          className="rg-action"
          name="decision"
          value="resubmit"
          disabled={pending}
        >
          Request resubmission
        </button>
      </div>
    </form>
  );
}

export function AdminDocumentDeletion({ documentId }: { documentId: string }) {
  const [state, action, pending] = useActionState(deleteCookDocument, {});
  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="documentId" value={documentId} />
      <label
        htmlFor={`reason-${documentId}`}
        className="block text-sm font-bold"
      >
        Reason for manual deletion
      </label>
      <input
        id={`reason-${documentId}`}
        name="reason"
        maxLength={500}
        required
        className="rg-field"
      />
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="text-sm"
        >
          {state.message}
        </p>
      )}
      <button className="rg-action" type="submit" disabled={pending}>
        {pending ? "Deleting…" : "Delete document and revoke verification"}
      </button>
    </form>
  );
}
