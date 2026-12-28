import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import {
  AdminDocumentDecision,
  AdminDocumentDeletion,
} from "@/components/portals/admin-document-decision";
import { documentKinds } from "@/lib/validation/cook-document";
import { getTodayInIndia } from "@/lib/validation/customer-booking";
import type { Database } from "@/types/database";

async function loadPages<T>(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  description: string,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) {
    const result = await load(from, from + 499);
    if (result.error || !result.data) {
      throw new Error(`Unable to load ${description}.`, {
        cause: result.error,
      });
    }
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}

export async function AdminCookDocuments({
  admin,
}: {
  admin: SupabaseClient<Database>;
}) {
  const today = getTodayInIndia();
  const [documents, audit, cooks, bookings] = await Promise.all([
    loadPages(
      (from, to) =>
        admin
          .from("cook_documents")
          .select(
            "id, cook_id, kind, status, is_current, submitted_at, reviewed_at, review_note, expires_on",
          )
          .order("submitted_at", { ascending: false })
          .order("id")
          .range(from, to),
      "cook documents",
    ),
    loadPages(
      (from, to) =>
        admin
          .from("cook_document_audit")
          .select("id, document_id, actor_id, action, note, created_at")
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      "document audit history",
    ),
    loadPages(
      (from, to) =>
        admin
          .from("cook_profiles")
          .select("id, display_name")
          .order("id")
          .range(from, to),
      "document owners",
    ),
    loadPages(
      (from, to) =>
        admin
          .from("customer_bookings")
          .select("id, cook_id")
          .eq("status", "confirmed")
          .or(
            `schedule_type.eq.recurring,and(schedule_type.eq.one_time,service_date.gte.${today})`,
          )
          .order("id")
          .range(from, to),
      "upcoming confirmed assignments",
    ),
  ]);
  const affected = [...new Set(bookings.map((booking) => booking.cook_id))]
    .map((cookId) => ({
      cookId,
      count: bookings.filter((booking) => booking.cook_id === cookId).length,
      approved: documents.filter(
        (document) =>
          document.cook_id === cookId &&
          document.is_current &&
          document.status === "approved" &&
          (!document.expires_on || document.expires_on >= today),
      ).length,
    }))
    .filter((entry) => entry.approved < 4);

  return (
    <section className="mt-10 space-y-4">
      <h2 className="font-serif text-2xl">Cook documents</h2>
      <p className="text-muted-foreground text-sm">
        Review each document separately. Existing confirmed bookings are not
        cancelled.
      </p>
      {affected.length > 0 && (
        <div role="status" className="bg-sun-soft rounded-xl p-4 text-sm">
          <p className="font-bold">
            Confirmed assignments need document review
          </p>
          <p className="mt-1">
            These bookings remain confirmed. Recurring assignments are included.
          </p>
          <ul className="mt-2 list-inside list-disc">
            {affected.map((entry) => (
              <li key={entry.cookId}>
                {cooks.find((cook) => cook.id === entry.cookId)?.display_name ??
                  entry.cookId}
                {`: ${entry.count} confirmed ${entry.count === 1 ? "booking" : "bookings"}`}
              </li>
            ))}
          </ul>
          <Link
            href="/admin/bookings"
            className="mt-2 inline-flex min-h-11 items-center underline"
          >
            Review bookings
          </Link>
        </div>
      )}
      {documents.length === 0 && <p>No documents have been submitted yet.</p>}
      {documents.map((document) => (
        <article
          key={document.id}
          className="border-border bg-background rounded-xl border p-5"
        >
          <h3 className="font-bold">
            {cooks.find((cook) => cook.id === document.cook_id)?.display_name ??
              document.cook_id}
            {" — "}
            {documentKinds.find((kind) => kind.value === document.kind)
              ?.label ?? document.kind}
          </h3>
          <p className="text-muted-foreground mt-2 text-sm">
            Status:{" "}
            {!document.is_current
              ? "Replaced"
              : document.status === "approved" &&
                  document.expires_on &&
                  document.expires_on < today
                ? "Expired"
                : document.status}
            {document.expires_on ? ` · Expires ${document.expires_on}` : ""}
          </p>
          {document.review_note && (
            <p className="mt-2 text-sm">{document.review_note}</p>
          )}
          <a
            className="text-primary mt-3 inline-flex min-h-11 items-center underline"
            href={`/api/admin/cook-documents/${document.id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open private document (new tab)
          </a>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-bold">
              Review history
            </summary>
            <ol className="mt-2 space-y-2">
              {audit
                .filter((entry) => entry.document_id === document.id)
                .map((entry) => (
                  <li key={entry.id}>
                    {entry.action} by {entry.actor_id} on{" "}
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Kolkata",
                    }).format(new Date(entry.created_at))}
                    {entry.note ? ` — ${entry.note}` : ""}
                  </li>
                ))}
            </ol>
          </details>
          {document.is_current && document.status === "pending" && (
            <AdminDocumentDecision documentId={document.id} />
          )}
          <AdminDocumentDeletion documentId={document.id} />
        </article>
      ))}
    </section>
  );
}
