"use client";

import { useState, useTransition, type FormEvent } from "react";
import { previewMonthlyPackage } from "@/app/actions/customer-bookings";
import { getTodayInIndia } from "@/lib/validation/customer-booking";

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T00:00:00+05:30`));
}

export function MonthlyPackageEstimator({
  enabledDurations,
}: {
  enabledDurations: number[];
}) {
  const [frequency, setFrequency] = useState<"monthly_once" | "monthly_twice">(
    "monthly_once",
  );
  const [startDate, setStartDate] = useState("");
  const [weeklyOff, setWeeklyOff] = useState(7);
  const [firstTime, setFirstTime] = useState("09:00");
  const [secondTime, setSecondTime] = useState("18:00");
  const [firstDuration, setFirstDuration] = useState(60);
  const [secondDuration, setSecondDuration] = useState(60);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof previewMonthlyPackage>
  > | null>(null);
  const [isPending, startTransition] = useTransition();
  const durations = [...new Set([60, 90, 120, 150, ...enabledDurations])].sort(
    (a, b) => a - b,
  );

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    startTransition(async () => {
      setResult(
        await previewMonthlyPackage({
          startDate,
          frequency,
          weeklyOff,
          startTimes:
            frequency === "monthly_once"
              ? [firstTime]
              : [firstTime, secondTime],
          durations:
            frequency === "monthly_once"
              ? [firstDuration]
              : [firstDuration, secondDuration],
        }),
      );
    });
  }

  function clearResult() {
    setResult(null);
  }

  return (
    <details className="border-border bg-background rounded-2xl border p-5">
      <summary className="focus-visible:outline-primary cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">
        Explore monthly packages — not yet available
      </summary>
      <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
        Preview package terms and potential visit times. This does not check
        cook availability or reserve visits. Packages cannot be booked yet.
      </p>
      <form onSubmit={preview} className="mt-4 space-y-4">
        <fieldset
          disabled={isPending}
          className="grid gap-4 disabled:opacity-70 sm:grid-cols-2"
        >
          <label className="text-sm font-bold">
            Package
            <select
              className="rg-field mt-2"
              value={frequency}
              onChange={(event) => {
                setFrequency(
                  event.target.value === "monthly_twice"
                    ? "monthly_twice"
                    : "monthly_once",
                );
                clearResult();
              }}
            >
              <option value="monthly_once">Once daily</option>
              <option value="monthly_twice">Twice daily</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            First visit start time
            <input
              className="rg-field mt-2"
              type="time"
              value={firstTime}
              required
              onChange={(event) => {
                setFirstTime(event.target.value);
                clearResult();
              }}
            />
          </label>
          <label className="text-sm font-bold">
            First visit duration
            <select
              className="rg-field mt-2"
              value={firstDuration}
              onChange={(event) => {
                setFirstDuration(Number(event.target.value));
                clearResult();
              }}
            >
              {durations.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </label>
          {frequency === "monthly_twice" && (
            <>
              <label className="text-sm font-bold">
                Second visit start time
                <input
                  className="rg-field mt-2"
                  type="time"
                  value={secondTime}
                  required
                  onChange={(event) => {
                    setSecondTime(event.target.value);
                    clearResult();
                  }}
                />
              </label>
              <label className="text-sm font-bold">
                Second visit duration
                <select
                  className="rg-field mt-2"
                  value={secondDuration}
                  onChange={(event) => {
                    setSecondDuration(Number(event.target.value));
                    clearResult();
                  }}
                >
                  {durations.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} minutes
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="text-sm font-bold">
            Preferred start date
            <input
              className="rg-field mt-2"
              type="date"
              min={getTodayInIndia()}
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value);
                clearResult();
              }}
              required
            />
          </label>
          <label className="text-sm font-bold">
            Weekly off
            <select
              className="rg-field mt-2"
              value={weeklyOff}
              onChange={(event) => {
                setWeeklyOff(Number(event.target.value));
                clearResult();
              }}
            >
              {weekdays.map((day, index) => (
                <option key={day} value={index + 1}>
                  {day}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <button
          type="submit"
          disabled={isPending}
          className="rg-action rg-action--primary disabled:opacity-70"
        >
          {isPending ? "Calculating…" : "Preview estimate"}
        </button>
      </form>
      {result?.error && (
        <p role="alert" className="text-warning-foreground mt-4 text-sm">
          {result.error}
        </p>
      )}
      {result?.preview && (
        <div
          className="bg-muted mt-4 rounded-xl p-4 text-sm"
          aria-live="polite"
        >
          <p className="font-semibold">
            Estimate only — booking is unavailable
          </p>
          <p className="mt-2">
            {formatDate(result.preview.activation_date)} to{" "}
            {formatDate(result.preview.expiry_date)} (
            {result.preview.duration_days} calendar days).{" "}
            {result.preview.visit_count} visits:{" "}
            <strong>
              {new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR",
                minimumFractionDigits: result.preview.price_paise % 100 ? 2 : 0,
                maximumFractionDigits: 2,
              }).format(result.preview.price_paise / 100)}
            </strong>
            . Approximately{" "}
            {new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency: "INR",
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }).format(
              result.preview.price_paise / 100 / result.preview.visit_count,
            )}{" "}
            per visit.
          </p>
          {result.occurrences && (
            <details className="border-border mt-4 border-t pt-3">
              <summary className="cursor-pointer font-semibold">
                View {result.occurrences.length} proposed visits
              </summary>
              <p className="text-muted-foreground mt-2">
                No cooks are assigned. Times and eligibility must be confirmed
                before booking.
              </p>
              <ol className="mt-2 space-y-1">
                {result.occurrences.map((visit) => (
                  <li key={`${visit.service_date}-${visit.visit_slot}`}>
                    {formatDate(visit.service_date)} · Visit {visit.visit_slot}{" "}
                    · {visit.start_time.slice(0, 5)}–
                    {visit.end_time.slice(0, 5)} IST
                  </li>
                ))}
              </ol>
            </details>
          )}
          <p className="mt-2">
            Planned non-service dates:{" "}
            {result.preview.weekly_off_dates.map(formatDate).join(", ") ||
              "not yet available"}
            .{" "}
            {result.preview.duration_days === 30 &&
              " Any fifth occurrence of the chosen weekday is a service day."}
            {!result.preview.schedule_supported &&
              " This configuration needs a scheduling policy before it can be offered."}
          </p>
          <p className="mt-2">
            You provide groceries; their cost is excluded. No taxes, fees or
            discounts are included. Unused visits expire at the end of the
            cycle. Customer cancellations use a visit; RasoiGo or cook
            cancellations are restored or rescheduled without extra charge.
          </p>
        </div>
      )}
    </details>
  );
}
