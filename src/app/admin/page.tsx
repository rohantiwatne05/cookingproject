import Link from "next/link";
import {
  CalendarDays,
  ChefHat,
  CircleAlert,
  ClipboardCheck,
  Headset,
  MapPin,
  Users,
} from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { bookingScheduleLabel } from "@/components/portals/admin-bookings";
import { listAdminBookings } from "@/lib/database/admin-bookings";
import {
  groupActiveCooksByPostalCode,
  listActiveCooks,
} from "@/lib/database/cook-directory";
import { requireAdminSession } from "@/lib/supabase/admin-session";

export default async function AdminOverview() {
  const { admin } = await requireAdminSession();
  const [
    bookingsResult,
    customersResult,
    applicationsResult,
    confirmedBookingsResult,
    completedVisitsResult,
    supportRequestsResult,
    cooksResult,
  ] = await Promise.all([
    listAdminBookings(admin, 5),
    admin
      .from("customer_profiles")
      .select("user_id", { count: "exact", head: true }),
    admin
      .from("cook_applications")
      .select("user_id", { count: "exact", head: true })
      .eq("status", "pending"),
    admin
      .from("customer_bookings")
      .select("id", { count: "exact", head: true })
      .eq("status", "confirmed"),
    admin
      .from("booking_visits")
      .select("id", { count: "exact", head: true })
      .is("occurrence_id", null)
      .not("completed_at", "is", null),
    admin
      .from("cook_support_requests")
      .select("id", { count: "exact", head: true })
      .neq("status", "resolved"),
    listActiveCooks(admin),
  ]);

  if (bookingsResult.error) {
    throw new Error("Unable to load recent bookings.", {
      cause: bookingsResult.error,
    });
  }
  if (customersResult.error) {
    throw new Error("Unable to load customer totals.", {
      cause: customersResult.error,
    });
  }
  if (applicationsResult.error) {
    throw new Error("Unable to load pending cook applications.", {
      cause: applicationsResult.error,
    });
  }
  if (confirmedBookingsResult.error) {
    throw new Error("Unable to load confirmed booking totals.", {
      cause: confirmedBookingsResult.error,
    });
  }
  if (completedVisitsResult.error) {
    throw new Error("Unable to load completed visit totals.", {
      cause: completedVisitsResult.error,
    });
  }
  if (supportRequestsResult.error) {
    throw new Error("Unable to load open support request totals.", {
      cause: supportRequestsResult.error,
    });
  }
  if (cooksResult.error) {
    throw new Error("Unable to load active cooks.", {
      cause: cooksResult.error,
    });
  }

  const recentBookings = bookingsResult.data ?? [];
  const locationGroups = groupActiveCooksByPostalCode(cooksResult.data ?? []);
  const servicePostalGroups = locationGroups.filter(
    (group) => group.postalCode !== "Unassigned PIN code",
  );
  const areasWaitingForCooks = servicePostalGroups.filter(
    (group) => !group.readiness.isReady,
  ).length;
  const metrics = [
    {
      label: "Pending cook applications",
      value: applicationsResult.count ?? 0,
      detail: "Waiting for review",
      href: "/admin/cook-verification",
      icon: ClipboardCheck,
    },
    {
      label: "Confirmed bookings",
      value: confirmedBookingsResult.count ?? 0,
      detail: "Current booking series",
      href: "/admin/bookings?status=confirmed",
      icon: CalendarDays,
    },
    {
      label: "Completed visits",
      value: completedVisitsResult.count ?? 0,
      detail: "Verified by both customer codes",
      href: "/admin/completed-visits",
      icon: CalendarDays,
    },
    {
      label: "Active cooks",
      value: cooksResult.data?.length ?? 0,
      detail: "Approved and available",
      href: "/admin/cooks",
      icon: ChefHat,
    },
    {
      label: "Customers",
      value: customersResult.count ?? 0,
      detail: "Registered accounts",
      href: "/admin/customers",
      icon: Users,
    },
    {
      label: "PIN codes below readiness",
      value: areasWaitingForCooks,
      detail: "Need more active or non-veg cooks",
      href: "/admin/service-areas",
      icon: MapPin,
    },
    {
      label: "Open support requests",
      value: supportRequestsResult.count ?? 0,
      detail: "Need an admin update",
      href: "/admin/support-requests",
      icon: Headset,
    },
  ];

  return (
    <PortalShell kind="admin" section="overview">
      <section
        aria-label="Platform overview"
        className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link
              key={metric.label}
              href={metric.href}
              className="rg-card bg-background hover:border-primary focus-visible:outline-primary/50 p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-muted-foreground text-sm font-semibold">
                  {metric.label}
                </p>
                <span className="bg-sage-soft text-primary grid size-10 shrink-0 place-items-center rounded-full">
                  <Icon size={19} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-5 font-serif text-4xl tabular-nums">
                {metric.value}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {metric.detail}
              </p>
            </Link>
          );
        })}
      </section>

      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="border-border bg-background min-w-0 rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="bg-sun-soft/70 text-warning-foreground grid size-10 shrink-0 place-items-center rounded-full">
                <CalendarDays size={19} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-serif text-2xl">
                  Recent customer bookings
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  The five latest bookings
                </p>
              </div>
            </div>
            <Link
              href="/admin/bookings"
              className="text-primary inline-flex min-h-11 items-center font-bold underline underline-offset-4"
            >
              View all
            </Link>
          </div>
          {recentBookings.length === 0 ? (
            <p className="border-border text-muted-foreground mt-5 rounded-xl border border-dashed p-4 leading-relaxed">
              New customer bookings and their assigned cooks will appear here.
            </p>
          ) : (
            <ol className="mt-4 divide-y">
              {recentBookings.map((booking) => (
                <li key={booking.id} className="py-4 first:pt-2 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold break-words">
                        {booking.customer?.full_name ??
                          "Customer profile unavailable"}
                      </h3>
                      <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <ChefHat size={15} aria-hidden="true" />
                          {booking.cook_name || "Cook not assigned"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {booking.status === "confirmed"
                            ? "Confirmed"
                            : "Cancelled"}
                        </span>
                      </p>
                      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                        {bookingScheduleLabel(booking)} ·{" "}
                        {booking.start_time.slice(0, 5)}–
                        {booking.end_time.slice(0, 5)} IST
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="border-border bg-background rounded-2xl border p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="bg-sage-soft text-primary grid size-10 place-items-center rounded-full">
              <CircleAlert size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-2xl">Booking readiness</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Active cooks grouped by service PIN code
              </p>
            </div>
          </div>
          {servicePostalGroups.length === 0 ? (
            <p className="text-muted-foreground mt-5 leading-relaxed">
              Approved cooks and service coverage will appear here.
            </p>
          ) : areasWaitingForCooks === 0 ? (
            <p className="mt-5 leading-relaxed">
              All {servicePostalGroups.length} PIN-code groups meet the cook
              readiness requirements.
            </p>
          ) : (
            <p className="mt-5 leading-relaxed">
              {areasWaitingForCooks} of {servicePostalGroups.length} PIN-code
              groups still need more active cooks or non-veg coverage.
            </p>
          )}
          <Link
            href="/admin/service-areas"
            className="border-primary text-primary mt-5 inline-flex min-h-11 items-center rounded-full border px-5 font-bold"
          >
            Review service areas
          </Link>
        </section>
      </div>
    </PortalShell>
  );
}
