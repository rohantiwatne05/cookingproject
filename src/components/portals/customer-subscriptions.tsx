import Link from "next/link";
import { ArrowRight, CalendarDays, ChefHat } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { listCustomerBookings } from "@/lib/database/customer-bookings";
import { getNextCookVisit } from "@/lib/cook-schedule";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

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

export async function CustomerSubscriptions() {
  const { supabase, userId } = await requireCustomerSession();
  const bookingsResult = await listCustomerBookings(supabase, userId);

  if (bookingsResult.error) {
    throw new Error("Unable to load your subscriptions.", {
      cause: bookingsResult.error,
    });
  }

  const subscriptions = (bookingsResult.data ?? []).filter(
    (booking) =>
      booking.schedule_type === "recurring" && booking.status === "confirmed",
  );
  const now = new Date();

  return (
    <PortalShell kind="customer" section="subscriptions">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        A compact overview of your recurring cooking visits. Open Bookings to
        change timing, cook, address, or cancel a plan.
      </p>

      {subscriptions.length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-serif text-2xl">No active subscriptions</p>
          <p className="text-muted-foreground mt-2 max-w-xl leading-relaxed">
            Choose dishes from the menu and select a weekly or monthly visit
            during scheduling.
          </p>
          <Link
            href="/customer/menu"
            className="bg-primary text-primary-foreground mt-5 inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-3 font-bold"
          >
            Choose your menu <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <ol className="divide-border border-border mt-8 divide-y rounded-2xl border">
          {subscriptions.map((subscription) => {
            const visit = getNextCookVisit(subscription, now);
            return (
              <li
                key={subscription.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
              >
                <div className="min-w-0">
                  <p className="text-accent text-xs font-bold tracking-wider uppercase">
                    {subscription.recurrence_frequency === "monthly"
                      ? "Monthly subscription"
                      : "Weekly subscription"}
                  </p>
                  <p className="mt-2 flex items-center gap-2 font-semibold">
                    <ChefHat size={17} aria-hidden="true" />
                    {subscription.cook_name}
                  </p>
                  <p className="text-muted-foreground mt-2 flex items-center gap-2 text-sm">
                    <CalendarDays size={15} aria-hidden="true" />
                    {subscription.recurrence_frequency === "monthly"
                      ? `Day ${subscription.subscription_start_date?.slice(-2) ?? "—"} each month · month-end if needed`
                      : (subscription.weekdays ?? [])
                          .map((day) => weekdayNames[day])
                          .join(", ")}
                    {" · "}
                    {subscription.start_time.slice(0, 5)} IST
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {visit
                      ? `Next visit ${new Intl.DateTimeFormat("en-IN", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          timeZone: "Asia/Kolkata",
                        }).format(visit.startAt)}`
                      : "Next visit is being scheduled"}
                  </p>
                </div>
                <Link
                  href="/customer/bookings"
                  className="border-primary text-primary inline-flex min-h-11 items-center justify-center rounded-full border px-4 py-2.5 text-sm font-bold"
                >
                  Manage in Bookings
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </PortalShell>
  );
}
