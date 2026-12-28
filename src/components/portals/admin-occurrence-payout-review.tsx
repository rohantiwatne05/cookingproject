import Link from "next/link";
import type { Database } from "@/types/database";

type Review =
  Database["public"]["Functions"]["admin_occurrence_payout_review"]["Returns"][number];
type Count =
  Database["public"]["Functions"]["admin_occurrence_payout_reconciliation"]["Returns"][number];

const reviewLabels: Record<string, string> = {
  paid: "Payout recorded",
  pending: "Not completed",
  cancelled: "Cancelled",
  blocked_missing_quote: "Blocked: missing confirmed quote",
  blocked_quote_mismatch: "Blocked: quote needs review",
  blocked_compensation_policy: "Blocked: assignment and financial review",
  ambiguous_legacy: "Blocked: possible legacy overlap",
  inconsistent_completion: "Needs review: inconsistent completion",
  inconsistent_payout: "Needs review: inconsistent payout",
};

const countLabels: Record<string, string> = {
  completed_without_earnings: "Valid completed visits without earnings",
  inconsistent_payout: "Payouts needing completion review",
  wrong_cook: "Payouts attributed to a different cook",
  legacy_occurrence_overlap: "Possible legacy and individual-visit overlaps",
  duplicate_payout_references: "Duplicate payout references",
  paid_reported_unpaid: "Paid visits also listed as unpaid",
  payout_without_visit_link: "Recorded payouts without visit links",
};

export function AdminOccurrencePayoutReview({
  rows,
  counts,
  page,
  total,
}: {
  rows: Review[];
  counts: Count[];
  page: number;
  total: number;
}) {
  return (
    <section className="mt-8" aria-labelledby="occurrence-payout-review">
      <h2 id="occurrence-payout-review" className="font-serif text-2xl">
        Individual visit earnings review
      </h2>
      <p className="text-muted-foreground mt-2 max-w-3xl text-sm leading-relaxed">
        Individual visit payouts remain blocked until financial sources are
        verified and settlement is supported. These checks do not change or
        reconcile historical records.
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {counts.map((count) => (
          <div key={count.classification} className="rg-card p-4">
            <dt className="text-muted-foreground text-sm">
              {countLabels[count.classification] ?? count.classification}
            </dt>
            <dd className="mt-1 font-serif text-2xl">{count.total}</dd>
          </div>
        ))}
      </dl>
      {rows.length === 0 ? (
        <p className="border-border text-muted-foreground mt-4 rounded-2xl border border-dashed p-5">
          No individual visits need review yet.
        </p>
      ) : (
        <ol className="divide-border border-border mt-4 divide-y rounded-2xl border">
          {rows.map((row) => (
            <li key={row.occurrence_id} className="space-y-1 p-4 text-sm">
              <p className="font-semibold">
                {reviewLabels[row.review_state] ?? "Needs admin review"}
              </p>
              <p className="text-muted-foreground">
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(`${row.service_date}T00:00:00+05:30`))}
                {" · "}
                {row.execution_status.replaceAll("_", " ")}
              </p>
              <p className="text-muted-foreground break-all">
                Visit {row.occurrence_id} · Booking {row.booking_id}
                {row.cook_id ? ` · Cook ${row.cook_id}` : " · No cook recorded"}
                {row.payout_id ? ` · Payout ${row.payout_id}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
      {total > 20 && (
        <nav aria-label="Individual visit review pages" className="mt-4 flex gap-4 text-sm">
          {page > 1 && (
            <Link href={`/admin/payments?occurrencePage=${page - 1}`} className="text-primary underline">
              Previous
            </Link>
          )}
          <span>Page {page} of {Math.ceil(total / 20)}</span>
          {page * 20 < total && (
            <Link href={`/admin/payments?occurrencePage=${page + 1}`} className="text-primary underline">
              Next
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
