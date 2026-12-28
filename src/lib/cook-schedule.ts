import type { CookBookingRecord } from "@/lib/database/cook-bookings";
import { getMonthlyVisitDate, getMonthOffset } from "@/lib/booking-recurrence";

export type CookVisitWindow = {
  serviceDate: string;
  startAt: number;
  endAt: number;
};

const INDIA_OFFSET_MINUTES = 5 * 60 + 30;

function getIndiaDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

function toIndiaTimestamp(date: string, time: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, second = 0] = time.split(":").map(Number);

  return (
    Date.UTC(year, month - 1, day, hour, minute, second) -
    INDIA_OFFSET_MINUTES * 60_000
  );
}

function toDateKey(date: Date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function getIndiaDateKey(now: Date) {
  const date = getIndiaDate(now);
  return toDateKey(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export function getCookVisitWindowForDate(
  booking: Pick<CookBookingRecord, "start_time" | "end_time">,
  serviceDate: string,
): CookVisitWindow {
  return {
    serviceDate,
    startAt: toIndiaTimestamp(serviceDate, booking.start_time),
    endAt: toIndiaTimestamp(serviceDate, booking.end_time),
  };
}

function getDateNumber(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function getNextCookVisit(
  booking: Pick<
    CookBookingRecord,
    | "schedule_type"
    | "recurrence_frequency"
    | "service_date"
    | "subscription_start_date"
    | "weekdays"
    | "start_time"
    | "end_time"
  >,
  now: Date,
): CookVisitWindow | null {
  if (booking.schedule_type === "one_time") {
    if (!booking.service_date) return null;

    const visit = getCookVisitWindowForDate(booking, booking.service_date);

    return visit.endAt > now.getTime() ? visit : null;
  }

  if (booking.schedule_type !== "recurring") {
    return null;
  }

  const todayKey = getIndiaDateKey(now);
  const todayUtc = getDateNumber(todayKey);
  const seriesStart =
    booking.subscription_start_date === null
      ? todayUtc
      : getDateNumber(booking.subscription_start_date);
  const searchStart = Math.max(todayUtc, seriesStart);

  if (
    booking.recurrence_frequency === "monthly" ||
    (booking.recurrence_frequency === null && booking.weekdays === null)
  ) {
    const startDate = booking.subscription_start_date ?? todayKey;
    const firstMonth = Math.max(0, getMonthOffset(startDate, todayKey) ?? 0);

    for (
      let monthOffset = firstMonth;
      monthOffset <= firstMonth + 1;
      monthOffset += 1
    ) {
      const date = getMonthlyVisitDate(startDate, monthOffset);
      if (!date || date < todayKey) continue;

      const visit = getCookVisitWindowForDate(booking, date);
      if (visit.endAt > now.getTime()) return visit;
    }

    return null;
  }

  if (!booking.weekdays?.length) return null;

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(searchStart + offset * 86_400_000);
    const weekday = candidate.getUTCDay() || 7;
    if (!booking.weekdays.includes(weekday)) continue;

    const dateKey = toDateKey(candidate);
    const visit = getCookVisitWindowForDate(booking, dateKey);
    if (visit.endAt > now.getTime()) return visit;
  }

  return null;
}
