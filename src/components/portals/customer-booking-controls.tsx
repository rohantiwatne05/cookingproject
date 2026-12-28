"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  cancelCustomerBooking,
  rescheduleCustomerBooking,
  searchCooksForReschedule,
  type AvailableCookOption,
} from "@/app/actions/customer-bookings";
import type {
  CustomerBookingForManagement,
  CustomerOccurrenceSummary,
} from "@/lib/database/customer-bookings";
import {
  customerBookingScheduleChangeSchema,
  getTodayInIndia,
  type CustomerBookingScheduleChange,
} from "@/lib/validation/customer-booking";

type AssignmentMode = "keep" | "choose" | "auto";

export function CustomerBookingControls({
  booking,
  canChange,
  occurrenceSummary,
}: {
  booking: CustomerBookingForManagement;
  canChange: boolean;
  occurrenceSummary: CustomerOccurrenceSummary;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [confirmingCancellation, setConfirmingCancellation] = useState(false);
  const [startTime, setStartTime] = useState(booking.start_time.slice(0, 5));
  const [serviceDate, setServiceDate] = useState(booking.service_date ?? "");
  const [subscriptionStartDate, setSubscriptionStartDate] = useState(
    booking.subscription_start_date ?? "",
  );
  const [availableCooks, setAvailableCooks] = useState<
    AvailableCookOption[] | null
  >(null);
  const [currentCookAvailable, setCurrentCookAvailable] = useState(false);
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>("keep");
  const [cookId, setCookId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const occurrenceCount =
    occurrenceSummary.planned_count +
    occurrenceSummary.scheduled_count +
    occurrenceSummary.completed_count +
    occurrenceSummary.cancelled_count;

  function getScheduleChange(): CustomerBookingScheduleChange {
    if (booking.schedule_type === "one_time") {
      return {
        scheduleType: "one_time",
        serviceDate,
        subscriptionStartDate: null,
        startTime,
      };
    }

    return {
      scheduleType: "recurring",
      serviceDate: null,
      subscriptionStartDate,
      startTime,
    };
  }

  function invalidateAvailability() {
    setAvailableCooks(null);
    setCurrentCookAvailable(false);
    setCookId("");
    setNotice(null);
  }

  function checkAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedSchedule =
      customerBookingScheduleChangeSchema.safeParse(getScheduleChange());

    if (!parsedSchedule.success) {
      setNotice(
        parsedSchedule.error.issues[0]?.message ??
          "Check the new date, days, and time.",
      );
      return;
    }

    startTransition(async () => {
      const result = await searchCooksForReschedule(
        booking.id,
        parsedSchedule.data,
      );
      if (result.error) {
        setAvailableCooks(null);
        setNotice(result.error);
        if (result.error.includes("2 hours")) router.refresh();
        return;
      }

      const cooks = result.cooks ?? [];
      const currentCookIsAvailable = cooks.some(
        (cook) => cook.id === result.currentCookId,
      );
      setAvailableCooks(cooks);
      setCurrentCookAvailable(currentCookIsAvailable);
      setAssignmentMode(currentCookIsAvailable ? "keep" : "choose");
      setCookId("");
      setNotice(null);
    });
  }

  function confirmReschedule() {
    if (availableCooks === null || availableCooks.length === 0) return;
    if (assignmentMode === "choose" && !cookId) {
      setNotice(
        "Choose a cook for the new time, or select automatic assignment.",
      );
      return;
    }

    const parsedSchedule =
      customerBookingScheduleChangeSchema.safeParse(getScheduleChange());
    if (!parsedSchedule.success) {
      setNotice("Check the new date, days, and time.");
      return;
    }

    startTransition(async () => {
      const result = await rescheduleCustomerBooking(
        booking.id,
        parsedSchedule.data,
        {
          mode: assignmentMode,
          cookId: assignmentMode === "choose" ? cookId : null,
        },
      );

      if (result.error) {
        setNotice(result.error);
        if (result.error.includes("2 hours")) router.refresh();
        return;
      }

      setIsRescheduling(false);
      setAvailableCooks(null);
      setNotice(null);
      router.refresh();
    });
  }

  function confirmCancellation() {
    startTransition(async () => {
      const result = await cancelCustomerBooking(booking.id);
      if (result.error) {
        setNotice(result.error);
        if (result.error.includes("2 hours")) router.refresh();
        return;
      }

      router.refresh();
    });
  }

  if (!canChange) {
    return (
      <p className="text-muted-foreground mt-5 border-t pt-4 text-sm">
        Changes close 2 hours before the next scheduled visit.
      </p>
    );
  }

  return (
    <div className="mt-5 border-t pt-4">
      {notice && (
        <p role="alert" className="text-destructive mb-4 text-sm">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {occurrenceCount === 0 && (
          <button
            type="button"
            aria-expanded={isRescheduling}
            aria-controls={
              isRescheduling ? `reschedule-${booking.id}` : undefined
            }
            onClick={() => {
              setIsRescheduling((current) => !current);
              setConfirmingCancellation(false);
              invalidateAvailability();
            }}
            disabled={isPending}
            className="border-border text-foreground hover:bg-muted focus-visible:outline-primary rounded-full border px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
          >
            {isRescheduling ? "Close rescheduling" : "Reschedule"}
          </button>
        )}
        {!confirmingCancellation && (
          <button
            type="button"
            onClick={() => {
              setConfirmingCancellation(true);
              setIsRescheduling(false);
              setNotice(null);
            }}
            disabled={isPending}
            className="text-destructive hover:bg-muted focus-visible:outline-primary rounded-full px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
          >
            Cancel booking
          </button>
        )}
      </div>
      {occurrenceCount > 0 && (
        <p className="text-muted-foreground mt-3 text-sm">
          This booking has individual visits. Contact support to change its
          schedule.
        </p>
      )}

      {confirmingCancellation && (
        <div
          role="group"
          aria-label="Confirm booking cancellation"
          className="bg-muted mt-4 rounded-xl p-4"
        >
          <p className="text-sm font-semibold">
            Cancel this booking? It will remain in your booking history.
          </p>
          {occurrenceCount > 0 && (
            <p className="mt-2 text-sm">
              Visits: {occurrenceSummary.planned_count} planned,{" "}
              {occurrenceSummary.scheduled_count} scheduled,{" "}
              {occurrenceSummary.completed_count} completed,{" "}
              {occurrenceSummary.cancelled_count} cancelled.{" "}
              {occurrenceSummary.future_cancellable_count} future visits will be
              cancelled. Completed and past visits will be kept. A visit in
              progress requires support.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={confirmCancellation}
              disabled={isPending}
              className="bg-destructive text-on-primary rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {isPending ? "Cancelling…" : "Confirm cancellation"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingCancellation(false)}
              disabled={isPending}
              className="border-border rounded-full border px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              Keep booking
            </button>
          </div>
        </div>
      )}

      {isRescheduling && (
        <section
          id={`reschedule-${booking.id}`}
          aria-label="Reschedule this booking"
          className="bg-muted mt-4 rounded-xl p-4 sm:p-5"
        >
          <p className="text-muted-foreground text-sm">
            {booking.recurrence_frequency === "monthly"
              ? "This changes the start date and time for the whole monthly series. Visits keep the same calendar date each month."
              : booking.schedule_type === "recurring"
                ? "This changes the start date and time for the whole weekly series. Its frequency and days stay the same."
                : "Choose a new date and start time."}{" "}
            Your current cook will stay assigned if available.
          </p>

          <form onSubmit={checkAvailability} className="mt-4 space-y-4">
            {booking.schedule_type === "one_time" ? (
              <div>
                <label
                  htmlFor={`reschedule-date-${booking.id}`}
                  className="text-sm font-semibold"
                >
                  New date
                </label>
                <input
                  id={`reschedule-date-${booking.id}`}
                  type="date"
                  min={getTodayInIndia()}
                  value={serviceDate}
                  onChange={(event) => {
                    invalidateAvailability();
                    setServiceDate(event.target.value);
                  }}
                  required
                  className="rg-field mt-2"
                />
              </div>
            ) : (
              <div>
                <div>
                  <label
                    htmlFor={`reschedule-start-date-${booking.id}`}
                    className="text-sm font-semibold"
                  >
                    New recurring start date
                  </label>
                  <input
                    id={`reschedule-start-date-${booking.id}`}
                    type="date"
                    min={getTodayInIndia()}
                    value={subscriptionStartDate}
                    onChange={(event) => {
                      invalidateAvailability();
                      setSubscriptionStartDate(event.target.value);
                    }}
                    required
                    className="rg-field mt-2"
                  />
                </div>
              </div>
            )}

            <div className="max-w-sm">
              <label
                htmlFor={`reschedule-time-${booking.id}`}
                className="text-sm font-semibold"
              >
                New start time
              </label>
              <input
                id={`reschedule-time-${booking.id}`}
                type="time"
                value={startTime}
                onChange={(event) => {
                  invalidateAvailability();
                  setStartTime(event.target.value);
                }}
                required
                className="rg-field mt-2"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="rg-action rg-action--primary text-sm disabled:opacity-60"
            >
              {isPending ? "Please wait…" : "Check availability"}
            </button>
          </form>

          {availableCooks !== null && (
            <div className="border-border mt-5 border-t pt-4">
              {availableCooks.length === 0 ? (
                <p className="text-sm">
                  No cooks are available for this schedule. Try another date or
                  time.
                </p>
              ) : (
                <>
                  <fieldset className="space-y-3">
                    <legend className="font-semibold">
                      Choose a cook for the new schedule
                    </legend>
                    <label className="flex items-start gap-3 text-sm">
                      <input
                        type="radio"
                        name={`assignment-${booking.id}`}
                        checked={assignmentMode === "keep"}
                        disabled={!currentCookAvailable}
                        onChange={() => {
                          setAssignmentMode("keep");
                          setCookId("");
                        }}
                        className="accent-primary"
                      />
                      <span>
                        Keep {booking.cook_name}
                        {!currentCookAvailable && " (not available)"}
                      </span>
                    </label>

                    <div className="space-y-2">
                      <label className="flex items-start gap-3 text-sm">
                        <input
                          type="radio"
                          name={`assignment-${booking.id}`}
                          checked={assignmentMode === "choose"}
                          onChange={() => setAssignmentMode("choose")}
                          className="accent-primary"
                        />
                        <span>Choose an available cook</span>
                      </label>
                      {assignmentMode === "choose" && (
                        <select
                          aria-label="Available cook"
                          value={cookId}
                          onChange={(event) => setCookId(event.target.value)}
                          required
                          className="rg-field ml-7 w-[calc(100%-1.75rem)]"
                        >
                          <option value="" disabled>
                            Select a cook
                          </option>
                          {availableCooks.map((cook) => (
                            <option key={cook.id} value={cook.id}>
                              {cook.display_name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <label className="flex items-start gap-3 text-sm">
                      <input
                        type="radio"
                        name={`assignment-${booking.id}`}
                        checked={assignmentMode === "auto"}
                        onChange={() => {
                          setAssignmentMode("auto");
                          setCookId("");
                        }}
                        className="accent-primary"
                      />
                      <span>Automatically assign an available cook</span>
                    </label>
                  </fieldset>

                  <button
                    type="button"
                    onClick={confirmReschedule}
                    disabled={
                      isPending ||
                      availableCooks.length === 0 ||
                      (assignmentMode === "keep" && !currentCookAvailable) ||
                      (assignmentMode === "choose" && !cookId)
                    }
                    className="rg-action rg-action--primary mt-4 text-sm disabled:opacity-60"
                  >
                    {isPending ? "Updating booking…" : "Confirm reschedule"}
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
