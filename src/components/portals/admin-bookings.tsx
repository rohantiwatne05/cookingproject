import Link from "next/link";
import { CalendarDays, ChefHat, MapPin, UserRound } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import {
  listAdminBookingsPage,
  listAdminOccurrenceExecutions,
  listAdminOccurrences,
  listAdminOccurrenceHistory,
  type AdminBooking,
  type AdminOccurrence,
  type AdminOccurrenceExecution,
  type AdminExecutionEvent,
  type AdminAssignmentEvent,
} from "@/lib/database/admin-bookings";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
import {
  adminBookingsHref,
  hasInvalidAdminBookingDateRange,
  parseAdminBookingFilters,
} from "@/lib/admin-booking-filters";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { AdminOccurrenceReassignment } from "@/components/portals/admin-occurrence-reassignment";
import { AdminOccurrenceAssignment } from "@/components/portals/admin-occurrence-assignment";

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

export function bookingScheduleLabel(booking: AdminBooking) {
  if (booking.schedule_type === "one_time") {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeZone: "Asia/Kolkata",
    }).format(new Date(`${booking.service_date}T00:00:00+05:30`));
  }

  const weekdaysLabel = (booking.weekdays ?? [])
    .map((day) => weekdayNames[day])
    .filter(Boolean)
    .join(", ");
  const startDate = booking.subscription_start_date
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeZone: "Asia/Kolkata",
      }).format(new Date(`${booking.subscription_start_date}T00:00:00+05:30`))
    : "Start date unavailable";

  if (booking.recurrence_frequency === "monthly") {
    const dayOfMonth = booking.subscription_start_date?.slice(-2);
    return `Monthly · Day ${dayOfMonth ?? "unavailable"} (month-end if needed) · From ${startDate}`;
  }

  return `Weekly · ${weekdaysLabel} · From ${startDate}`;
}

type AuditEntry =
  Database["public"]["Tables"]["booking_occurrence_assignment_audit"]["Row"];
type Cook = { id: string; display_name: string; is_active: boolean };

function BookingCard({
  booking,
  cooks,
  audit,
  occurrences,
  executions,
  history,
  now,
}: {
  booking: AdminBooking;
  cooks: Cook[];
  audit: AuditEntry[];
  occurrences: AdminOccurrence[];
  executions: Map<string, AdminOccurrenceExecution>;
  history: {
    execution: AdminExecutionEvent[];
    assignment: AdminAssignmentEvent[];
  };
  now: number;
}) {
  const selectedItems = bookingMenuItemsSnapshotSchema.parse(
    booking.selected_items,
  );
  const address = booking.address;

  return (
    <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-accent text-xs font-bold tracking-wider uppercase">
            {booking.status} booking
          </p>
          <h2 className="mt-2 font-serif text-2xl">
            {booking.customer?.full_name ?? "Customer profile unavailable"}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Booked{" "}
            {new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              timeZone: "Asia/Kolkata",
            }).format(new Date(booking.created_at))}
          </p>
        </div>
        <span className="bg-primary text-primary-foreground inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
          <ChefHat size={16} aria-hidden="true" />
          {booking.cook_name || "Cook not assigned"}
        </span>
      </div>

      <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground flex items-center gap-2 text-xs font-semibold uppercase">
            <CalendarDays size={15} aria-hidden="true" /> Service
          </dt>
          <dd className="mt-1 leading-relaxed">
            {bookingScheduleLabel(booking)}
            <br />
            {booking.start_time.slice(0, 5)}–{booking.end_time.slice(0, 5)} IST
            <br />
            {booking.service_duration_minutes} minutes
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground flex items-center gap-2 text-xs font-semibold uppercase">
            <UserRound size={15} aria-hidden="true" /> Household
          </dt>
          <dd className="mt-1">
            {booking.party_size ?? "—"}{" "}
            {booking.party_size === 1 ? "person" : "people"}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground flex items-center gap-2 text-xs font-semibold uppercase">
            <MapPin size={15} aria-hidden="true" /> Cooking address
          </dt>
          <dd className="mt-1 leading-relaxed">
            {address ? (
              <>
                <span className="font-semibold">{address.label}</span>
                <br />
                {address.address_line_1}
                {address.address_line_2
                  ? `, ${address.address_line_2}`
                  : ""}, {address.city} {address.postal_code}
              </>
            ) : (
              "Address details unavailable"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Assignment
          </dt>
          <dd className="mt-1">
            {booking.assignment_mode === "auto"
              ? "Automatically assigned"
              : "Selected by customer"}
          </dd>
        </div>
      </dl>

      <div className="border-border mt-5 border-t pt-4">
        <p className="text-sm font-semibold">Selected menu</p>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          {selectedItems.length > 0
            ? selectedItems.map((item) => item.name).join(", ")
            : "No menu items recorded"}
        </p>
      </div>
      <section
        className="border-border mt-5 border-t pt-4"
        aria-label="Individual visits"
      >
        <h3 className="font-semibold">Individual visits</h3>
        {occurrences.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-sm">
            No individual visits are recorded for this booking. Legacy
            booking-based visits are managed separately.
          </p>
        ) : (
          <div className="mt-3 grid gap-3">
            {occurrences.map((occurrence) => (
              <AdminOccurrenceAssignment
                key={occurrence.id}
                occurrence={occurrence}
                assignedCook={
                  cooks.find((cook) => cook.id === occurrence.assigned_cook_id)
                    ?.display_name ?? null
                }
                bookingConfirmed={booking.status === "confirmed"}
                execution={executions.get(occurrence.id) ?? null}
                executionHistory={history.execution.filter(
                  (event) => event.occurrence_id === occurrence.id,
                )}
                assignmentHistory={history.assignment.filter(
                  (event) => event.occurrence_id === occurrence.id,
                )}
                now={now}
              />
            ))}
          </div>
        )}
      </section>
      {booking.schedule_type === "recurring" &&
        booking.status === "confirmed" &&
        occurrences.length === 0 && (
          <AdminOccurrenceReassignment
            bookingId={booking.id}
            cooks={cooks.filter((cook) => cook.is_active)}
          />
        )}
      {audit.length > 0 && (
        <details className="border-border mt-5 border-t pt-4">
          <summary className="text-primary cursor-pointer font-semibold">
            Reassignment history
          </summary>
          <ol className="mt-4 space-y-3 text-sm">
            {audit.map((entry) => (
              <li key={entry.id} className="bg-muted rounded-xl p-3">
                <p className="font-semibold">
                  {entry.service_date}:{" "}
                  {cooks.find((cook) => cook.id === entry.previous_cook_id)
                    ?.display_name ?? entry.previous_cook_id}
                  {" → "}
                  {cooks.find((cook) => cook.id === entry.new_cook_id)
                    ?.display_name ?? entry.new_cook_id}
                </p>
                <p>{entry.reason}</p>
                <p className="text-muted-foreground mt-1 break-words">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(entry.created_at))}{" "}
                  · Admin {entry.actor_id}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}

export async function AdminBookings({
  admin,
  section = "bookings",
  searchParams,
}: {
  admin: SupabaseClient<Database>;
  section?: "bookings" | "subscriptions";
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const filters = parseAdminBookingFilters(params);
  const requestedExceptionPage = Number(params.exceptionPage);
  const exceptionPage =
    Number.isSafeInteger(requestedExceptionPage) && requestedExceptionPage > 0
      ? Math.min(requestedExceptionPage, 100000)
      : 1;
  function exceptionPageHref(page: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key !== "exceptionPage" && typeof value === "string")
        query.set(key, value);
    }
    query.set("exceptionPage", String(page));
    return `/admin/subscriptions?${query.toString()}`;
  }
  function occurrenceExceptionPageHref(page: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key !== "occurrenceExceptionPage" && typeof value === "string")
        query.set(key, value);
    }
    query.set("occurrenceExceptionPage", String(page));
    return `/admin/subscriptions?${query.toString()}`;
  }
  const invalidDateRange = hasInvalidAdminBookingDateRange(filters);
  const bookingsResult = invalidDateRange
    ? { data: [], count: 0, error: null }
    : await listAdminBookingsPage(admin, filters, {
        pageSize: 10,
        scheduleType: section === "subscriptions" ? "recurring" : undefined,
      });

  if (bookingsResult.error) {
    throw new Error("Unable to load customer bookings.", {
      cause: bookingsResult.error,
    });
  }

  const bookings = bookingsResult.data ?? [];
  const totalCount = bookingsResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 10));
  const isFiltered =
    filters.search !== "" ||
    filters.status !== "all" ||
    filters.from !== "" ||
    filters.to !== "";
  const sectionName =
    section === "subscriptions" ? "recurring series" : "bookings";
  const classificationResult = await admin.rpc(
    "historical_visit_classification_summary",
  );
  if (classificationResult.error || !classificationResult.data) {
    throw new Error("Unable to load visit reconciliation summary.", {
      cause: classificationResult.error,
    });
  }
  const classifications = new Map(
    classificationResult.data.map((row) => [row.classification, row.total]),
  );
  const classificationLabels = [
    ["safely_linked", "Explicitly linked to an occurrence"],
    ["completed_unlinked", "Completed legacy visits without a reliable link"],
    ["ambiguous", "Ambiguous or conflicting"],
    ["duplicate", "Duplicate occurrence executions"],
    ["orphaned", "Orphaned visits"],
  ] as const;
  if (classificationLabels.some(([key]) => !classifications.has(key))) {
    throw new Error("Visit reconciliation summary is incomplete.");
  }
  const recurringIds = bookings
    .filter((booking) => booking.schedule_type === "recurring")
    .map((booking) => booking.id);
  const [occurrencesResult, cooksResult, auditResult] = await Promise.all([
    listAdminOccurrences(
      admin,
      bookings.map((booking) => booking.id),
    ),
    bookings.length
      ? admin
          .from("cook_profiles")
          .select("id, display_name, is_active")
          .order("display_name")
      : Promise.resolve({ data: [] as Cook[], error: null }),
    recurringIds.length
      ? admin
          .from("booking_occurrence_assignment_audit")
          .select("*")
          .in("booking_id", recurringIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as AuditEntry[], error: null }),
  ]);
  if (occurrencesResult.error)
    throw new Error("Unable to load individual visits.", {
      cause: occurrencesResult.error,
    });
  if (cooksResult.error)
    throw new Error("Unable to load cooks for reassignment.", {
      cause: cooksResult.error,
    });
  if (auditResult.error)
    throw new Error("Unable to load reassignment history.", {
      cause: auditResult.error,
    });

  const executionResult = await listAdminOccurrenceExecutions(
    admin,
    (occurrencesResult.data ?? []).map((occurrence) => occurrence.id),
  );
  if (executionResult.error || !executionResult.data) {
    throw new Error("Unable to load individual visit execution details.", {
      cause: executionResult.error,
    });
  }
  const historyResult = await listAdminOccurrenceHistory(
    admin,
    (occurrencesResult.data ?? []).map((occurrence) => occurrence.id),
  );
  if (historyResult.error || !historyResult.data) {
    throw new Error("Unable to load individual visit history.", {
      cause: historyResult.error,
    });
  }
  const executions = new Map<string, AdminOccurrenceExecution>();
  for (const execution of executionResult.data) {
    if (!execution.occurrence_id || executions.has(execution.occurrence_id)) {
      throw new Error("Individual visit execution identity is inconsistent.");
    }
    executions.set(execution.occurrence_id, execution);
  }
  const now = executionResult.loadedAt;

  const exceptionsResult =
    section === "subscriptions"
      ? await admin
          .rpc(
            "admin_legacy_recurring_occurrence_exceptions",
            {},
            { count: "exact" },
          )
          .eq("status", "open")
          .order("service_date")
          .order("booking_id")
          .range((exceptionPage - 1) * 20, exceptionPage * 20 - 1)
      : { data: [], error: null, count: 0 };
  if (exceptionsResult.error) {
    throw new Error("Unable to load recurring visit exceptions.", {
      cause: exceptionsResult.error,
    });
  }
  const exceptions = exceptionsResult.data ?? [];
  const requestedOccurrenceExceptionPage = Number(
    params.occurrenceExceptionPage,
  );
  const occurrenceExceptionPage =
    Number.isSafeInteger(requestedOccurrenceExceptionPage) &&
    requestedOccurrenceExceptionPage > 0
      ? Math.min(requestedOccurrenceExceptionPage, 100000)
      : 1;
  const occurrenceExceptionsResult =
    section === "subscriptions"
      ? await admin
          .rpc(
            "admin_occurrence_revalidation_exceptions",
            {},
            { count: "exact" },
          )
          .order("service_date")
          .order("start_time")
          .order("id")
          .range(
            (occurrenceExceptionPage - 1) * 20,
            occurrenceExceptionPage * 20 - 1,
          )
      : { data: [], error: null, count: 0 };
  if (occurrenceExceptionsResult.error) {
    throw new Error("Unable to load individual visit revalidation.", {
      cause: occurrenceExceptionsResult.error,
    });
  }
  const occurrenceExceptions = occurrenceExceptionsResult.data ?? [];
  const [occurrenceExceptionCooks, occurrenceExceptionExecutions] =
    await Promise.all([
      occurrenceExceptions.length
        ? admin
            .from("cook_profiles")
            .select("id, display_name, is_active")
            .order("display_name")
        : Promise.resolve({ data: [] as Cook[], error: null }),
      listAdminOccurrenceExecutions(
        admin,
        occurrenceExceptions.map((entry) => entry.id),
      ),
    ]);
  if (occurrenceExceptionCooks.error || occurrenceExceptionExecutions.error) {
    throw new Error("Unable to load individual visit exception details.", {
      cause:
        occurrenceExceptionCooks.error ?? occurrenceExceptionExecutions.error,
    });
  }
  const exceptionTotalPages = Math.max(
    1,
    Math.ceil((exceptionsResult.count ?? 0) / 20),
  );
  const exceptionBookingIds = [
    ...new Set(exceptions.map((entry) => entry.booking_id)),
  ];
  const [exceptionBookings, exceptionCooks] = exceptionBookingIds.length
    ? await Promise.all([
        admin
          .from("customer_bookings")
          .select("id, customer_id, cook_name, start_time")
          .in("id", exceptionBookingIds),
        admin
          .from("cook_profiles")
          .select("id, display_name, is_active")
          .order("display_name"),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (exceptionBookings.error || exceptionCooks.error) {
    throw new Error("Unable to load exception details.", {
      cause: exceptionBookings.error ?? exceptionCooks.error,
    });
  }
  const customerIds = [
    ...new Set(
      (exceptionBookings.data ?? []).map((booking) => booking.customer_id),
    ),
  ];
  const customers = customerIds.length
    ? await admin
        .from("customer_profiles")
        .select("user_id, full_name")
        .in("user_id", customerIds)
    : { data: [], error: null };
  if (customers.error) {
    throw new Error("Unable to load exception customers.", {
      cause: customers.error,
    });
  }

  return (
    <PortalShell kind="admin" section={section}>
      <section
        className="rg-card mt-6 p-5 sm:p-6"
        aria-labelledby="visit-reconciliation"
      >
        <h2 id="visit-reconciliation" className="font-serif text-2xl">
          Visit reconciliation
        </h2>
        <p className="text-muted-foreground mt-2 text-sm">
          Counts cover all visits, not just this page. Dates alone never
          establish an occurrence link. Ambiguous history is retained for
          review.
        </p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {classificationLabels.map(([key, label]) => (
            <div key={key} className="bg-muted rounded-xl p-3">
              <dt className="text-sm">{label}</dt>
              <dd className="mt-1 text-xl font-bold">
                {classifications.get(key)}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      {section === "subscriptions" && (
        <section className="rg-card mt-6 space-y-4 p-6">
          <h2 className="font-serif text-2xl">Visits needing attention</h2>
          <p className="text-muted-foreground text-sm">
            These confirmed visits need review. No booking has been cancelled.
          </p>
          {occurrenceExceptions.map((entry) => (
            <div key={entry.id}>
              <p className="mb-2 text-sm font-semibold">
                Individual visit needs attention: {entry.reason}
              </p>
              <AdminOccurrenceAssignment
                occurrence={entry}
                assignedCook={
                  occurrenceExceptionCooks.data?.find(
                    (cook) => cook.id === entry.assigned_cook_id,
                  )?.display_name ?? null
                }
                bookingConfirmed={entry.booking_status === "confirmed"}
                execution={
                  occurrenceExceptionExecutions.data?.find(
                    (visit) => visit.occurrence_id === entry.id,
                  ) ?? null
                }
                now={now}
              />
            </div>
          ))}
          {(occurrenceExceptionsResult.count ?? 0) > 20 && (
            <nav
              aria-label="Individual visit exception pages"
              className="flex gap-4 text-sm"
            >
              <span>Page {occurrenceExceptionPage}</span>
              {occurrenceExceptionPage > 1 && (
                <Link
                  className="text-primary underline"
                  href={occurrenceExceptionPageHref(
                    occurrenceExceptionPage - 1,
                  )}
                >
                  Previous
                </Link>
              )}
              {occurrenceExceptionPage * 20 <
                (occurrenceExceptionsResult.count ?? 0) && (
                <Link
                  className="text-primary underline"
                  href={occurrenceExceptionPageHref(
                    occurrenceExceptionPage + 1,
                  )}
                >
                  Next
                </Link>
              )}
            </nav>
          )}
          {exceptions.length === 0 ? (
            <p>
              {exceptionPage === 1
                ? "No open legacy visit exceptions."
                : "No exceptions on this page."}
            </p>
          ) : (
            exceptions.map((entry) => {
              const booking = exceptionBookings.data?.find(
                (item) => item.id === entry.booking_id,
              );
              const cook = exceptionCooks.data?.find(
                (item) => item.id === entry.cook_id,
              );
              const customer = customers.data?.find(
                (item) => item.user_id === booking?.customer_id,
              );
              return (
                <article
                  key={`${entry.booking_id}-${entry.service_date}`}
                  className="border-border rounded-xl border p-4"
                >
                  <p className="font-semibold break-words">
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeZone: "Asia/Kolkata",
                    }).format(
                      new Date(`${entry.service_date}T00:00:00+05:30`),
                    )}{" "}
                    · {booking?.start_time.slice(0, 5) ?? "Time unavailable"}{" "}
                    IST · {cook?.display_name ?? "Cook unavailable"}
                  </p>
                  <p className="mt-1 text-sm break-words">
                    Booking {entry.booking_id} · Customer{" "}
                    {customer?.full_name ?? "unavailable"}
                  </p>
                  <p className="mt-1 text-sm">
                    Revalidation: attention needed. {entry.reason}
                  </p>
                  <AdminOccurrenceReassignment
                    bookingId={entry.booking_id}
                    serviceDate={entry.service_date}
                    cooks={(exceptionCooks.data ?? []).filter(
                      (item) => item.is_active,
                    )}
                  />
                </article>
              );
            })
          )}
          {exceptionTotalPages > 1 && (
            <nav
              aria-label="Exception pages"
              className="flex flex-wrap items-center gap-4 text-sm"
            >
              <span>
                Page {exceptionPage} of {exceptionTotalPages}
              </span>
              {exceptionPage > 1 && (
                <Link
                  href={exceptionPageHref(exceptionPage - 1)}
                  className="text-primary underline"
                >
                  Previous
                </Link>
              )}
              {exceptionPage < exceptionTotalPages && (
                <Link
                  href={exceptionPageHref(exceptionPage + 1)}
                  className="text-primary underline"
                >
                  Next
                </Link>
              )}
            </nav>
          )}
        </section>
      )}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          {section === "subscriptions"
            ? "Review weekly and monthly booking series, their start dates, and assigned cooks."
            : "Search bookings by customer, cook, or PIN code, then narrow results by status or booking date."}
        </p>
        <p className="bg-muted rounded-full px-4 py-2 text-sm font-bold">
          {invalidDateRange
            ? "Fix the date range"
            : `${totalCount} matching ${sectionName}`}
        </p>
      </div>

      <form
        method="get"
        className="border-border bg-background mt-6 grid gap-4 rounded-2xl border p-4 sm:p-5"
        aria-label={`Filter ${sectionName}`}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sm:col-span-2 xl:col-span-1">
            <label htmlFor="booking-search" className="text-sm font-bold">
              Search
            </label>
            <input
              id="booking-search"
              name="q"
              type="search"
              maxLength={80}
              defaultValue={filters.search}
              placeholder="Customer, cook, or PIN"
              className="border-border bg-card mt-2 min-h-11 w-full rounded-xl border px-3"
            />
          </div>
          <div>
            <label htmlFor="booking-status" className="text-sm font-bold">
              Status
            </label>
            <select
              id="booking-status"
              name="status"
              defaultValue={filters.status}
              className="border-border bg-card mt-2 min-h-11 w-full rounded-xl border px-3"
            >
              <option value="all">All statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label htmlFor="booking-from" className="text-sm font-bold">
              Booked from
            </label>
            <input
              id="booking-from"
              name="from"
              type="date"
              defaultValue={filters.from}
              className="border-border bg-card mt-2 min-h-11 w-full rounded-xl border px-3"
            />
          </div>
          <div>
            <label htmlFor="booking-to" className="text-sm font-bold">
              Booked through
            </label>
            <input
              id="booking-to"
              name="to"
              type="date"
              defaultValue={filters.to}
              className="border-border bg-card mt-2 min-h-11 w-full rounded-xl border px-3"
            />
          </div>
        </div>
        {invalidDateRange && (
          <p role="alert" className="text-sm font-semibold text-red-800">
            The end date must be the same as or later than the start date.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="bg-primary text-primary-foreground inline-flex min-h-11 items-center rounded-full px-5 py-2.5 font-bold"
          >
            Apply filters
          </button>
          {isFiltered && (
            <Link
              href={`/admin/${section}`}
              className="text-primary inline-flex min-h-11 items-center px-3 font-semibold underline underline-offset-4"
            >
              Clear filters
            </Link>
          )}
        </div>
      </form>

      {invalidDateRange ? (
        <p className="text-muted-foreground border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          Correct the date range above to see matching bookings.
        </p>
      ) : totalCount === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">
            {isFiltered ? "No bookings match these filters" : "No bookings yet"}
          </p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            {isFiltered
              ? "Try a different search or clear the filters to see all bookings."
              : "New customer bookings and their assigned cooks will appear here."}
          </p>
        </div>
      ) : (
        <>
          {bookings.length === 0 ? (
            <p className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
              There are no results on this page. Go to the previous page.
            </p>
          ) : (
            <ol className="mt-8 space-y-4">
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <BookingCard
                    booking={booking}
                    cooks={cooksResult.data}
                    occurrences={occurrencesResult.data.filter(
                      (occurrence) => occurrence.booking_id === booking.id,
                    )}
                    audit={auditResult.data.filter(
                      (entry) => entry.booking_id === booking.id,
                    )}
                    executions={executions}
                    history={historyResult.data}
                    now={now}
                  />
                </li>
              ))}
            </ol>
          )}
          <nav
            aria-label={`${section === "subscriptions" ? "Subscription" : "Booking"} results pages`}
            className="mt-6 flex flex-wrap items-center justify-between gap-3"
          >
            <span className="text-muted-foreground text-sm">
              Page {filters.page} of {totalPages}
            </span>
            <div className="flex gap-2">
              {filters.page > 1 ? (
                <Link
                  href={adminBookingsHref(filters, filters.page - 1, section)}
                  className="border-border inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
                >
                  Previous
                </Link>
              ) : (
                <span className="border-border text-muted-foreground inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold opacity-60">
                  Previous
                </span>
              )}
              {filters.page < totalPages ? (
                <Link
                  href={adminBookingsHref(filters, filters.page + 1, section)}
                  className="border-border inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
                >
                  Next
                </Link>
              ) : (
                <span className="border-border text-muted-foreground inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold opacity-60">
                  Next
                </span>
              )}
            </div>
          </nav>
        </>
      )}
    </PortalShell>
  );
}
