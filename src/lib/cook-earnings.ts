import type { CustomerBooking } from "@/lib/database/customer-bookings";
import { formatIndianRupees, getBookingPricing } from "@/lib/pricing";
import { getMonthlyVisitDates } from "@/lib/booking-recurrence";
import { getCustomerBookingPartySizeForAvailability } from "@/lib/customer-booking-management";
import {
  defaultServiceBasePrices,
  type ServiceBasePrices,
} from "@/lib/pricing";
import {
  getBookingDurationMinutes,
  type BookingFrequency,
} from "@/lib/validation/customer-booking";

const INDIA_OFFSET_MINUTES = 5 * 60 + 30;
const DAY_MS = 86_400_000;

export type CookEarningEntry = {
  bookingId: string;
  completedAt: string;
  frequency: BookingFrequency;
  payoutAmount: number;
};

export type CookEarningsSummary = {
  completedVisits: number;
  earnedAmount: number;
  pendingAmount: number;
  entries: CookEarningEntry[];
};

function indiaTimestamp(date: string, time: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, second = 0] = time.split(":").map(Number);
  return (
    Date.UTC(year, month - 1, day, hour, minute, second) -
    INDIA_OFFSET_MINUTES * 60_000
  );
}

function dateKey(date: Date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function recurringCompletionDates(
  booking: CustomerBooking,
  asOf: Date,
): string[] {
  if (!booking.subscription_start_date) return [];
  if (
    booking.recurrence_frequency === "monthly" ||
    (booking.recurrence_frequency === null && booking.weekdays === null)
  ) {
    const asOfIndiaDate = asOf.getTime() + INDIA_OFFSET_MINUTES * 60_000;
    const throughDate = dateKey(new Date(asOfIndiaDate));
    return getMonthlyVisitDates(
      booking.subscription_start_date,
      throughDate,
    ).filter(
      (date) => indiaTimestamp(date, booking.end_time) <= asOf.getTime(),
    );
  }
  if (!booking.weekdays?.length) return [];

  const [year, month, day] = booking.subscription_start_date
    .split("-")
    .map(Number);
  const startAt = Date.UTC(year, month - 1, day);
  const asOfIndiaDate = asOf.getTime() + INDIA_OFFSET_MINUTES * 60_000;
  const dates: string[] = [];

  for (let cursor = startAt; cursor <= asOfIndiaDate; cursor += DAY_MS) {
    const candidate = new Date(cursor);
    const weekday = candidate.getUTCDay() || 7;
    if (!booking.weekdays.includes(weekday)) continue;
    const candidateDate = dateKey(candidate);
    if (indiaTimestamp(candidateDate, booking.end_time) <= asOf.getTime()) {
      dates.push(candidateDate);
    }
  }

  return dates;
}

function getPricingForBooking(
  booking: CustomerBooking,
  frequency: BookingFrequency,
  basePrices: ServiceBasePrices,
) {
  const partySize = getCustomerBookingPartySizeForAvailability(booking);
  const durationMinutes =
    partySize === null ? null : getBookingDurationMinutes(partySize);

  return getBookingPricing(frequency, durationMinutes ?? 60, basePrices);
}

export function calculateCookEarnings(
  bookings: CustomerBooking[],
  payoutPercentage: number,
  asOf = new Date(),
  basePrices: ServiceBasePrices = defaultServiceBasePrices,
): CookEarningsSummary {
  const entries: CookEarningEntry[] = [];

  for (const booking of bookings.filter(
    (item) => item.status === "confirmed",
  )) {
    const frequency: BookingFrequency =
      booking.schedule_type === "one_time"
        ? "one_time"
        : booking.recurrence_frequency === "monthly" ||
            (booking.recurrence_frequency === null && booking.weekdays === null)
          ? "monthly"
          : "weekly";
    const pricing = getPricingForBooking(booking, frequency, basePrices);

    if (frequency === "one_time") {
      if (
        !booking.service_date ||
        indiaTimestamp(booking.service_date, booking.end_time) > asOf.getTime()
      ) {
        continue;
      }
      entries.push({
        bookingId: booking.id,
        completedAt: booking.service_date,
        frequency: "one_time",
        payoutAmount: Math.round(
          (pricing.launchPrice * payoutPercentage) / 100,
        ),
      });
      continue;
    }

    const completedDates = recurringCompletionDates(booking, asOf);
    const perVisitAmount =
      frequency === "monthly"
        ? pricing.launchPrice
        : pricing.launchPrice / Math.max(booking.weekdays?.length ?? 1, 1);
    for (const completedAt of completedDates) {
      entries.push({
        bookingId: booking.id,
        completedAt,
        frequency,
        payoutAmount: Math.round((perVisitAmount * payoutPercentage) / 100),
      });
    }
  }

  entries.sort((left, right) =>
    right.completedAt.localeCompare(left.completedAt),
  );
  const earnedAmount = entries.reduce(
    (total, entry) => total + entry.payoutAmount,
    0,
  );
  const pendingAmount = bookings
    .filter((booking) => booking.status === "confirmed")
    .reduce((total, booking) => {
      const frequency: BookingFrequency =
        booking.schedule_type === "one_time"
          ? "one_time"
          : booking.recurrence_frequency === "monthly" ||
              (booking.recurrence_frequency === null &&
                booking.weekdays === null)
            ? "monthly"
            : "weekly";
      const pricing = getPricingForBooking(booking, frequency, basePrices);
      if (frequency === "one_time") {
        if (
          booking.service_date &&
          indiaTimestamp(booking.service_date, booking.end_time) <=
            asOf.getTime()
        ) {
          return total;
        }
        return (
          total + Math.round((pricing.launchPrice * payoutPercentage) / 100)
        );
      }

      const perVisit =
        frequency === "monthly"
          ? pricing.launchPrice
          : pricing.launchPrice / Math.max(booking.weekdays?.length ?? 1, 1);
      return total + Math.round((perVisit * payoutPercentage) / 100);
    }, 0);

  return {
    completedVisits: entries.length,
    earnedAmount,
    pendingAmount,
    entries,
  };
}

export function formatEarningAmount(amount: number) {
  return formatIndianRupees(amount);
}
