import Link from "next/link";
import { CalendarDays, ChefHat } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { CustomerBookingControls } from "@/components/portals/customer-booking-controls";
import { listCustomerAddresses } from "@/lib/database/customer-addresses";
import { listCustomerBookings } from "@/lib/database/customer-bookings";
import { getNextCookVisit } from "@/lib/cook-schedule";
import { isCustomerBookingChangeAllowed } from "@/lib/customer-booking-management";
import { requireCustomerSession } from "@/lib/supabase/customer-session";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";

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
  const now = new Date();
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
          getNextCookVisit(booking, now) === null)
      );
    }
    return (
      booking.status === "confirmed" && getNextCookVisit(booking, now) !== null
    );
  });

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

      {bookings.length === 0 ? (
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
              ? "Completed and cancelled visits will appear here."
              : "Choose dishes from the menu to start a new home-cooking booking."}
          </p>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {bookings.map((booking) => {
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

            return (
              <li key={booking.id}>
                <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-accent text-xs font-bold tracking-wider uppercase">
                        {view === "history"
                          ? booking.status === "cancelled"
                            ? "Cancelled visit"
                            : "Completed visit"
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
                      {addressLabels.get(booking.address_id) ?? "Saved address"}
                    </p>
                    <p>
                      {booking.assignment_mode === "auto"
                        ? "Automatically assigned"
                        : "Cook selected by you"}
                    </p>
                  </div>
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
                  {view !== "history" && (
                    <CustomerBookingControls
                      key={`${booking.id}-${booking.service_date ?? booking.weekdays?.join("-") ?? ""}-${booking.start_time}`}
                      booking={booking}
                      canChange={isCustomerBookingChangeAllowed(booking, now)}
                    />
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </PortalShell>
  );
}
