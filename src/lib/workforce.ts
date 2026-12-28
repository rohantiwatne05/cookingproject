import { getNextCookVisit } from "@/lib/cook-schedule";
import type { Database } from "@/types/database";

type Cook = Database["public"]["Tables"]["cook_profiles"]["Row"];
type Booking = Database["public"]["Tables"]["customer_bookings"]["Row"];
type Leave = Database["public"]["Tables"]["cook_leave_requests"]["Row"];

export type WorkforceCook = Pick<
  Cook,
  | "id"
  | "display_name"
  | "is_active"
  | "service_postal_codes"
  | "available_weekdays"
  | "available_from"
  | "available_to"
  | "evening_available_from"
  | "evening_available_to"
>;

export type WorkforceBooking = Pick<
  Booking,
  | "cook_id"
  | "schedule_type"
  | "recurrence_frequency"
  | "service_date"
  | "subscription_start_date"
  | "weekdays"
  | "start_time"
  | "end_time"
>;

export type WorkforceLeave = Pick<
  Leave,
  "cook_id" | "leave_date" | "start_time" | "end_time" | "status"
>;

export type WorkforceOccurrence =
  Database["public"]["Functions"]["admin_workforce_occurrences"]["Returns"][number];

export function applyWorkforceAssignments(
  date: string,
  bookings: readonly (WorkforceBooking & { id: string })[],
  assignments: readonly {
    booking_id: string;
    service_date: string;
    assigned_cook_id: string;
  }[],
): WorkforceBooking[] {
  const cooksByBooking = new Map(
    assignments
      .filter((assignment) => assignment.service_date === date)
      .map((assignment) => [
        assignment.booking_id,
        assignment.assigned_cook_id,
      ]),
  );
  return bookings.map((booking) => ({
    ...booking,
    cook_id: cooksByBooking.get(booking.id) ?? booking.cook_id,
  }));
}

type Interval = { start: number; end: number; occurrenceId?: string };

function timestamp(date: string, time: string) {
  const value = Date.parse(
    `${date}T${time.length === 5 ? `${time}:00` : time}+05:30`,
  );
  if (!Number.isFinite(value))
    throw new Error("Invalid workforce schedule time.");
  return value;
}

function overlap(left: Interval, right: Interval) {
  return left.start < right.end && right.start < left.end;
}

function occurrenceInterval(occurrence: WorkforceOccurrence): Interval {
  const start = Date.parse(occurrence.interval_start);
  const end = Date.parse(occurrence.interval_end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error("Invalid individual visit interval.");
  }
  return { start, end, occurrenceId: occurrence.id };
}

export function summarizeOccurrenceDemand(
  occurrences: readonly WorkforceOccurrence[],
  date: string,
  hour: number,
  areaId: string | null,
) {
  const start = timestamp(date, `${String(hour).padStart(2, "0")}:00`);
  const slot = { start, end: start + 60 * 60 * 1000 };
  const assigned: Interval[] = [];
  let unassignedPlanned = 0;
  for (const occurrence of occurrences) {
    if (occurrence.status === "cancelled") continue;
    if (areaId !== null && occurrence.service_area_id !== areaId) continue;
    const interval = occurrenceInterval(occurrence);
    if (!overlap(interval, slot)) continue;
    if (
      occurrence.interval_source !== "actual" &&
      occurrence.status === "planned" &&
      occurrence.assigned_cook_id === null
    ) {
      unassignedPlanned += 1;
    } else if (
      (occurrence.status === "scheduled" ||
        occurrence.status === "completed" ||
        occurrence.interval_source === "actual") &&
      occurrence.assigned_cook_id !== null
    ) {
      assigned.push(interval);
    }
  }
  const events = assigned.flatMap((interval) => [
    { at: Math.max(interval.start, slot.start), change: 1 },
    { at: Math.min(interval.end, slot.end), change: -1 },
  ]);
  events.sort(
    (left, right) => left.at - right.at || left.change - right.change,
  );
  let concurrent = 0;
  let peak = 0;
  for (const event of events) {
    concurrent += event.change;
    peak = Math.max(peak, concurrent);
  }
  return { assigned: assigned.length, unassignedPlanned, peak };
}

function coveredMilliseconds(intervals: Interval[]) {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  let total = 0;
  let previous: Interval | undefined;
  for (const interval of sorted) {
    if (!previous || interval.start > previous.end) {
      if (previous) total += previous.end - previous.start;
      previous = { ...interval };
    } else {
      previous.end = Math.max(previous.end, interval.end);
    }
  }
  return total + (previous ? previous.end - previous.start : 0);
}

export function calculateWorkforceDay(
  date: string,
  cooks: readonly WorkforceCook[],
  bookings: readonly WorkforceBooking[],
  coverage: ReadonlyMap<string, readonly string[]>,
  areaId: string | null,
  leave: readonly WorkforceLeave[],
  occurrences: readonly WorkforceOccurrence[] = [],
) {
  const midnight = new Date(`${date}T00:00:00+05:30`);
  if (!Number.isFinite(midnight.getTime()))
    throw new Error("Invalid workforce date.");
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
  const visitsByCook = new Map<string, Interval[]>();
  const leaveByCook = new Map<string, Interval[]>();

  for (const request of leave) {
    if (request.status !== "approved" || request.leave_date !== date) continue;
    const intervals = leaveByCook.get(request.cook_id) ?? [];
    intervals.push({
      start: timestamp(date, request.start_time),
      end: timestamp(date, request.end_time),
    });
    leaveByCook.set(request.cook_id, intervals);
  }

  for (const booking of bookings) {
    if (
      booking.schedule_type === "recurring" &&
      !booking.subscription_start_date
    ) {
      throw new Error("A recurring booking is missing its start date.");
    }
    const visit = getNextCookVisit(booking, midnight);
    if (visit?.serviceDate !== date) continue;
    const visits = visitsByCook.get(booking.cook_id) ?? [];
    visits.push({ start: visit.startAt, end: visit.endAt });
    visitsByCook.set(booking.cook_id, visits);
  }

  for (const occurrence of occurrences) {
    if (
      occurrence.status === "cancelled" ||
      (occurrence.status !== "scheduled" &&
        occurrence.status !== "completed" &&
        occurrence.interval_source !== "actual") ||
      occurrence.assigned_cook_id === null
    )
      continue;
    const visits = visitsByCook.get(occurrence.assigned_cook_id) ?? [];
    visits.push(occurrenceInterval(occurrence));
    visitsByCook.set(occurrence.assigned_cook_id, visits);
  }

  return cooks
    .filter(
      (cook) =>
        areaId === null || (coverage.get(cook.id) ?? []).includes(areaId),
    )
    .map((cook) => {
      const configured =
        cook.evening_available_from !== null &&
        cook.evening_available_to !== null;
      const workingDay = cook.available_weekdays.includes(weekday);
      const shifts: Interval[] =
        cook.evening_available_from !== null &&
        cook.evening_available_to !== null &&
        workingDay
          ? [
              {
                start: timestamp(date, cook.available_from),
                end: timestamp(date, cook.available_to),
              },
              {
                start: timestamp(date, cook.evening_available_from),
                end: timestamp(date, cook.evening_available_to),
              },
            ]
          : [];
      const visits = visitsByCook.get(cook.id) ?? [];
      const occurrenceOverlap = visits.some((visit, index) =>
        visits.some(
          (other, otherIndex) =>
            otherIndex > index &&
            (visit.occurrenceId || other.occurrenceId) &&
            overlap(visit, other),
        ),
      );
      const leaveIntervals = leaveByCook.get(cook.id) ?? [];
      const shiftTime = coveredMilliseconds(shifts);
      const assignedInShift = coveredMilliseconds(
        shifts.flatMap((shift) =>
          visits
            .filter((visit) => overlap(shift, visit))
            .map((visit) => ({
              start: Math.max(shift.start, visit.start),
              end: Math.min(shift.end, visit.end),
            })),
        ),
      );
      return {
        cook,
        configured,
        workingDay,
        shifts,
        visits,
        occurrenceOverlap,
        leave: leaveIntervals,
        utilization:
          shiftTime > 0
            ? Math.round((assignedInShift / shiftTime) * 100)
            : null,
      };
    });
}

export function workforceHour(
  workforce: ReturnType<typeof calculateWorkforceDay>,
  date: string,
  hour: number,
) {
  const start = timestamp(date, `${String(hour).padStart(2, "0")}:00`);
  const slot = { start, end: start + 60 * 60 * 1000 };
  const assigned = workforce.filter((entry) =>
    entry.visits.some((visit) => overlap(visit, slot)),
  );
  const onLeave = workforce.filter(
    (entry) =>
      entry.cook.is_active &&
      entry.leave.some((interval) => overlap(interval, slot)),
  );
  const otherwiseAvailable = workforce.filter(
    (entry) =>
      entry.cook.is_active &&
      entry.shifts.some(
        (shift) => shift.start <= slot.start && shift.end >= slot.end,
      ) &&
      !entry.visits.some((visit) => overlap(visit, slot)),
  );
  const leaveImpact = otherwiseAvailable.filter((entry) =>
    entry.leave.some((interval) => overlap(interval, slot)),
  );
  const available = otherwiseAvailable.filter(
    (entry) => !entry.leave.some((interval) => overlap(interval, slot)),
  );
  const events = workforce.flatMap((entry) =>
    entry.visits
      .filter((visit) => overlap(visit, slot))
      .flatMap((visit) => [
        { at: Math.max(visit.start, slot.start), change: 1 },
        { at: Math.min(visit.end, slot.end), change: -1 },
      ]),
  );
  events.sort(
    (left, right) => left.at - right.at || left.change - right.change,
  );
  let concurrent = 0;
  let peakConcurrent = 0;
  for (const event of events) {
    concurrent += event.change;
    peakConcurrent = Math.max(peakConcurrent, concurrent);
  }
  const occurrenceEvents = workforce.flatMap((entry) =>
    entry.visits
      .filter((visit) => visit.occurrenceId && overlap(visit, slot))
      .flatMap((visit) => [
        { at: Math.max(visit.start, slot.start), change: 1 },
        { at: Math.min(visit.end, slot.end), change: -1 },
      ]),
  );
  occurrenceEvents.sort((a, b) => a.at - b.at || a.change - b.change);
  let occurrenceConcurrent = 0;
  let occurrencePeak = 0;
  for (const event of occurrenceEvents) {
    occurrenceConcurrent += event.change;
    occurrencePeak = Math.max(occurrencePeak, occurrenceConcurrent);
  }
  return {
    assigned,
    available,
    onLeave,
    leaveImpact,
    peakConcurrent,
    occurrencePeak,
  };
}
