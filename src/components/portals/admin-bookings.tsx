import { CalendarDays, ChefHat, MapPin, UserRound } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import {
  listAdminBookings,
  type AdminBooking,
} from "@/lib/database/admin-bookings";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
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
            {booking.status} · Booking #{booking.id.slice(0, 8)}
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
        <div>
          <dt className="text-muted-foreground text-xs font-semibold uppercase">
            Assigned cook ID
          </dt>
          <dd className="mt-1 font-mono text-xs break-all">
            {booking.cook_id}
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
}: {
  admin: SupabaseClient<Database>;
}) {
  const bookingsResult = await listAdminBookings(admin);

  if (bookingsResult.error) {
    throw new Error("Unable to load customer bookings.", {
      cause: bookingsResult.error,
    });
  }

  const bookings = bookingsResult.data ?? [];
  const activeCount = bookings.filter(
    (booking) => booking.status === "confirmed",
  ).length;

  return (
    <PortalShell kind="admin" section="bookings">
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Review every customer booking and the cook assigned to the visit.
        </p>
        <p className="bg-muted rounded-full px-4 py-2 text-sm font-bold">
          {activeCount} active · {bookings.length} total
        </p>
      </div>

      {bookings.length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">No bookings yet</p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            New customer bookings and their assigned cooks will appear here.
          </p>
        </div>
      ) : (
        <ol className="mt-8 space-y-4">
          {bookings.map((booking) => (
            <li key={booking.id}>
              <BookingCard booking={booking} />
            </li>
          ))}
        </ol>
      )}
    </PortalShell>
  );
}
