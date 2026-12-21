import Link from "next/link";
import { CalendarDays, ChefHat, MapPin, UserRound } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import {
  listAdminBookingsPage,
  type AdminBooking,
} from "@/lib/database/admin-bookings";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
import {
  adminBookingsHref,
  hasInvalidAdminBookingDateRange,
  parseAdminBookingFilters,
} from "@/lib/admin-booking-filters";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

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

function BookingCard({ booking }: { booking: AdminBooking }) {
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
  const filters = parseAdminBookingFilters((await searchParams) ?? {});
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

  return (
    <PortalShell kind="admin" section={section}>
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
                  <BookingCard booking={booking} />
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
