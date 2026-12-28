"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, MapPin, ShoppingBasket } from "lucide-react";
import type {
  CookBookingVisit,
  CookScheduleBooking,
} from "@/lib/database/cook-bookings";
import {
  getCookVisitWindowForDate,
  getIndiaDateKey,
  getNextCookVisit,
  type CookVisitWindow,
} from "@/lib/cook-schedule";
import { formatTimeInIndia } from "@/lib/format-time";
import type { BookingMenuItemSnapshot } from "@/lib/validation/customer-booking";
import { CookVisitOtp } from "@/components/portals/cook-visit-otp";
import { markCookVisitArrived } from "@/app/actions/cook-visits";
import { CookRoutePreview } from "@/components/portals/cook-route-preview";
import { OccurrenceExecutionControls } from "@/components/portals/occurrence-execution-controls";
import type { PortalOccurrenceVisit } from "@/lib/database/portal-occurrence-visits";

type CookScheduleEntry = CookScheduleBooking & {
  selectedItems: BookingMenuItemSnapshot[];
};

type ScheduledVisit = {
  booking: CookScheduleEntry;
  visit: CookVisitWindow | null;
  progress: CookBookingVisit | null;
};

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(timestamp);
}

function formatWeekdays(weekdays: number[] | null) {
  const names = [
    "",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];
  return (weekdays ?? []).map((day) => names[day]).join(", ");
}

function formatCountdown(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;

  return [
    days > 0 ? `${days}d` : null,
    `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`,
  ]
    .filter(Boolean)
    .join(" ");
}

function CookVisitArrival({
  bookingId,
  serviceDate,
  arrivedAt,
  isToday,
  hasVisitEnded,
}: {
  bookingId: string;
  serviceDate: string;
  arrivedAt: string | null;
  isToday: boolean;
  hasVisitEnded: boolean;
}) {
  const [state, action, pending] = useActionState(markCookVisitArrived, {});

  if (arrivedAt || state.status === "success") {
    return (
      <p role="status" className="text-primary mt-3 text-sm font-semibold">
        Arrival recorded.
      </p>
    );
  }
  if (!isToday) {
    return (
      <p className="text-muted-foreground mt-3 text-sm">
        You can mark arrival on the day of this visit.
      </p>
    );
  }
  if (hasVisitEnded) {
    return (
      <p className="text-muted-foreground mt-3 text-sm">
        This visit has ended. Contact support if you need help.
      </p>
    );
  }

  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="serviceDate" value={serviceDate} />
      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--secondary"
      >
        {pending ? "Recording arrival…" : "Mark arrived"}
      </button>
      {state.message && (
        <p role="alert" className="mt-2 text-sm text-red-800">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function CookScheduleClient({
  bookings,
  occurrenceVisits,
  limit,
  browserKey,
}: {
  bookings: CookScheduleEntry[];
  occurrenceVisits: PortalOccurrenceVisit[];
  limit?: number;
  browserKey: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const updateTime = () => setNow(Date.now());
    updateTime();
    const intervalId = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const schedule = useMemo((): ScheduledVisit[] => {
    if (now === null) {
      return bookings.map((booking) => ({
        booking,
        visit: null,
        progress: null,
      }));
    }

    const entries: ScheduledVisit[] = [];
    const occurrenceKeys = new Set(
      bookings
        .filter((booking) => booking.occurrence_id)
        .map((booking) => `${booking.id}:${booking.service_date}`),
    );
    for (const booking of bookings) {
      if (booking.occurrence_id && booking.service_date) {
        entries.push({
          booking,
          visit: getCookVisitWindowForDate(booking, booking.service_date),
          progress: null,
        });
        continue;
      }
      const visitDates = new Set<string>();
      for (const progress of booking.visits) {
        visitDates.add(progress.service_date);
        if (occurrenceKeys.has(`${booking.id}:${progress.service_date}`))
          continue;
        if (progress.completed_at) continue;
        entries.push({
          booking,
          visit: getCookVisitWindowForDate(booking, progress.service_date),
          progress,
        });
      }

      let upcomingVisit = getNextCookVisit(booking, new Date(now));
      while (
        upcomingVisit &&
        booking.excludedDates?.includes(upcomingVisit.serviceDate)
      ) {
        upcomingVisit = getNextCookVisit(
          booking,
          new Date(upcomingVisit.endAt + 1),
        );
      }
      if (upcomingVisit && !visitDates.has(upcomingVisit.serviceDate)) {
        if (!occurrenceKeys.has(`${booking.id}:${upcomingVisit.serviceDate}`))
          entries.push({
            booking,
            visit: upcomingVisit,
            progress: null,
          });
      }
    }

    return entries.sort((left, right) => {
      if (!left.visit) return -1;
      if (!right.visit) return 1;
      return left.visit.startAt - right.visit.startAt;
    });
  }, [bookings, now]);
  const visibleSchedule = limit ? schedule.slice(0, limit) : schedule;

  if (bookings.length === 0) {
    return (
      <div className="border-border bg-card mt-8 rounded-2xl border border-dashed p-7 text-center">
        <span className="bg-sun-soft/70 text-primary mx-auto grid size-12 place-items-center rounded-full">
          <CalendarDays size={22} aria-hidden="true" />
        </span>
        <p className="mt-4 font-serif text-2xl">No visits on your schedule</p>
        <p className="text-muted-foreground mt-2 leading-relaxed">
          Confirmed customer bookings will appear here with their order and
          address details.
        </p>
      </div>
    );
  }

  if (schedule.length === 0) {
    return (
      <div className="border-border bg-card mt-8 rounded-2xl border border-dashed p-7 text-center">
        <p className="font-serif text-2xl">No upcoming or unfinished visits</p>
        <p className="text-muted-foreground mt-2 leading-relaxed">
          New confirmed visits will appear here. Verified visits are saved in
          your completed visit history.
        </p>
        <Link
          href="/cook/completed-visits"
          className="text-primary mt-4 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
        >
          View completed visits
        </Link>
      </div>
    );
  }

  return (
    <>
      <ol className="mt-8 space-y-5">
        {visibleSchedule.map(({ booking, visit, progress }) => {
          const occurrence = booking.occurrence_id
            ? occurrenceVisits.find(
                (item) => item.occurrence_id === booking.occurrence_id,
              )
            : undefined;
          const dateTimestamp =
            visit?.startAt ??
            (booking.service_date
              ? Date.parse(`${booking.service_date}T12:00:00.000Z`)
              : null);
          const isInProgress =
            occurrence?.execution_status === "in_progress" ||
            (progress?.started_at !== null &&
              progress?.started_at !== undefined);
          const hasVisitEnded =
            visit !== null && now !== null && now >= visit.endAt;
          const targetAt =
            visit === null
              ? null
              : isInProgress
                ? visit.endAt
                : now !== null && now < visit.startAt
                  ? visit.startAt
                  : null;
          const countdownLabel = isInProgress
            ? "Time left in visit"
            : "Visit starts in";

          return (
            <li
              key={
                booking.occurrence_id ??
                `${booking.id}-${visit?.serviceDate ?? booking.service_date ?? "loading"}`
              }
            >
              <article className="rg-card grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                <div>
                  <p className="inline-flex items-center gap-2 font-semibold">
                    <span className="bg-sage-soft text-primary grid size-9 place-items-center rounded-full">
                      <CalendarDays size={17} aria-hidden="true" />
                    </span>
                    {dateTimestamp !== null
                      ? formatDate(dateTimestamp)
                      : booking.recurrence_frequency === "monthly"
                        ? "Monthly"
                        : `Weekly · ${formatWeekdays(booking.weekdays)}`}
                  </p>
                  <p className="text-muted-foreground mt-2 inline-flex items-center gap-2 text-sm">
                    <Clock3 size={16} aria-hidden="true" />
                    {formatTimeInIndia(booking.start_time)}–
                    {formatTimeInIndia(booking.end_time)}
                    {booking.schedule_type === "recurring"
                      ? booking.recurrence_frequency === "monthly"
                        ? " · Monthly"
                        : " · Weekly"
                      : ""}
                  </p>
                  {booking.occurrence_id && (
                    <p className="text-muted-foreground mt-1 text-sm">
                      Individual visit ·{" "}
                      {occurrence?.customer_name ?? "Customer"} ·{" "}
                      {occurrence?.duration_minutes ?? "—"} minutes
                    </p>
                  )}
                  {booking.schedule_type === "recurring" &&
                    booking.subscription_start_date && (
                      <p className="text-muted-foreground mt-1 text-sm">
                        Series starts{" "}
                        {new Intl.DateTimeFormat("en-IN", {
                          dateStyle: "medium",
                          timeZone: "Asia/Kolkata",
                        }).format(
                          new Date(
                            `${booking.subscription_start_date}T00:00:00+05:30`,
                          ),
                        )}
                      </p>
                    )}

                  <div className="mt-5">
                    <h2 className="inline-flex items-center gap-2 font-semibold">
                      <ShoppingBasket
                        size={17}
                        className="text-primary"
                        aria-hidden="true"
                      />
                      Customer order
                    </h2>
                    {booking.selectedItems.length > 0 ? (
                      <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                        {booking.selectedItems.map((item) => (
                          <li
                            key={`${booking.id}-${item.id}`}
                            className="bg-background text-muted-foreground border-border rounded-full border px-3 py-1.5"
                          >
                            {item.name}
                            {item.kind === "extra" ? " (extra)" : ""}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground mt-2 text-sm">
                        No menu items were attached to this booking.
                      </p>
                    )}
                    {booking.party_size !== null && (
                      <p className="text-muted-foreground mt-2 text-sm">
                        {booking.party_size}{" "}
                        {booking.party_size === 1 ? "person" : "people"}
                      </p>
                    )}
                  </div>

                  <div className="mt-5">
                    <h2 className="font-semibold">Cooking address</h2>
                    {booking.address ? (
                      <address className="text-muted-foreground mt-2 inline-flex items-start gap-2 text-sm leading-relaxed not-italic">
                        <MapPin
                          size={16}
                          aria-hidden="true"
                          className="mt-0.5 shrink-0"
                        />
                        <span>
                          {booking.address.address_line_1}
                          {booking.address.address_line_2
                            ? `, ${booking.address.address_line_2}`
                            : ""}
                          {booking.address.landmark
                            ? `, near ${booking.address.landmark}`
                            : ""}
                          <br />
                          {booking.address.city}, {booking.address.state}{" "}
                          {booking.address.postal_code}
                        </span>
                      </address>
                    ) : (
                      <p className="mt-2 text-sm text-red-800">
                        Address details are unavailable. Contact RasoiGo before
                        travelling to this visit.
                      </p>
                    )}
                    {now !== null && booking.address && (
                      <CookRoutePreview
                        key={`${booking.id}-${booking.destination?.confirmed_at ?? ""}`}
                        placeId={booking.destination?.place_id ?? null}
                        confirmedAt={booking.destination?.confirmed_at ?? null}
                        browserKey={browserKey}
                        now={now}
                      />
                    )}
                    {visit &&
                      now !== null &&
                      !progress?.completed_at &&
                      !booking.occurrence_id && (
                        <CookVisitArrival
                          bookingId={booking.id}
                          serviceDate={visit.serviceDate}
                          arrivedAt={progress?.arrived_at ?? null}
                          isToday={
                            visit.serviceDate === getIndiaDateKey(new Date(now))
                          }
                          hasVisitEnded={hasVisitEnded}
                        />
                      )}
                  </div>
                </div>

                <div
                  className={`min-w-52 rounded-2xl px-5 py-4 md:text-right ${
                    isInProgress
                      ? "bg-clay-soft text-accent"
                      : "bg-sage-soft/70"
                  }`}
                >
                  {targetAt !== null && now !== null ? (
                    <>
                      <p className="text-muted-foreground text-xs font-semibold">
                        {countdownLabel}
                      </p>
                      <p
                        role="timer"
                        aria-label={`${countdownLabel}: ${formatCountdown(targetAt - now)}`}
                        className="text-primary mt-1 font-mono text-lg font-bold tabular-nums"
                      >
                        {formatCountdown(targetAt - now)}
                      </p>
                    </>
                  ) : hasVisitEnded && !isInProgress ? (
                    <p role="status" className="text-muted-foreground text-sm">
                      Scheduled visit ended
                    </p>
                  ) : visit && now !== null && now >= visit.startAt ? (
                    <p role="status" className="text-muted-foreground text-sm">
                      {booking.occurrence_id
                        ? "Scheduled time reached"
                        : "Waiting for start code"}
                    </p>
                  ) : (
                    <p role="status" className="text-muted-foreground text-sm">
                      Preparing visit timer
                    </p>
                  )}
                  {booking.schedule_type === "recurring" && (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {booking.recurrence_frequency === "monthly"
                        ? "Updates to the next monthly visit after this one ends."
                        : "Updates to the next weekly visit after this one ends."}
                    </p>
                  )}
                </div>
                {visit && (
                  <div className="md:col-span-2">
                    {booking.occurrence_id ? (
                      occurrence ? (
                        <OccurrenceExecutionControls
                          role="cook"
                          occurrenceId={occurrence.occurrence_id}
                          occurrenceStatus={occurrence.occurrence_status}
                          executionStatus={occurrence.execution_status}
                          assignmentAccepted={occurrence.assignment_accepted}
                          offeredPolicyVersion={occurrence.offered_policy_version}
                          offeredCookBasisPoints={occurrence.offered_cook_basis_points}
                          needsReview={
                            occurrence.visit_id !== null &&
                            occurrence.execution_status === null
                          }
                          canArrive={
                            now !== null &&
                            occurrence.service_date ===
                              getIndiaDateKey(new Date(now))
                          }
                          canStart={now !== null && visit.startAt <= now}
                        />
                      ) : (
                        <p role="alert" className="mt-4 text-sm">
                          Visit progress is unavailable. Refresh or contact
                          support.
                        </p>
                      )
                    ) : progress ? (
                      <CookVisitOtp
                        bookingId={booking.id}
                        serviceDate={visit.serviceDate}
                        startedAt={progress.started_at}
                        completedAt={progress.completed_at}
                        visitExpired={hasVisitEnded}
                        visitNotStarted={now !== null && now < visit.startAt}
                      />
                    ) : (
                      <p className="border-border bg-muted/50 text-muted-foreground mt-5 rounded-xl border p-4 text-sm leading-relaxed">
                        {now !== null &&
                        visit.startAt - now > 62 * 24 * 60 * 60 * 1000
                          ? "Start and finish codes will be prepared closer to the visit. The customer can check their booking details within two months."
                          : "The customer needs to open their booking details to prepare the start and finish codes."}
                      </p>
                    )}
                  </div>
                )}
              </article>
            </li>
          );
        })}
      </ol>
      {limit !== undefined && schedule.length > limit && (
        <Link
          href="/cook/schedule"
          className="text-primary mt-4 inline-flex font-bold underline underline-offset-4"
        >
          View all {schedule.length} visits
        </Link>
      )}
    </>
  );
}
