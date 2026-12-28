import {
  CalendarDays,
  ChefHat,
  CircleCheck,
  LoaderCircle,
  MapPin,
  ShoppingBasket,
  UsersRound,
} from "lucide-react";
import type { CustomerAddress } from "@/lib/database/customer-addresses";
import type { BookingQuotePreview } from "@/lib/database/customer-bookings";
import { formatIndianRupees, type ServicePricingPlan } from "@/lib/pricing";
import {
  weeklyScheduleOptions,
  type BookingFrequency,
  type BookingMenuItemSnapshot,
} from "@/lib/validation/customer-booking";

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T00:00:00+05:30`));
}

export function BookingReviewSummary({
  address,
  frequency,
  serviceDate,
  subscriptionStartDate,
  weeklySchedule,
  firstRecurringVisitDate,
  startTime,
  endTime,
  partySize,
  durationMinutes,
  menuItems,
  cookName,
  autoAssigned,
  pricing,
  reviewedQuote,
  isPending,
  onConfirm,
  onEdit,
}: {
  address: CustomerAddress;
  frequency: BookingFrequency;
  serviceDate: string;
  subscriptionStartDate: string;
  weeklySchedule: "weekdays" | "weekends" | null;
  firstRecurringVisitDate: string | null;
  startTime: string;
  endTime: string;
  partySize: number;
  durationMinutes: number;
  menuItems: BookingMenuItemSnapshot[];
  cookName: string | null;
  autoAssigned: boolean;
  pricing: ServicePricingPlan;
  reviewedQuote?: BookingQuotePreview | null;
  isPending: boolean;
  onConfirm: () => void;
  onEdit: () => void;
}) {
  const selectedWeeklySchedule = weeklyScheduleOptions.find(
    ({ value }) => value === weeklySchedule,
  );
  const timing =
    frequency === "one_time"
      ? formatDate(serviceDate)
      : frequency === "weekly"
        ? `${selectedWeeklySchedule?.label ?? "Weekly"} · Starts ${formatDate(subscriptionStartDate)}`
        : `Monthly · ${formatDate(subscriptionStartDate)} each month`;

  return (
    <section
      aria-labelledby="booking-review-heading"
      className="border-primary bg-muted mt-8 rounded-2xl border p-5 sm:p-7"
    >
      <p className="text-accent text-xs font-bold tracking-[0.16em] uppercase">
        Final check
      </p>
      <h2 id="booking-review-heading" className="mt-2 font-serif text-3xl">
        Review your booking
      </h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Confirm these details before RasoiGo reserves the cook for your visit.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="border-border bg-background rounded-xl border p-4">
          <p className="text-muted-foreground flex items-center gap-2 text-xs font-bold uppercase">
            <CalendarDays size={15} aria-hidden="true" /> Schedule
          </p>
          <p className="mt-2 font-semibold">{timing}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {startTime}–{endTime} IST
          </p>
          {frequency === "monthly" && (
            <p className="text-muted-foreground mt-2 text-sm">
              This is one visit per month, not a 26- or 52-visit package.
            </p>
          )}
          {frequency !== "one_time" && firstRecurringVisitDate && (
            <p className="text-primary mt-2 text-sm font-semibold">
              First visit: {formatDate(firstRecurringVisitDate)}
            </p>
          )}
        </div>

        <div className="border-border bg-background rounded-xl border p-4">
          <p className="text-muted-foreground flex items-center gap-2 text-xs font-bold uppercase">
            <ChefHat size={15} aria-hidden="true" /> Cook
          </p>
          <p className="mt-2 font-semibold">
            {autoAssigned ? "Best available cook" : cookName}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            {autoAssigned
              ? "Assigned automatically when the booking is confirmed."
              : "Selected and rechecked at confirmation."}
          </p>
        </div>

        <div className="border-border bg-background rounded-xl border p-4">
          <p className="text-muted-foreground flex items-center gap-2 text-xs font-bold uppercase">
            <MapPin size={15} aria-hidden="true" /> Cooking address
          </p>
          <p className="mt-2 font-semibold">{address.label}</p>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            {address.address_line_1}
            {address.address_line_2 ? `, ${address.address_line_2}` : ""}
            <br />
            {address.city} {address.postal_code}
          </p>
        </div>

        <div className="border-border bg-background rounded-xl border p-4">
          <p className="text-muted-foreground flex items-center gap-2 text-xs font-bold uppercase">
            <UsersRound size={15} aria-hidden="true" /> Household
          </p>
          <p className="mt-2 font-semibold">
            {partySize} {partySize === 1 ? "person" : "people"}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Cooking duration: {durationMinutes} minutes.
          </p>
        </div>
      </div>

      <div className="border-border bg-background mt-4 rounded-xl border p-4">
        <p className="text-muted-foreground flex items-center gap-2 text-xs font-bold uppercase">
          <ShoppingBasket size={15} aria-hidden="true" /> Selected menu
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {menuItems.map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              className="bg-muted rounded-full px-3 py-1.5 text-sm"
            >
              {item.name}
              {item.kind === "extra" ? " · extra" : ""}
            </li>
          ))}
        </ul>
      </div>

      <div className="border-border bg-background mt-4 rounded-xl border p-4">
        <div>
          <p className="text-sm font-bold">
            Estimated service price · {pricing.name}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Groceries are provided by you and are not included.
          </p>
        </div>
        {reviewedQuote && frequency === "one_time" ? (
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt>Base service price (60 minutes)</dt>
              <dd>{formatIndianRupees(reviewedQuote.base_price)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Duration adjustment</dt>
              <dd>
                {formatIndianRupees(
                  reviewedQuote.per_visit_price - reviewedQuote.base_price,
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t pt-2 font-bold">
              <dt>Estimated total · 1 visit</dt>
              <dd>{formatIndianRupees(reviewedQuote.total)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-foreground mt-3 font-serif text-3xl font-bold">
            {formatIndianRupees(pricing.launchPrice)}
          </p>
        )}
      </div>

      <p className="text-muted-foreground mt-4 text-sm leading-relaxed">
        {reviewedQuote && frequency === "one_time"
          ? "The price is checked again and saved when you confirm. "
          : "This estimate is not saved with your booking. "}
        Taxes and fees are not included. Payment is not collected yet;
        confirming reserves the cook without a charge now.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending}
          className="bg-primary text-primary-foreground inline-flex min-h-11 items-center gap-2 rounded-full px-6 py-3 font-bold disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isPending ? (
            <>
              Confirming booking
              <LoaderCircle
                size={17}
                className="animate-spin"
                aria-hidden="true"
              />
            </>
          ) : (
            <>
              Confirm booking
              <CircleCheck size={17} aria-hidden="true" />
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={isPending}
          className="border-border min-h-11 rounded-full border px-5 py-3 text-sm font-bold disabled:opacity-70"
        >
          Edit details
        </button>
      </div>
    </section>
  );
}
