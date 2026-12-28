import Link from "next/link";
import { CalendarDays, ChefHat } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { CustomerBookingControls } from "@/components/portals/customer-booking-controls";
import { listCustomerAddresses } from "@/lib/database/customer-addresses";
import {
  listCustomerBookings,
  listCustomerBookingQuotes,
  listCustomerOccurrenceSummaries,
} from "@/lib/database/customer-bookings";
import { formatIndianRupees } from "@/lib/pricing";
import { listBookingDestinations } from "@/lib/database/booking-destinations";
import { getNextCookVisit } from "@/lib/cook-schedule";
import {
  ensureCustomerBookingVisit,
  getStartedVisitFinishCode,
  listCustomerCompletedVisits,
  listCustomerStartedVisits,
  type CustomerBookingVisitCodes,
} from "@/lib/database/booking-visits";
import { isCustomerBookingChangeAllowed } from "@/lib/customer-booking-management";
import { requireCustomerSession } from "@/lib/supabase/customer-session";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
import { CompletedVisitHistory } from "@/components/portals/completed-visit-history";
import { BookingPlaceConfirmation } from "@/components/portals/booking-place-confirmation";
import { listPortalOccurrenceVisits } from "@/lib/database/portal-occurrence-visits";
import { OccurrenceExecutionControls } from "@/components/portals/occurrence-execution-controls";

const weekdayNames = [
  "",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export default async function CustomerBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requestedView =
    typeof params.view === "string" ? params.view : "active";
  const view = ["active", "subscriptions", "history"].includes(requestedView)
    ? requestedView
    : "active";
  const { supabase, userId } = await requireCustomerSession();
  const [bookingsResult, addressesResult] = await Promise.all([
    listCustomerBookings(supabase, userId),
    listCustomerAddresses(supabase, userId),
  ]);

  if (bookingsResult.error) {
    throw new Error("Unable to load your bookings.", {
      cause: bookingsResult.error,
    });
  }
  if (addressesResult.error) {
    throw new Error("Unable to load your saved addresses.", {
      cause: addressesResult.error,
    });
  }

  const addressLabels = new Map(
    (addressesResult.data ?? []).map((address) => [
      address.id,
      `${address.label} · ${address.city} ${address.postal_code}`,
    ]),
  );
  const addressDetails = new Map(
    (addressesResult.data ?? []).map((address) => [
      address.id,
      [
        address.address_line_1,
        address.address_line_2,
        address.landmark ? `near ${address.landmark}` : null,
        address.city,
        address.state,
        address.postal_code,
      ]
        .filter(Boolean)
        .join(", "),
    ]),
  );
  const now = new Date();
  const allBookings = bookingsResult.data ?? [];
  const occurrenceVisitsResult = await listPortalOccurrenceVisits(supabase);
  if (occurrenceVisitsResult.error)
    throw new Error("Unable to load individual visits.", {
      cause: occurrenceVisitsResult.error,
    });
  const ownBookingIds = new Set(allBookings.map((booking) => booking.id));
  const occurrenceVisits = (occurrenceVisitsResult.data ?? []).filter((visit) =>
    ownBookingIds.has(visit.booking_id),
  );
  const occurrenceBookingIds = new Set(
    occurrenceVisits.map((visit) => visit.booking_id),
  );
  const visibleOccurrenceVisits = occurrenceVisits.filter((visit) => {
    const booking = allBookings.find((item) => item.id === visit.booking_id);
    if (view === "subscriptions")
      return (
        booking?.schedule_type === "recurring" &&
        visit.occurrence_status !== "completed" &&
        visit.occurrence_status !== "cancelled"
      );
    if (view === "history")
      return (
        visit.occurrence_status === "completed" ||
        visit.occurrence_status === "cancelled"
      );
    return (
      visit.occurrence_status !== "completed" &&
      visit.occurrence_status !== "cancelled"
    );
  });
  const occurrenceSummaries = allBookings.length
    ? await listCustomerOccurrenceSummaries(
        supabase,
        allBookings.map((booking) => booking.id),
      )
    : { data: [], error: null };
  if (occurrenceSummaries.error || !occurrenceSummaries.data) {
    throw new Error("Unable to load individual visit summaries.", {
      cause: occurrenceSummaries.error,
    });
  }
  const summariesByBooking = new Map(
    occurrenceSummaries.data.map((summary) => [summary.booking_id, summary]),
  );
  if (allBookings.some((booking) => !summariesByBooking.has(booking.id))) {
    throw new Error("An individual visit summary is missing.");
  }
  const quoteResult = allBookings.length
    ? await listCustomerBookingQuotes(
        supabase,
        allBookings.map((booking) => booking.id),
      )
    : { data: [], error: null };
  if (quoteResult.error) {
    throw new Error("Unable to load your saved booking prices.", {
      cause: quoteResult.error,
    });
  }
  const quoteByBooking = new Map(
    (quoteResult.data ?? []).map((quote) => [quote.booking_id, quote.total]),
  );
  const destinationsResult =
    allBookings.length && view !== "history"
      ? await listBookingDestinations(
          supabase,
          allBookings.map((booking) => booking.id),
        )
      : { data: [], error: null };
  if (destinationsResult.error) {
    throw new Error("Unable to load cooking locations.", {
      cause: destinationsResult.error,
    });
  }
  const confirmations = new Map(
    destinationsResult.data.map((destination) => [
      destination.booking_id,
      destination.confirmed_at,
    ]),
  );
  const startedVisitsResult = await listCustomerStartedVisits(
    supabase,
    allBookings
      .filter((booking) => booking.status === "confirmed")
      .map((booking) => booking.id),
  );
  if (startedVisitsResult.error) {
    throw new Error("Unable to load visits in progress.", {
      cause: startedVisitsResult.error,
    });
  }
  const startedVisits = startedVisitsResult.data ?? [];
  const startedVisitKeys = new Set(
    startedVisits.map((visit) => `${visit.booking_id}:${visit.service_date}`),
  );
  const completedVisitsResult =
    view === "history"
      ? await listCustomerCompletedVisits(
          supabase,
          allBookings.map((booking) => booking.id),
        )
      : { data: [], error: null };
  if (completedVisitsResult.error) {
    throw new Error("Unable to load completed visit history.", {
      cause: completedVisitsResult.error,
    });
  }
  const completedVisits = completedVisitsResult.data ?? [];
  const completedVisitKeys = new Set(
    completedVisits.map((visit) => `${visit.booking_id}:${visit.service_date}`),
  );
  const bookingsById = new Map(
    allBookings.map((booking) => [booking.id, booking]),
  );
  const completedHistory = completedVisits.map((visit) => {
    const booking = bookingsById.get(visit.booking_id);
    if (!booking || !visit.started_at || !visit.completed_at) {
      throw new Error(
        "A completed visit is missing its booking or timestamps.",
      );
    }

    return {
      id: visit.id,
      serviceDate: visit.service_date,
      startedAt: visit.started_at,
      completedAt: visit.completed_at,
      cookName: booking.cook_name,
      customerName: null,
      menuItems: bookingMenuItemsSnapshotSchema
        .parse(booking.selected_items)
        .map(
          (item) => `${item.name}${item.kind === "extra" ? " (extra)" : ""}`,
        ),
      quotedPrice: quoteByBooking.get(booking.id) ?? null,
    };
  });
  const bookings = (bookingsResult.data ?? []).filter((booking) => {
    if (view === "subscriptions") {
      return (
        booking.status === "confirmed" && booking.schedule_type === "recurring"
      );
    }
    if (view === "history") {
      return (
        booking.status === "cancelled" ||
        (booking.schedule_type === "one_time" &&
          getNextCookVisit(booking, now) === null &&
          !startedVisitKeys.has(
            `${booking.id}:${booking.service_date ?? ""}`,
          ) &&
          !completedVisitKeys.has(
            `${booking.id}:${booking.service_date ?? ""}`,
          ))
      );
    }
    return (
      booking.status === "confirmed" && getNextCookVisit(booking, now) !== null
    );
  });
  const visitCodesByBookingId = new Map<
    string,
    {
      codes: CustomerBookingVisitCodes | null;
      error: boolean;
      tooEarly: boolean;
    }
  >();
  const visibleStartedVisits = startedVisits.filter((visit) => {
    const booking = bookingsById.get(visit.booking_id);
    return (
      view !== "history" &&
      booking &&
      !occurrenceBookingIds.has(visit.booking_id) &&
      (view !== "subscriptions" || booking.schedule_type === "recurring")
    );
  });
  const startedVisitCodes = await Promise.all(
    visibleStartedVisits.map(async (visit) => {
      const { data, error } = await getStartedVisitFinishCode(
        supabase,
        visit.id,
      );
      return { visit, code: data, error };
    }),
  );

  if (view !== "history") {
    const visitCodeResults = await Promise.all(
      bookings.map(async (booking) => {
        if (occurrenceBookingIds.has(booking.id)) {
          return {
            bookingId: booking.id,
            codes: null,
            error: false,
            tooEarly: false,
          };
        }
        const nextVisit = getNextCookVisit(booking, now);
        if (!nextVisit) {
          return {
            bookingId: booking.id,
            codes: null,
            error: false,
            tooEarly: false,
          };
        }
        if (startedVisitKeys.has(`${booking.id}:${nextVisit.serviceDate}`)) {
          return {
            bookingId: booking.id,
            codes: null,
            error: false,
            tooEarly: false,
          };
        }
        if (nextVisit.startAt - now.getTime() > 62 * 24 * 60 * 60 * 1000) {
          return {
            bookingId: booking.id,
            codes: null,
            error: false,
            tooEarly: true,
          };
        }

        const result = await ensureCustomerBookingVisit(
          supabase,
          booking.id,
          nextVisit.serviceDate,
        );
        return {
          bookingId: booking.id,
          codes: result.data?.[0] ?? null,
          error: Boolean(result.error),
          tooEarly: false,
        };
      }),
    );

    for (const result of visitCodeResults) {
      visitCodesByBookingId.set(result.bookingId, {
        codes: result.codes,
        error: result.error,
        tooEarly: result.tooEarly,
      });
    }
  }

  return (
    <PortalShell kind="customer" section="bookings">
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Manage upcoming visits, recurring subscriptions, and past bookings
          from one place.
        </p>
        <Link
          href="/customer/menu"
          className="bg-primary text-primary-foreground inline-flex min-h-11 items-center rounded-full px-5 py-2.5 text-sm font-bold"
        >
          Start from menu
        </Link>
      </div>
      <nav
        aria-label="Booking views"
        className="bg-muted mt-5 inline-flex max-w-full gap-1 overflow-x-auto rounded-xl p-1"
      >
        {[
          { id: "active", label: "Active" },
          { id: "subscriptions", label: "Subscriptions" },
          { id: "history", label: "History" },
        ].map((tab) => (
          <Link
            key={tab.id}
            href={`/customer/bookings${tab.id === "active" ? "" : `?view=${tab.id}`}`}
            aria-current={view === tab.id ? "page" : undefined}
            className={`min-h-11 rounded-lg px-4 py-2.5 text-sm font-bold whitespace-nowrap ${
              view === tab.id
                ? "bg-background text-primary shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {startedVisits.some((visit) =>
        occurrenceBookingIds.has(visit.booking_id),
      ) && (
        <p
          role="status"
          className="border-border bg-sun-soft/30 mt-6 rounded-xl border p-4 text-sm"
        >
          An earlier booking-based visit needs review. Its verification codes
          are read-only; contact support for help.
        </p>
      )}

      {visibleOccurrenceVisits.length > 0 && (
        <section className="mt-8" aria-labelledby="individual-visits">
          <h2 id="individual-visits" className="font-serif text-2xl">
            Individual visits
          </h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {visibleOccurrenceVisits.map((visit) => (
              <li
                key={visit.occurrence_id}
                className="border-border bg-background rounded-2xl border p-5"
              >
                <p className="font-semibold">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "long",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(`${visit.service_date}T00:00:00+05:30`))}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {visit.start_time.slice(0, 5)}–{visit.end_time.slice(0, 5)}{" "}
                  IST · {visit.duration_minutes} minutes
                </p>
                <p className="mt-2 text-sm">
                  Cook: {visit.cook_name ?? "Not assigned"}
                </p>
                {visit.arrived_at && (
                  <p className="text-muted-foreground mt-1 text-sm">
                    Arrival recorded{" "}
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Kolkata",
                    }).format(new Date(visit.arrived_at))}
                  </p>
                )}
                <OccurrenceExecutionControls
                  role="customer"
                  occurrenceId={visit.occurrence_id}
                  occurrenceStatus={visit.occurrence_status}
                  executionStatus={visit.execution_status}
                  needsReview={
                    visit.visit_id !== null && visit.execution_status === null
                  }
                  canVerify={
                    visit.assigned_cook_id !== null &&
                    visit.assigned_cook_id !== userId
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {view === "history" && completedHistory.length > 0 && (
        <CompletedVisitHistory
          visits={completedHistory}
          heading="Verified completed visits"
          description="Visits are saved here only after your cook verifies the finish code."
        />
      )}

      {startedVisitCodes.length > 0 && (
        <section className="mt-8" aria-labelledby="visits-in-progress">
          <h2 id="visits-in-progress" className="font-serif text-2xl">
            Visits in progress
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Share the finish code with your cook after cooking is finished, even
            if the scheduled time has passed.
          </p>
          <ul className="mt-4 space-y-4">
            {startedVisitCodes.map(({ visit, code, error }) => {
              const booking = bookingsById.get(visit.booking_id);
              if (!booking) {
                throw new Error("A started visit is missing its booking.");
              }
              const date = new Intl.DateTimeFormat("en-IN", {
                dateStyle: "long",
                timeZone: "Asia/Kolkata",
              }).format(new Date(`${visit.service_date}T00:00:00+05:30`));

              return (
                <li
                  key={visit.id}
                  className="border-border bg-sun-soft/30 rounded-2xl border p-5"
                >
                  <p className="font-semibold">
                    {date} · {booking.cook_name}
                  </p>
                  {error || !code ? (
                    <div role="alert" className="mt-2 text-sm">
                      <p>
                        We could not load the finish code. Refresh this page and
                        try again.
                      </p>
                      <a
                        href={
                          view === "subscriptions"
                            ? "/customer/bookings?view=subscriptions"
                            : "/customer/bookings"
                        }
                        className="text-primary inline-flex min-h-11 items-center font-bold underline underline-offset-4"
                      >
                        Refresh codes
                      </a>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <p className="text-muted-foreground text-sm font-semibold">
                        Finish code
                      </p>
                      <p className="text-primary mt-1 font-mono text-2xl font-bold tracking-[0.2em] tabular-nums">
                        {code}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {bookings.length === 0 &&
      visibleOccurrenceVisits.length === 0 &&
      !(view === "history" && completedHistory.length > 0) &&
      startedVisitCodes.length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">
            {view === "history"
              ? "No booking history"
              : view === "subscriptions"
                ? "No active subscriptions"
                : "No active bookings"}
          </p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            {view === "history"
              ? "Verified completed visits and cancelled bookings will appear here."
              : "Choose dishes from the menu to start a new home-cooking booking."}
          </p>
        </div>
      ) : (
        <>
          {view === "history" && bookings.length > 0 && (
            <h2 className="mt-8 font-serif text-2xl">
              Cancelled or unverified past bookings
            </h2>
          )}
          {bookings.length > 0 && (
            <ul className="mt-4 space-y-4">
              {bookings.map((booking) => {
                const visitCodes = visitCodesByBookingId.get(booking.id);
                const nextVisit = getNextCookVisit(booking, now);
                const timing =
                  booking.schedule_type === "one_time"
                    ? `One-time · ${booking.service_date}`
                    : booking.recurrence_frequency === "monthly"
                      ? `Monthly · From ${booking.subscription_start_date ?? "saved start date"} · Same calendar date each month`
                      : `Weekly · From ${booking.subscription_start_date ?? "saved start date"} · ${(
                          booking.weekdays ?? []
                        )
                          .map((day) => weekdayNames[day])
                          .join(", ")}`;
                const selectedItems = bookingMenuItemsSnapshotSchema.parse(
                  booking.selected_items,
                );
                const savedQuote = quoteByBooking.get(booking.id);

                return (
                  <li key={booking.id}>
                    <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-accent text-xs font-bold tracking-wider uppercase">
                            {view === "history"
                              ? booking.status === "cancelled"
                                ? "Cancelled booking"
                                : "Past scheduled visit · not verified"
                              : booking.schedule_type === "recurring"
                                ? booking.recurrence_frequency === "monthly"
                                  ? "Monthly subscription"
                                  : "Weekly subscription"
                                : "Upcoming visit"}
                          </p>
                          <h2 className="mt-2 font-serif text-2xl">
                            {booking.cuisine
                              ? `${booking.cuisine} cooking`
                              : "Home cooking"}
                          </h2>
                        </div>
                        <span className="bg-sage-soft text-primary inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold">
                          <ChefHat size={16} aria-hidden="true" />
                          {booking.cook_name}
                        </span>
                      </div>
                      <div className="text-muted-foreground mt-5 grid gap-3 text-sm sm:grid-cols-2">
                        <p className="inline-flex items-center gap-2">
                          <CalendarDays size={16} aria-hidden="true" />
                          {timing}
                        </p>
                        <p>{booking.start_time.slice(0, 5)} IST</p>
                        {booking.party_size !== null && (
                          <p>
                            {booking.party_size}{" "}
                            {booking.party_size === 1 ? "person" : "people"}
                          </p>
                        )}
                        <p>
                          {addressLabels.get(booking.address_id) ??
                            "Saved address"}
                        </p>
                        <p>
                          {booking.assignment_mode === "auto"
                            ? "Automatically assigned"
                            : "Cook selected by you"}
                        </p>
                      </div>
                      <p className="text-muted-foreground mt-4 text-sm">
                        {savedQuote !== undefined
                          ? `Confirmed service price: ${formatIndianRupees(savedQuote)}`
                          : "No confirmed service price was saved for this booking."}
                      </p>
                      {view !== "history" && (
                        <BookingPlaceConfirmation
                          key={`${booking.id}-${confirmations.get(booking.id) ?? ""}`}
                          bookingId={booking.id}
                          confirmedAt={confirmations.get(booking.id) ?? null}
                          browserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
                          now={now.getTime()}
                          address={
                            addressDetails.get(booking.address_id) ??
                            "Saved address unavailable. Check your address before confirming."
                          }
                        />
                      )}
                      {selectedItems.length > 0 && (
                        <p className="text-muted-foreground mt-5 border-t pt-4 text-sm">
                          <span className="text-foreground font-semibold">
                            Menu:
                          </span>{" "}
                          {selectedItems
                            .map((item) =>
                              item.kind === "extra"
                                ? `${item.name} (optional extra)`
                                : item.name,
                            )
                            .join(", ")}
                        </p>
                      )}
                      {view !== "history" &&
                        !occurrenceBookingIds.has(booking.id) &&
                        !(
                          nextVisit &&
                          startedVisitKeys.has(
                            `${booking.id}:${nextVisit.serviceDate}`,
                          )
                        ) && (
                          <section
                            aria-label="Visit verification codes"
                            className="border-border bg-sun-soft/30 mt-5 rounded-2xl border p-4 sm:p-5"
                          >
                            <h3 className="font-semibold">Visit codes</h3>
                            {visitCodes?.error ? (
                              <div
                                role="alert"
                                className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm"
                              >
                                <p className="text-muted-foreground">
                                  We could not prepare these codes. Refresh the
                                  page and try again.
                                </p>
                                <Link
                                  href="/customer/bookings"
                                  className="text-primary inline-flex min-h-11 items-center font-bold underline underline-offset-4"
                                >
                                  Refresh codes
                                </Link>
                              </div>
                            ) : visitCodes?.tooEarly ? (
                              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                                Codes will be available closer to your visit.
                                Check this page again within two months.
                              </p>
                            ) : visitCodes?.codes ? (
                              visitCodes.codes.completed_at ? (
                                <p
                                  role="status"
                                  className="text-muted-foreground mt-2 text-sm"
                                >
                                  This visit is verified as complete.
                                </p>
                              ) : (
                                <>
                                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                                    Share each code with your cook at the right
                                    time. The cook can’t see these codes in
                                    their account.
                                  </p>
                                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <div className="border-border bg-background rounded-xl border p-3">
                                      <p className="text-muted-foreground text-xs font-semibold">
                                        Start code
                                      </p>
                                      <p className="text-primary mt-1 font-mono text-2xl font-bold tracking-[0.2em] tabular-nums">
                                        {visitCodes.codes.start_otp ??
                                          "Verified"}
                                      </p>
                                      <p className="text-muted-foreground mt-1 text-xs">
                                        Share when cooking begins.
                                      </p>
                                    </div>
                                    <div className="border-border bg-background rounded-xl border p-3">
                                      <p className="text-muted-foreground text-xs font-semibold">
                                        Finish code
                                      </p>
                                      <p className="text-primary mt-1 font-mono text-2xl font-bold tracking-[0.2em] tabular-nums">
                                        {visitCodes.codes.end_otp ?? "Verified"}
                                      </p>
                                      <p className="text-muted-foreground mt-1 text-xs">
                                        Share after cooking is finished.
                                      </p>
                                    </div>
                                  </div>
                                </>
                              )
                            ) : (
                              <p className="text-muted-foreground mt-2 text-sm">
                                Codes are not available for this visit. Refresh
                                the page or contact support.
                              </p>
                            )}
                          </section>
                        )}
                      {view !== "history" && (
                        <CustomerBookingControls
                          key={`${booking.id}-${booking.service_date ?? booking.weekdays?.join("-") ?? ""}-${booking.start_time}`}
                          booking={booking}
                          occurrenceSummary={summariesByBooking.get(
                            booking.id,
                          )!}
                          canChange={isCustomerBookingChangeAllowed(
                            booking,
                            now,
                          )}
                        />
                      )}
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </PortalShell>
  );
}
