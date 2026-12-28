import { describe, expect, it } from "vitest";
import {
  bookingPartySizeOptions,
  customerBookingMenuSelectionSchema,
  customerBookingRequestSchema,
  getBookingDurationMinutes,
  getBookingEndTime,
  getTodayInIndia,
  getFirstRecurringVisitDate,
  weeklyScheduleOptions,
} from "@/lib/validation/customer-booking";
import {
  getMonthlyVisitDate,
  getMonthlyVisitDates,
} from "@/lib/booking-recurrence";

const commonFields = {
  addressId: "4af491a1-dcf1-4cba-9fc9-7f38a613a8f4",
  partySize: 4,
  startTime: "09:00",
};

describe("customerBookingRequestSchema", () => {
  it("accepts a one-time booking with a party size", () => {
    expect(
      customerBookingRequestSchema.safeParse({
        ...commonFields,
        frequency: "one_time",
        serviceDate: "2030-01-05",
        subscriptionStartDate: null,
        weeklySchedule: null,
      }).success,
    ).toBe(true);
  });

  it("maps weekly presets to fixed weekdays and rejects a missing preset", () => {
    const request = {
      ...commonFields,
      frequency: "weekly",
      serviceDate: null,
      subscriptionStartDate: "2030-01-01",
      weeklySchedule: "weekdays",
    };
    const weekdays = customerBookingRequestSchema.safeParse(request);
    expect(weekdays.success).toBe(true);
    if (weekdays.success) {
      expect(weekdays.data.scheduleType).toBe("recurring");
      expect(weekdays.data.weekdays).toEqual([1, 2, 3, 4, 5]);
    }

    const weekends = customerBookingRequestSchema.safeParse({
      ...request,
      weeklySchedule: "weekends",
    });
    expect(weekends.success).toBe(true);
    if (weekends.success) {
      expect(weekends.data.weekdays).toEqual([6, 7]);
    }

    expect(
      customerBookingRequestSchema.safeParse({
        ...request,
        weeklySchedule: null,
      }).success,
    ).toBe(false);
    expect(weeklyScheduleOptions).toHaveLength(2);
  });

  it("accepts monthly bookings without weekly days", () => {
    const monthly = customerBookingRequestSchema.safeParse({
      ...commonFields,
      frequency: "monthly",
      serviceDate: null,
      subscriptionStartDate: "2030-01-31",
      weeklySchedule: null,
    });
    expect(monthly.success).toBe(true);
    if (monthly.success) {
      expect(monthly.data.scheduleType).toBe("recurring");
      expect(monthly.data.weekdays).toBeNull();
    }

    expect(
      customerBookingRequestSchema.safeParse({
        ...commonFields,
        frequency: "monthly",
        serviceDate: null,
        subscriptionStartDate: "2030-01-31",
        weeklySchedule: "weekends",
      }).success,
    ).toBe(false);
  });

  it("rejects invalid dates, party sizes, and visits that pass midnight", () => {
    const request = {
      ...commonFields,
      frequency: "one_time",
      serviceDate: "2030-01-05",
      subscriptionStartDate: null,
      weeklySchedule: null,
    };
    expect(
      customerBookingRequestSchema.safeParse({
        ...request,
        serviceDate: "2030-02-30",
      }).success,
    ).toBe(false);
    expect(
      customerBookingRequestSchema.safeParse({
        ...request,
        partySize: 9,
      }).success,
    ).toBe(false);
    expect(
      customerBookingRequestSchema.safeParse({
        ...request,
        startTime: "23:00",
      }).success,
    ).toBe(false);
  });
});

describe("booking duration", () => {
  it("returns today's India date for same-day booking inputs", () => {
    expect(getTodayInIndia(new Date("2030-01-05T20:00:00.000Z"))).toBe(
      "2030-01-06",
    );
  });

  it("finds the first selected weekday on or after the series start", () => {
    expect(getFirstRecurringVisitDate("2030-01-01", [1, 3, 5])).toBe(
      "2030-01-02",
    );
    expect(getFirstRecurringVisitDate("2030-01-01", [])).toBeNull();
  });

  it("keeps the original monthly date anchor through short months", () => {
    expect(getMonthlyVisitDate("2030-01-31", 1)).toBe("2030-02-28");
    expect(getMonthlyVisitDate("2030-01-31", 2)).toBe("2030-03-31");
    expect(getMonthlyVisitDate("2028-01-31", 1)).toBe("2028-02-29");
    expect(getMonthlyVisitDates("2030-01-31", "2030-03-31")).toEqual([
      "2030-01-31",
      "2030-02-28",
      "2030-03-31",
    ]);
  });

  it("maps each supported party size to its agreed duration", () => {
    expect(
      bookingPartySizeOptions.map(({ durationMinutes }) => durationMinutes),
    ).toEqual([60, 60, 90, 90, 120, 120, 150, 150]);
    expect(getBookingDurationMinutes(0)).toBeNull();
    expect(getBookingDurationMinutes(9)).toBeNull();
  });

  it("calculates end time and rejects durations that cross midnight", () => {
    expect(getBookingEndTime("09:00", 4)).toBe("10:30");
    expect(getBookingEndTime("23:00", 4)).toBeNull();
    expect(getBookingEndTime("09:00", 2, 105)).toBe("10:45");
    expect(getBookingEndTime("22:30", 2, 105)).toBeNull();
  });

  it("accepts only supported optional durations for new requests", () => {
    const request = {
      ...commonFields,
      frequency: "one_time",
      serviceDate: "2030-01-05",
      subscriptionStartDate: null,
      weeklySchedule: null,
    };
    for (const duration of [90, 105, 120]) {
      expect(
        customerBookingRequestSchema.safeParse({
          ...request,
          serviceDurationMinutes: duration,
        }).success,
      ).toBe(true);
    }
    expect(
      customerBookingRequestSchema.safeParse({
        ...request,
        serviceDurationMinutes: 100,
      }).success,
    ).toBe(false);
  });
});

describe("customerBookingMenuSelectionSchema", () => {
  it("accepts unique dish and extra IDs", () => {
    expect(
      customerBookingMenuSelectionSchema.safeParse({
        dishIds: ["4af491a1-dcf1-4cba-9fc9-7f38a613a8f4"],
        extraIds: ["3e3ed75a-cacc-4716-8185-2ab184632d18"],
      }).success,
    ).toBe(true);
  });

  it("rejects malformed or repeated item IDs", () => {
    expect(
      customerBookingMenuSelectionSchema.safeParse({
        dishIds: [],
        extraIds: ["3e3ed75a-cacc-4716-8185-2ab184632d18"],
      }).success,
    ).toBe(false);
    expect(
      customerBookingMenuSelectionSchema.safeParse({
        dishIds: [],
        extraIds: [],
      }).success,
    ).toBe(false);
    expect(
      customerBookingMenuSelectionSchema.safeParse({
        dishIds: ["not-a-uuid"],
        extraIds: [],
      }).success,
    ).toBe(false);
    expect(
      customerBookingMenuSelectionSchema.safeParse({
        dishIds: [
          "4af491a1-dcf1-4cba-9fc9-7f38a613a8f4",
          "4af491a1-dcf1-4cba-9fc9-7f38a613a8f4",
        ],
        extraIds: [],
      }).success,
    ).toBe(false);
  });
});
