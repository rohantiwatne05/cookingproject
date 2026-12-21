import Link from "next/link";
import { CalendarDays, ChefHat } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { listCustomerBookings } from "@/lib/database/customer-bookings";
import { getNextCookVisit } from "@/lib/cook-schedule";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

export async function CustomerBookingHistory() {
  const { supabase, userId } = await requireCustomerSession();
  const bookingsResult = await listCustomerBookings(supabase, userId);

  if (bookingsResult.error) {
    throw new Error("Unable to load your booking history.", {
      cause: bookingsResult.error,
    });
  }

  const now = new Date();
  const history = (bookingsResult.data ?? []).filter(
    (booking) =>
      booking.status === "cancelled" ||
      (booking.schedule_type === "one_time" &&
        getNextCookVisit(booking, now) === null),
  );

  return (
    <PortalShell kind="customer" section="booking-history">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        Completed one-time visits and cancelled bookings are kept here. Active
        visits remain in Bookings, while recurring plans appear in
        Subscriptions.
      </p>

      {history.length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">No past bookings</p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            Completed and cancelled visits will appear here.
          </p>
        </div>
      ) : (
        <ol className="divide-border border-border mt-8 divide-y rounded-2xl border">
          {history.map((booking) => (
            <li
              key={booking.id}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
            >
              <div>
                <p className="font-semibold">{booking.cook_name}</p>
                <p className="text-muted-foreground mt-2 flex items-center gap-2 text-sm">
                  <CalendarDays size={15} aria-hidden="true" />
                  {booking.schedule_type === "recurring"
                    ? booking.recurrence_frequency === "monthly"
                      ? "Monthly subscription"
                      : "Weekly subscription"
                    : booking.service_date}
                  {" · "}
                  {booking.start_time.slice(0, 5)} IST
                </p>
              </div>
              <span
                className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${
                  booking.status === "cancelled"
                    ? "text-muted-foreground bg-muted"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                <ChefHat size={14} aria-hidden="true" />
                {booking.status === "cancelled" ? "Cancelled" : "Completed"}
              </span>
            </li>
          ))}
        </ol>
      )}

      <Link
        href="/customer/bookings"
        className="text-primary mt-6 inline-flex font-bold underline underline-offset-4"
      >
        View active bookings
      </Link>
    </PortalShell>
  );
}
