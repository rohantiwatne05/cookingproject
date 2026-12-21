import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChefHat,
  MapPin,
  ShoppingBasket,
  Utensils,
} from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { listCustomerAddresses } from "@/lib/database/customer-addresses";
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

function formatVisitDate(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function formatVisitTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2020, 0, 1, hours, minutes)));
}

export default async function CustomerDashboard() {
  const { supabase, userId } = await requireCustomerSession();
  const [profileResult, addressesResult, bookingsResult] = await Promise.all([
    supabase
      .from("customer_profiles")
      .select("full_name")
      .eq("user_id", userId)
      .maybeSingle(),
    listCustomerAddresses(supabase, userId),
    listCustomerBookings(supabase, userId),
  ]);

  if (profileResult.error) {
    throw new Error("Unable to load your customer profile.", {
      cause: profileResult.error,
    });
  }
  if (!profileResult.data) {
    throw new Error("The customer profile for this account was not found.");
  }
  if (addressesResult.error) {
    throw new Error("Unable to load your saved addresses.", {
      cause: addressesResult.error,
    });
  }
  if (bookingsResult.error) {
    throw new Error("Unable to load your bookings.", {
      cause: bookingsResult.error,
    });
  }

  const addresses = addressesResult.data ?? [];
  const bookings = bookingsResult.data ?? [];
  const activeBookings = bookings.filter(
    (booking) => booking.status === "confirmed",
  );
  const now = new Date();
  const upcoming = activeBookings
    .map((booking) => ({
      booking,
      visit: getNextCookVisit(booking, now),
    }))
    .filter(
      (
        entry,
      ): entry is {
        booking: (typeof activeBookings)[number];
        visit: NonNullable<ReturnType<typeof getNextCookVisit>>;
      } => entry.visit !== null,
    )
    .sort((left, right) => left.visit.startAt - right.visit.startAt);
  const nextBooking = upcoming[0];
  const defaultAddress =
    addresses.find((address) => address.is_default) ?? addresses[0];

  return (
    <PortalShell kind="customer" section="dashboard">
      <div className="text-primary-foreground relative mt-8 overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,#154d38_0%,#1f6b4f_62%,#2e8060_100%)] p-7 shadow-[0_24px_70px_rgba(31,107,79,0.18)] sm:p-9">
        <span
          className="pointer-events-none absolute -top-20 -right-20 size-64 rounded-full border border-white/15 bg-white/[0.06]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute -bottom-28 -left-16 size-56 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-on-primary-subtle text-xs font-bold tracking-[0.18em] uppercase">
              Welcome back, {profileResult.data.full_name}
            </p>
            <h2 className="mt-3 max-w-2xl font-serif text-3xl leading-[1.08] sm:text-5xl">
              What would feel good at your table today?
            </h2>
            <p className="text-on-primary-soft mt-3 max-w-xl leading-relaxed">
              Choose familiar dishes, schedule a home cook, and keep every visit
              easy to manage.
            </p>
          </div>
          <Link
            href="/customer/menu"
            className="relative inline-flex min-h-14 shrink-0 items-center justify-center gap-2 rounded-full bg-[#c8401f] px-7 py-4 font-extrabold tracking-tight text-white shadow-[0_14px_34px_rgba(91,37,18,0.28),inset_0_1px_0_rgba(255,255,255,0.25)] transition-transform hover:-translate-y-0.5 hover:bg-[#d84a28] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fff3df]"
          >
            Choose your menu <ArrowRight size={19} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Link
          href="/customer/bookings"
          className="border-border bg-background hover:border-accent rounded-2xl border p-6 shadow-[0_8px_24px_rgba(24,58,60,0.05)] transition-all hover:-translate-y-0.5"
        >
          <span className="grid size-10 place-items-center rounded-full bg-[#f9ded7] text-[#c55f4d]">
            <CalendarDays size={19} aria-hidden="true" />
          </span>
          <p className="mt-5 font-serif text-3xl">{activeBookings.length}</p>
          <p className="text-muted-foreground mt-1 text-sm">Active bookings</p>
        </Link>
        <Link
          href="/customer/addresses"
          className="border-border bg-background hover:border-primary rounded-2xl border p-6 shadow-[0_8px_24px_rgba(24,58,60,0.05)] transition-all hover:-translate-y-0.5"
        >
          <span className="text-primary grid size-10 place-items-center rounded-full bg-[#d9efeb]">
            <MapPin size={19} aria-hidden="true" />
          </span>
          <p className="mt-5 font-serif text-3xl">{addresses.length}</p>
          <p className="text-muted-foreground mt-1 text-sm">Saved addresses</p>
        </Link>
        <Link
          href="/customer/bookings"
          className="border-border bg-background hover:border-saffron rounded-2xl border p-6 shadow-[0_8px_24px_rgba(24,58,60,0.05)] transition-all hover:-translate-y-0.5"
        >
          <span className="text-primary grid size-10 place-items-center rounded-full bg-[#d8eeec]">
            <ChefHat size={19} aria-hidden="true" />
          </span>
          <p className="mt-5 font-serif text-3xl">{upcoming.length}</p>
          <p className="text-muted-foreground mt-1 text-sm">Upcoming visits</p>
        </Link>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <section
          className="border-border bg-background rounded-2xl border p-6 shadow-[0_8px_28px_rgba(24,58,60,0.045)] sm:p-7"
          aria-labelledby="next-visit-heading"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 id="next-visit-heading" className="font-serif text-2xl">
              Next cooking visit
            </h2>
            <Link
              href="/customer/bookings"
              className="text-primary text-sm font-bold underline underline-offset-4"
            >
              All bookings
            </Link>
          </div>

          {nextBooking ? (
            <div className="mt-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-accent text-xs font-bold tracking-wider uppercase">
                    Confirmed · {nextBooking.booking.cook_name}
                  </p>
                  <p className="mt-2 font-serif text-2xl">
                    {formatVisitDate(nextBooking.visit.startAt)}
                  </p>
                  <p className="text-muted-foreground mt-1">
                    {formatVisitTime(nextBooking.booking.start_time)}–
                    {formatVisitTime(nextBooking.booking.end_time)} IST
                  </p>
                </div>
                <span className="bg-muted text-primary rounded-full px-3 py-2 text-sm font-semibold">
                  {nextBooking.booking.party_size}{" "}
                  {nextBooking.booking.party_size === 1 ? "person" : "people"}
                </span>
              </div>
              <p className="text-muted-foreground mt-5 border-t pt-4 text-sm leading-relaxed">
                {nextBooking.booking.schedule_type === "recurring"
                  ? nextBooking.booking.recurrence_frequency === "monthly"
                    ? `Monthly · day ${nextBooking.booking.subscription_start_date?.slice(-2) ?? "—"} (month-end if needed)`
                    : `Weekly · ${(nextBooking.booking.weekdays ?? [])
                        .map((day) => weekdayNames[day])
                        .join(", ")}`
                  : "One-time visit"}
              </p>
            </div>
          ) : (
            <div className="bg-muted mt-6 rounded-xl p-5">
              <p className="font-semibold">No upcoming visit</p>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                Browse the menu and select your dishes to begin a booking.
              </p>
              <Link
                href="/customer/menu"
                className="text-primary mt-4 inline-flex items-center gap-2 font-bold"
              >
                Choose your menu <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>

        <section
          className="border-border rounded-2xl border bg-[linear-gradient(145deg,#fff9f5_0%,#fbe6df_100%)] p-6 shadow-[0_8px_28px_rgba(24,58,60,0.045)] sm:p-7"
          aria-labelledby="service-address-heading"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 id="service-address-heading" className="font-serif text-2xl">
              Service address
            </h2>
            <MapPin className="text-primary" size={20} aria-hidden="true" />
          </div>
          {defaultAddress ? (
            <div className="mt-6">
              <p className="font-bold">{defaultAddress.label}</p>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {defaultAddress.address_line_1}
                {defaultAddress.address_line_2
                  ? `, ${defaultAddress.address_line_2}`
                  : ""}
                <br />
                {defaultAddress.city}, {defaultAddress.state}{" "}
                {defaultAddress.postal_code}
              </p>
              <Link
                href="/customer/addresses"
                className="text-primary mt-5 inline-flex font-bold underline underline-offset-4"
              >
                Manage addresses
              </Link>
            </div>
          ) : (
            <div className="bg-muted mt-6 rounded-xl p-5">
              <p className="font-semibold">No address saved</p>
              <p className="text-muted-foreground mt-2 text-sm">
                Add the place where your cook will prepare meals.
              </p>
              <Link
                href="/customer/addresses"
                className="text-primary mt-4 inline-flex font-bold"
              >
                Add an address <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
      </div>

      <section className="mt-8" aria-labelledby="quick-actions-heading">
        <h2 id="quick-actions-heading" className="font-serif text-2xl">
          Quick actions
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Link
            href="/customer/menu"
            className="border-border bg-background hover:border-primary hover:bg-sage-soft/25 group flex items-center gap-4 rounded-2xl border p-5 shadow-[0_5px_18px_rgba(24,58,60,0.04)] transition-all hover:-translate-y-0.5"
          >
            <span className="bg-muted text-primary grid size-12 place-items-center rounded-full">
              <ShoppingBasket size={21} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Choose dishes</span>
              <span className="text-muted-foreground mt-1 block text-sm">
                Build a home-cooking menu for your next visit.
              </span>
            </span>
            <ArrowRight
              size={18}
              className="text-muted-foreground group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
          <Link
            href="/customer/bookings"
            className="border-border bg-background hover:border-accent hover:bg-peach-soft/20 group flex items-center gap-4 rounded-2xl border p-5 shadow-[0_5px_18px_rgba(24,58,60,0.04)] transition-all hover:-translate-y-0.5"
          >
            <span className="bg-muted text-primary grid size-12 place-items-center rounded-full">
              <Utensils size={21} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Manage bookings</span>
              <span className="text-muted-foreground mt-1 block text-sm">
                Review schedules, cooks, and selected menus.
              </span>
            </span>
            <ArrowRight
              size={18}
              className="text-muted-foreground group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        </div>
      </section>
    </PortalShell>
  );
}
