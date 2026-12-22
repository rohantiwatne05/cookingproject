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

export async function CookEarnings() {
  const { supabase, userId } = await requireCookSession();
  const admin = createAdminClient();
  const [
    settingsResult,
    policyResult,
    bookingsResult,
    payoutsResult,
    basePrices,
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
        "id, customer_id, address_id, cook_id, cook_name, cuisine, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, assignment_mode, selected_items, status, created_at",
      )
      .eq("cook_id", userId),
    supabase
      .from("cook_payouts")
      .select("id, amount, period_label, reference_note, paid_at")
      .eq("cook_id", userId)
      .order("paid_at", { ascending: false }),
    getServiceBasePrices(admin),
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
  const bookingIds = (bookingsResult.data ?? []).map((booking) => booking.id);
  const visitsResult = bookingIds.length
    ? await supabase
        .from("booking_visits")
        .select("booking_id, service_date, started_at, completed_at")
        .in("booking_id", bookingIds)
        .not("completed_at", "is", null)
    : { data: [], error: null };
  if (visitsResult.error) {
    throw new Error("Unable to load your completed visits.", {
      cause: visitsResult.error,
    });
  }

  const earnings = calculateVerifiedCookEarnings(
    bookingsResult.data ?? [],
    visitsResult.data ?? [],
    Number(settingsResult.data.numeric_value),
    new Date(policyResult.data.verified_visits_from),
    new Date(),
    basePrices,
  );

  return (
    <PortalShell kind="cook" section="earnings">
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="bg-primary text-primary-foreground rounded-2xl p-6">
          <IndianRupee size={21} aria-hidden="true" />
          <p className="mt-5 font-serif text-4xl">
            {formatEarningAmount(earnings.earnedAmount)}
          </p>
          <p className="text-on-primary-soft mt-1 text-sm">
            Estimated value from confirmed completed visits
          </p>
        </div>
        <div className="border-border bg-card rounded-2xl border p-6">
          <Clock3 className="text-saffron" size={21} aria-hidden="true" />
          <p className="mt-5 font-serif text-3xl">
            {formatEarningAmount(earnings.pendingAmount)}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Pending scheduled value
          </p>
        </div>
      </div>

      <p className="bg-sun-soft/45 mt-6 rounded-xl px-4 py-3 text-sm leading-relaxed">
        New visit earnings appear only after the start and finish are confirmed.
        Earlier schedule-based estimates are shown separately below. Amounts
        remain estimates until payments are enabled and settled by admin.
      </p>

      <section className="mt-8" aria-labelledby="confirmed-earnings-heading">
        <div className="flex items-end justify-between gap-4">
          <h2 id="confirmed-earnings-heading" className="font-serif text-2xl">
            Confirmed completed visits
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
              No confirmed completed visits yet
            </p>
            <p className="text-muted-foreground mt-2 text-sm">
              Earnings estimates appear here after the visit is completed.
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
          View OTP-verified completed visits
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
