import { describe, expect, it } from "vitest";
import { getNextCookVisit } from "@/lib/cook-schedule";

describe("getNextCookVisit", () => {
  it("returns the scheduled window for an upcoming one-time visit in India time", () => {
    const visit = getNextCookVisit(
      {
        schedule_type: "one_time",
        recurrence_frequency: null,
        service_date: "2030-01-05",
        subscription_start_date: null,
        weekdays: null,
        start_time: "09:00:00",
        end_time: "10:30:00",
      },
      new Date("2030-01-05T02:30:00.000Z"),
    );

    expect(visit).toEqual({
      serviceDate: "2030-01-05",
      startAt: Date.parse("2030-01-05T03:30:00.000Z"),
      endAt: Date.parse("2030-01-05T05:00:00.000Z"),
    });
  });

  it("keeps an active recurring visit until its booked end time", () => {
    const visit = getNextCookVisit(
      {
        schedule_type: "recurring",
        recurrence_frequency: "weekly",
        service_date: null,
        subscription_start_date: "2030-01-01",
        weekdays: [6],
        start_time: "09:00:00",
        end_time: "10:30:00",
      },
      new Date("2030-01-05T04:15:00.000Z"),
    );

    expect(visit).toEqual({
      serviceDate: "2030-01-05",
      startAt: Date.parse("2030-01-05T03:30:00.000Z"),
      endAt: Date.parse("2030-01-05T05:00:00.000Z"),
    });
  });

  it("moves a finished recurring visit to its next weekday", () => {
    const visit = getNextCookVisit(
      {
        schedule_type: "recurring",
        recurrence_frequency: "weekly",
        service_date: null,
        subscription_start_date: "2030-01-01",
        weekdays: [6],
        start_time: "09:00:00",
        end_time: "10:30:00",
      },
      new Date("2030-01-05T06:00:00.000Z"),
    );

    expect(visit).toEqual({
      serviceDate: "2030-01-12",
      startAt: Date.parse("2030-01-12T03:30:00.000Z"),
      endAt: Date.parse("2030-01-12T05:00:00.000Z"),
    });
  });

  it("does not return a finished one-time visit", () => {
    expect(
      getNextCookVisit(
        {
          schedule_type: "one_time",
          recurrence_frequency: null,
          service_date: "2030-01-05",
          subscription_start_date: null,
          weekdays: null,
          start_time: "09:00:00",
          end_time: "10:30:00",
        },
        new Date("2030-01-05T06:00:00.000Z"),
      ),
    ).toBeNull();
  });

  it("does not return recurring visits before the subscription start date", () => {
    const visit = getNextCookVisit(
      {
        schedule_type: "recurring",
        recurrence_frequency: "weekly",
        service_date: null,
        subscription_start_date: "2030-01-10",
        weekdays: [1, 4],
        start_time: "09:00:00",
        end_time: "10:30:00",
      },
      new Date("2030-01-05T06:00:00.000Z"),
    );

    expect(visit).toEqual({
      serviceDate: "2030-01-10",
      startAt: Date.parse("2030-01-10T03:30:00.000Z"),
      endAt: Date.parse("2030-01-10T05:00:00.000Z"),
    });
  });

  it("uses the monthly calendar-date anchor and clamps short months", () => {
    const visit = getNextCookVisit(
      {
        schedule_type: "recurring",
        recurrence_frequency: "monthly",
        service_date: null,
        subscription_start_date: "2030-01-31",
        weekdays: null,
        start_time: "09:00:00",
        end_time: "10:30:00",
      },
      new Date("2030-02-01T00:00:00.000Z"),
    );

    expect(visit).toEqual({
      serviceDate: "2030-02-28",
      startAt: Date.parse("2030-02-28T03:30:00.000Z"),
      endAt: Date.parse("2030-02-28T05:00:00.000Z"),
    });
  });

  it("moves a finished monthly visit to the next anchored month", () => {
    const visit = getNextCookVisit(
      {
        schedule_type: "recurring",
        recurrence_frequency: "monthly",
        service_date: null,
        subscription_start_date: "2030-01-31",
        weekdays: null,
        start_time: "09:00:00",
        end_time: "10:30:00",
      },
      new Date("2030-02-28T06:00:00.000Z"),
    );

    expect(visit).toEqual({
      serviceDate: "2030-03-31",
      startAt: Date.parse("2030-03-31T03:30:00.000Z"),
      endAt: Date.parse("2030-03-31T05:00:00.000Z"),
    });
  });
});
