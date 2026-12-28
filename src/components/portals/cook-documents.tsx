"use client";

import { useActionState, useState } from "react";
import { uploadCookDocument } from "@/app/actions/cook-documents";
import {
  documentKinds,
  MAX_COOK_DOCUMENT_BYTES,
} from "@/lib/validation/cook-document";
import { getTodayInIndia } from "@/lib/validation/customer-booking";

type DocumentStatus = {
  kind: string;
  status: string;
  expires_on: string | null;
  review_note: string | null;
};

function DocumentUpload({
  kind,
  label,
  document,
}: {
  kind: (typeof documentKinds)[number]["value"];
  label: string;
  document: DocumentStatus | undefined;
}) {
  const [state, action, pending] = useActionState(uploadCookDocument, {});
  const [fileTooLarge, setFileTooLarge] = useState(false);
  const status =
    document?.status === "approved" &&
    document.expires_on &&
    document.expires_on < getTodayInIndia()
      ? "expired"
      : (document?.status ?? "Not submitted");
  return (
    <form
      action={action}
      className="border-border space-y-3 rounded-xl border p-4"
      onSubmit={(event) => {
        const file = new FormData(event.currentTarget).get("file");
        if (file instanceof File && file.size > MAX_COOK_DOCUMENT_BYTES) {
          event.preventDefault();
          setFileTooLarge(true);
        }
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <h3 className="font-bold">{label}</h3>
      <p className="text-muted-foreground text-sm">
        Status: {status}
        {document?.expires_on ? ` · Expires ${document.expires_on}` : ""}
      </p>
      {document?.review_note && (
        <p className="text-sm">{document.review_note}</p>
      )}
      <label htmlFor={`document-${kind}`} className="block text-sm font-bold">
        Choose {document ? "a replacement" : "a file"}
      </label>
      <input
        id={`document-${kind}`}
        name="file"
        type="file"
        required
        onChange={(event) =>
          setFileTooLarge(
            (event.currentTarget.files?.[0]?.size ?? 0) >
              MAX_COOK_DOCUMENT_BYTES,
          )
        }
        aria-invalid={fileTooLarge}
        aria-describedby={`document-size-${kind}${fileTooLarge ? ` document-error-${kind}` : ""}`}
        accept={
          kind === "photo"
            ? "image/jpeg,image/png"
            : "application/pdf,image/jpeg,image/png"
        }
        className="rg-field"
      />
      <p id={`document-size-${kind}`} className="text-muted-foreground text-sm">
        Maximum size: 750 KB.
      </p>
      {fileTooLarge && (
        <p id={`document-error-${kind}`} role="alert" className="text-sm">
          This file is too large. Choose a file no larger than 750 KB.
        </p>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="masked"
          value="yes"
          required
          className="mt-1"
        />
        I have masked any Aadhaar number in this file.
      </label>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="text-sm"
        >
          {state.message}
        </p>
      )}
      <button
        disabled={pending || fileTooLarge}
        className="rg-action rg-action--primary"
        type="submit"
      >
        {pending ? "Uploading…" : "Submit for review"}
      </button>
    </form>
  );
}

export function CookDocuments({ documents }: { documents: DocumentStatus[] }) {
  return (
    <section className="rg-card mt-8 max-w-3xl space-y-5 p-5 sm:p-7">
      <h2 className="font-serif text-2xl">Verification documents</h2>
      <p className="text-muted-foreground text-sm leading-relaxed">
        All four documents must be approved before new bookings can be assigned.
        Mask your Aadhaar number before uploading. Replacements need a new
        review.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {documentKinds.map(({ value, label }) => (
          <DocumentUpload
            key={value}
            kind={value}
            label={label}
            document={documents.find((document) => document.kind === value)}
          />
        ))}
      </div>
    </section>
  );
}
