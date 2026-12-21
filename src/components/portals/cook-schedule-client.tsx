"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, MapPin, ShoppingBasket } from "lucide-react";
import type { CookScheduleBooking } from "@/lib/database/cook-bookings";
import { getNextCookVisit, type CookVisitWindow } from "@/lib/cook-schedule";
import type { BookingMenuItemSnapshot } from "@/lib/validation/customer-booking";

type CookScheduleEntry = CookScheduleBooking & {
  selectedItems: BookingMenuItemSnapshot[];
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

function formatTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date(Date.UTC(2020, 0, 1, hours, minutes));
  return `${new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date)} IST`;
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

export function CookScheduleClient({
  bookings,
  limit,
}: {
  bookings: CookScheduleEntry[];
  limit?: number;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const updateTime = () => setNow(Date.now());
    updateTime();
    const intervalId = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const schedule = useMemo((): {
    booking: CookScheduleEntry;
    visit: CookVisitWindow | null;
  }[] => {
    const entries = bookings.map((booking) => ({
      booking,
      visit: now === null ? null : getNextCookVisit(booking, new Date(now)),
    }));

    if (now === null) return entries;

    return entries
      .filter(
        (
          entry,
        ): entry is {
          booking: CookScheduleEntry;
          visit: CookVisitWindow;
        } => entry.visit !== null,
      )
      .sort((left, right) => left.visit.startAt - right.visit.startAt);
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
        <p className="font-serif text-2xl">No upcoming visits</p>
        <p className="text-muted-foreground mt-2 leading-relaxed">
          Your one-time bookings have passed. New confirmed visits will appear
          here.
        </p>
      </div>
    );
  }

  return (
    <>
      <ol className="mt-8 space-y-5">
        {visibleSchedule.map(({ booking, visit }) => {
          const dateTimestamp =
            visit?.startAt ??
            (booking.service_date
              ? Date.parse(`${booking.service_date}T12:00:00.000Z`)
              : null);
          const isInProgress =
            visit !== null && now !== null && now >= visit.startAt;
          const targetAt =
            visit === null ? null : isInProgress ? visit.endAt : visit.startAt;
          const countdownLabel = isInProgress
            ? "Time left in visit"
            : "Visit starts in";

          return (
            <li key={booking.id}>
              <article className="border-border bg-card grid gap-6 rounded-2xl border p-5 shadow-[0_8px_28px_rgba(43,33,24,0.05)] sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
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
                    {formatTime(booking.start_time)}–
                    {formatTime(booking.end_time)}
                    {booking.schedule_type === "recurring"
                      ? booking.recurrence_frequency === "monthly"
                        ? " · Monthly"
                        : " · Weekly"
                      : ""}
                  </p>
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
                  </div>
                </div>

                <div
                  className={`min-w-52 rounded-2xl px-5 py-4 md:text-right ${
                    isInProgress
                      ? "bg-[#f3cec3] text-[#7d281a]"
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
                  ) : (
                    <p role="status" className="text-muted-foreground text-sm">
                      Preparing visit timer
                    </p>
                  )}
                  {booking.schedule_type === "recurring" && (
                    <p className="text-muted-foreground mt-1 text-xs">
                      Updates to the next weekly visit after this one ends.
                    </p>
                  )}
                </div>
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
          View all {schedule.length} upcoming visits
        </Link>
      )}
    </>
  );
}
