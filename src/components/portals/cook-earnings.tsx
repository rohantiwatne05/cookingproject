import Link from "next/link";
import { CalendarCheck, Clock3, IndianRupee } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import {
  calculateVerifiedCookEarnings,
  formatEarningAmount,
} from "@/lib/cook-earnings";
import { requireCookSession } from "@/lib/supabase/cook-session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServiceBasePrices } from "@/lib/service-pricing-settings";
import { requireLegacyVisit } from "@/lib/database/booking-visits";

export async function CookEarnings() {
  const { supabase, userId } = await requireCookSession();
  const admin = createAdminClient();
  const [
    settingsResult,
    policyResult,
    bookingsResult,
    payoutsResult,
    assignmentsResult,
    basePrices,
    occurrenceBookingsResult,
    occurrenceEarningsResult,
  ] = await Promise.all([
    admin
      .from("platform_settings")
      .select("numeric_value")
      .eq("key", "cook_payout_percentage")
      .single(),
    admin
      .from("cook_earnings_policy")
      .select("verified_visits_from")
      .eq("id", true)
      .single(),
    supabase
      .from("customer_bookings")
      .select(
        "id, customer_id, address_id, cook_id, cook_name, cuisine, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, service_duration_minutes, optional_duration_selected, assignment_mode, selected_items, status, created_at",
      )
      .eq("cook_id", userId),
    supabase
      .from("cook_payouts")
      .select("id, amount, period_label, reference_note, paid_at")
      .eq("cook_id", userId)
      .order("paid_at", { ascending: false }),
    supabase
      .from("booking_occurrence_assignments")
      .select("booking_id")
      .eq("assigned_cook_id", userId)
      .eq("status", "reassigned"),
    getServiceBasePrices(admin),
    supabase.rpc("cook_occurrence_backed_bookings"),
    supabase
      .rpc("my_occurrence_earnings_review", {}, { count: "exact" })
      .eq("execution_status", "completed")
      .order("service_date", { ascending: false })
      .order("occurrence_id")
      .range(0, 19),
  ]);

  if (settingsResult.error) {
    throw new Error("Unable to load the cook payout setting.", {
      cause: settingsResult.error,
    });
  }
  if (policyResult.error) {
    throw new Error("Unable to load the earnings policy.", {
      cause: policyResult.error,
    });
  }
  if (bookingsResult.error) {
    throw new Error("Unable to load your earning bookings.", {
      cause: bookingsResult.error,
    });
  }
  if (payoutsResult.error) {
    throw new Error("Unable to load your payout history.", {
      cause: payoutsResult.error,
    });
  }
  if (assignmentsResult.error) {
    throw new Error("Unable to load your reassigned visits.", {
      cause: assignmentsResult.error,
    });
  }
  if (occurrenceBookingsResult.error) {
    throw new Error("Unable to distinguish individual visit earnings.", {
      cause: occurrenceBookingsResult.error,
    });
  }
  if (occurrenceEarningsResult.error) {
    throw new Error("Unable to load individual visit earnings review.", {
      cause: occurrenceEarningsResult.error,
    });
  }
  const occurrenceBookingIds = new Set(
    occurrenceBookingsResult.data.map(({ booking_id }) => booking_id),
  );
  const originalBookings = (bookingsResult.data ?? []).filter(
    (booking) => !occurrenceBookingIds.has(booking.id),
  );
  const originalIds = new Set(originalBookings.map((booking) => booking.id));
  const replacementIds = [
    ...new Set(
      assignmentsResult.data.map((assignment) => assignment.booking_id),
    ),
  ].filter((id) => !originalIds.has(id) && !occurrenceBookingIds.has(id));
  const replacementResult = replacementIds.length
    ? await supabase
        .from("customer_bookings")
        .select(
          "id, customer_id, address_id, cook_id, cook_name, cuisine, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, service_duration_minutes, optional_duration_selected, assignment_mode, selected_items, status, created_at",
        )
        .in("id", replacementIds)
    : { data: [], error: null };
  if (replacementResult.error) {
    throw new Error("Unable to load your reassigned earning bookings.", {
      cause: replacementResult.error,
    });
  }
  const bookingIds = [...originalIds, ...replacementIds];
  const visitsResult = bookingIds.length
    ? await supabase
        .from("booking_visits")
        .select(
          "booking_id, service_date, started_at, completed_at, completed_by_cook_id",
        )
        .in("booking_id", bookingIds)
        .not("completed_at", "is", null)
    : { data: [], error: null };
  if (visitsResult.error) {
    throw new Error("Unable to load your completed visits.", {
      cause: visitsResult.error,
    });
  }

  const attributedVisits = (visitsResult.data ?? [])
    .map((visit) => requireLegacyVisit(visit))
    .filter(
      (visit) =>
        visit.completed_by_cook_id === userId ||
        (visit.completed_by_cook_id === null &&
          originalIds.has(visit.booking_id)),
    );
  const originalEarnings = calculateVerifiedCookEarnings(
    originalBookings,
    attributedVisits.filter((visit) => originalIds.has(visit.booking_id)),
    Number(settingsResult.data.numeric_value),
    new Date(policyResult.data.verified_visits_from),
    new Date(),
    basePrices,
  );
  const replacementEarnings = calculateVerifiedCookEarnings(
    replacementResult.data,
    attributedVisits.filter((visit) => !originalIds.has(visit.booking_id)),
    Number(settingsResult.data.numeric_value),
    new Date(policyResult.data.verified_visits_from),
    new Date(),
    basePrices,
  );
  const earnings = {
    ...originalEarnings,
    earnedAmount:
      originalEarnings.earnedAmount + replacementEarnings.earnedAmount,
    entries: [...originalEarnings.entries, ...replacementEarnings.entries].sort(
      (left, right) => right.completedAt.localeCompare(left.completedAt),
    ),
  };

  return (
    <PortalShell kind="cook" section="earnings">
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="bg-primary text-primary-foreground rounded-2xl p-6">
          <IndianRupee size={21} aria-hidden="true" />
          <p className="mt-5 font-serif text-4xl">
            {formatEarningAmount(earnings.earnedAmount)}
          </p>
          <p className="text-on-primary-soft mt-1 text-sm">
            Estimated value from completed legacy visits
          </p>
        </div>
        <div className="border-border bg-card rounded-2xl border p-6">
          <Clock3 className="text-saffron" size={21} aria-hidden="true" />
          <p className="mt-5 font-serif text-3xl">
            {formatEarningAmount(earnings.pendingAmount)}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Legacy scheduled estimate
          </p>
        </div>
      </div>

      <p className="bg-sun-soft/45 mt-6 rounded-xl px-4 py-3 text-sm leading-relaxed">
        Legacy earnings use current settings and are estimates. Individual
        visits are reviewed separately and are not included in these amounts.
      </p>

      <section className="mt-8" aria-labelledby="individual-earnings-heading">
        <h2 id="individual-earnings-heading" className="font-serif text-2xl">
          Individual visit earnings
        </h2>
        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
          Completed individual visits are reviewed separately. Amounts cannot be
          calculated until the financial source is verified for each visit.
        </p>
        {occurrenceEarningsResult.data.length === 0 ? (
          <p className="border-border bg-card text-muted-foreground mt-4 rounded-2xl border border-dashed p-6">
            No completed individual visits yet.
          </p>
        ) : (
          <ol className="divide-border border-border mt-4 divide-y rounded-2xl border">
            {occurrenceEarningsResult.data.map((visit) => (
              <li key={visit.occurrence_id} className="p-5">
                <p className="font-semibold">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(`${visit.service_date}T00:00:00+05:30`))}
                </p>
                <p className="text-muted-foreground mt-1 break-all text-sm">
                  Individual visit {visit.occurrence_id}
                </p>
                <p className="mt-2 text-sm">
                  {visit.review_state === "paid"
                    ? "Payout recorded"
                    : visit.review_state === "blocked_compensation_policy"
                      ? "Awaiting financial source review"
                      : visit.review_state === "blocked_missing_quote" ||
                          visit.review_state === "blocked_quote_mismatch"
                        ? "Awaiting a confirmed price and compensation review"
                        : "Needs admin review"}
                </p>
              </li>
            ))}
          </ol>
        )}
        {(occurrenceEarningsResult.count ?? 0) > 20 && (
          <p className="text-muted-foreground mt-3 text-sm">
            Showing the 20 most recent completed individual visits.
          </p>
        )}
      </section>

      <section className="mt-8" aria-labelledby="confirmed-earnings-heading">
        <div className="flex items-end justify-between gap-4">
          <h2 id="confirmed-earnings-heading" className="font-serif text-2xl">
            Completed legacy visits
          </h2>
          <span className="text-muted-foreground text-sm">
            {earnings.entries.length}{" "}
            {earnings.entries.length === 1 ? "visit" : "visits"}
          </span>
        </div>

        {earnings.entries.length === 0 ? (
          <div className="border-border bg-card mt-4 rounded-2xl border border-dashed p-7 text-center">
            <span className="bg-sage-soft text-primary mx-auto grid size-12 place-items-center rounded-full">
              <CalendarCheck size={22} aria-hidden="true" />
            </span>
            <p className="mt-4 font-serif text-2xl">
              No completed legacy visits yet
            </p>
            <p className="text-muted-foreground mt-2 text-sm">
              Legacy earnings estimates appear here after completion.
            </p>
          </div>
        ) : (
          <ol className="divide-border border-border mt-4 divide-y rounded-2xl border">
            {earnings.entries.map((entry) => (
              <li
                key={`${entry.bookingId}-${entry.completedAt}`}
                className="flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div>
                  <p className="font-semibold">
                    {entry.frequency === "monthly"
                      ? "Monthly visit"
                      : entry.frequency === "weekly"
                        ? "Weekly visit"
                        : "One-time visit"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Visit on{" "}
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeZone: "Asia/Kolkata",
                    }).format(new Date(`${entry.completedAt}T00:00:00+05:30`))}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-serif text-xl font-bold">
                    {formatEarningAmount(entry.payoutAmount)}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Cook earning for this visit
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <Link
          href="/cook/completed-visits"
          className="text-primary mt-4 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
        >
          View visit history
        </Link>
      </section>
      <section className="mt-8" aria-labelledby="historical-earnings-heading">
        <h2 id="historical-earnings-heading" className="font-serif text-2xl">
          Earlier schedule-based estimates
        </h2>
        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
          {formatEarningAmount(earnings.historicalAmount)} across{" "}
          {earnings.historicalEntries.length} earlier{" "}
          {earnings.historicalEntries.length === 1 ? "visit" : "visits"}. These
          estimates are based on current booking schedules and prices, not
          confirmation, and are not included in confirmed earnings.
        </p>
        {earnings.historicalEntries.length > 0 && (
          <ol className="divide-border border-border mt-4 divide-y rounded-2xl border">
            {earnings.historicalEntries.map((entry) => (
              <li
                key={`${entry.bookingId}-${entry.completedAt}`}
                className="flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <p className="text-muted-foreground text-sm">
                  Scheduled end passed{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(`${entry.completedAt}T00:00:00+05:30`))}
                </p>
                <p className="font-serif text-xl font-bold">
                  {formatEarningAmount(entry.payoutAmount)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="mt-8" aria-labelledby="payout-history-heading">
        <h2 id="payout-history-heading" className="font-serif text-2xl">
          Payout history
        </h2>
        {(payoutsResult.data ?? []).length === 0 ? (
          <p className="text-muted-foreground border-border bg-card mt-4 rounded-2xl border border-dashed p-6">
            No payouts have been recorded yet.
          </p>
        ) : (
          <ol className="divide-border border-border mt-4 divide-y rounded-2xl border">
            {(payoutsResult.data ?? []).map((payout) => (
              <li
                key={payout.id}
                className="flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div>
                  <p className="font-semibold">{payout.period_label}</p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {payout.reference_note ?? "Payout recorded by RasoiGo"}
                  </p>
                </div>
                <p className="font-serif text-xl font-bold">
                  {formatEarningAmount(payout.amount)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </PortalShell>
  );
}
