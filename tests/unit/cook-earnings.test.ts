import { describe, expect, it } from "vitest";
import {
  calculateCookEarnings,
  calculateVerifiedCookEarnings,
} from "@/lib/cook-earnings";
import type { CustomerBooking } from "@/lib/database/customer-bookings";

function booking(values: Partial<CustomerBooking>): CustomerBooking {
  return {
    id: "booking-1",
    customer_id: "customer-1",
    address_id: "address-1",
    cook_id: "cook-1",
    cook_name: "Test Cook",
    cuisine: null,
    party_size: 2,
    schedule_type: "one_time",
    recurrence_frequency: null,
    service_date: "2030-01-05",
    subscription_start_date: null,
    weekdays: null,
    start_time: "09:00:00",
    end_time: "10:00:00",
    service_duration_minutes: 60,
    optional_duration_selected: false,
    assignment_mode: "choose",
    selected_items: [],
    status: "confirmed",
    created_at: "2030-01-01T00:00:00.000Z",
    ...values,
  };
}

describe("calculateCookEarnings", () => {
  it("prices new optional durations without changing the historical party-size calculation", () => {
    const asOf = new Date("2030-01-05T06:00:00.000Z");
    const record = booking({
      party_size: 2,
      end_time: "10:45:00",
      service_duration_minutes: 105,
    });
    expect(calculateCookEarnings([record], 65, asOf).earnedAmount).toBe(77);
    expect(
      calculateCookEarnings(
        [{ ...record, optional_duration_selected: true }],
        65,
        asOf,
      ).earnedAmount,
    ).toBe(135);
  });
  it("pays the configured percentage after a one-time visit ends", () => {
    const result = calculateCookEarnings(
      [booking({})],
      65,
      new Date("2030-01-05T05:00:00.000Z"),
    );

    expect(result.completedVisits).toBe(1);
    expect(result.earnedAmount).toBe(77);
    expect(result.pendingAmount).toBe(0);
  });

  describe("calculateVerifiedCookEarnings", () => {
    it("keeps earlier scheduled estimates separate and requires completed visits after the cutover", () => {
      const recurring = booking({
        schedule_type: "recurring",
        recurrence_frequency: "weekly",
        service_date: null,
        subscription_start_date: "2030-01-01",
        weekdays: [2, 3],
      });
      const result = calculateVerifiedCookEarnings(
        [recurring],
        [
          {
            booking_id: recurring.id,
            service_date: "2030-01-01",
            started_at: "2030-01-01T03:30:00Z",
            completed_at: "2030-01-01T04:30:00Z",
          },
          {
            booking_id: recurring.id,
            service_date: "2030-01-02",
            started_at: "2030-01-02T03:30:00Z",
            completed_at: null,
          },
        ],
        65,
        new Date("2030-01-02T03:30:00Z"),
        new Date("2030-01-03T05:00:00Z"),
      );

      expect(
        result.historicalEntries.map((entry) => entry.completedAt),
      ).toEqual(["2030-01-01"]);
      expect(result.historicalAmount).toBe(546);
      expect(result.earnedAmount).toBe(0);

      const completed = calculateVerifiedCookEarnings(
        [recurring],
        [
          {
            booking_id: recurring.id,
            service_date: "2030-01-02",
            started_at: "2030-01-02T03:30:00Z",
            completed_at: "2030-01-02T04:30:00Z",
          },
        ],
        65,
        new Date("2030-01-02T03:30:00Z"),
        new Date("2030-01-03T05:00:00Z"),
      );
      expect(completed.earnedAmount).toBe(546);
      expect(completed.entries).toHaveLength(1);
    });

    it("does not count a finish without a start or a completion in the future", () => {
      const result = calculateVerifiedCookEarnings(
        [booking({})],
        [
          {
            booking_id: "booking-1",
            service_date: "2030-01-05",
            started_at: null,
            completed_at: "2030-01-05T05:00:00Z",
          },
          {
            booking_id: "booking-1",
            service_date: "2030-01-05",
            started_at: "2030-01-05T03:30:00Z",
            completed_at: "2030-01-06T05:00:00Z",
          },
        ],
        65,
        new Date("2030-01-01T00:00:00Z"),
        new Date("2030-01-05T06:00:00Z"),
      );
      expect(result.earnedAmount).toBe(0);
    });

    it("retains a verified completed visit after its booking is cancelled", () => {
      const result = calculateVerifiedCookEarnings(
        [booking({ status: "cancelled", party_size: 3, end_time: "10:45:00" })],
        [
          {
            booking_id: "booking-1",
            service_date: "2030-01-05",
            started_at: "2030-01-05T03:30:00Z",
            completed_at: "2030-01-05T05:15:00Z",
          },
        ],
        65,
        new Date("2030-01-01T00:00:00Z"),
        new Date("2030-01-05T06:00:00Z"),
        { oneTime: 180, weekly: 2_000, monthly: 5_000 },
      );
      expect(result.earnedAmount).toBe(176);
      expect(result.pendingAmount).toBe(0);
    });

    it("retains prior visit pricing after a recurring booking is rescheduled", () => {
      const result = calculateVerifiedCookEarnings(
        [
          booking({
            party_size: 3,
            schedule_type: "recurring",
            recurrence_frequency: "weekly",
            service_date: null,
            subscription_start_date: "2030-01-05",
            weekdays: [6],
            start_time: "11:00:00",
            end_time: "12:45:00",
          }),
        ],
        [
          {
            booking_id: "booking-1",
            service_date: "2030-01-01",
            started_at: "2030-01-01T03:30:00Z",
            completed_at: "2030-01-01T05:00:00Z",
          },
        ],
        65,
        new Date("2029-12-01T00:00:00Z"),
        new Date("2030-01-03T00:00:00Z"),
        { oneTime: 180, weekly: 2_000, monthly: 5_000 },
      );
      expect(result.earnedAmount).toBe(1950);
      expect(result.entries).toHaveLength(1);
    });
  });

  it("scales cook earnings with the selected cooking duration", () => {
    const result = calculateCookEarnings(
      [booking({ party_size: 3, end_time: "10:30:00" })],
      65,
      new Date("2030-01-05T05:00:00.000Z"),
      { oneTime: 180, weekly: 2_000, monthly: 5_000 },
    );

    expect(result.earnedAmount).toBe(176);
  });

  it("preserves prior completed earnings when a stored interval differs from party size", () => {
    const result = calculateCookEarnings(
      [booking({ party_size: 3, end_time: "10:45:00" })],
      65,
      new Date("2030-01-05T05:30:00.000Z"),
      { oneTime: 180, weekly: 2_000, monthly: 5_000 },
    );

    expect(result.earnedAmount).toBe(176);
  });

  it.each([
    [1, "10:00:00", 117],
    [3, "10:30:00", 176],
    [5, "11:00:00", 234],
    [7, "11:30:00", 293],
  ])(
    "preserves the existing party-size price for a %s-person booking",
    (partySize, endTime, expected) => {
      const result = calculateCookEarnings(
        [booking({ party_size: partySize, end_time: endTime })],
        65,
        new Date("2030-01-05T07:00:00.000Z"),
        { oneTime: 180, weekly: 2_000, monthly: 5_000 },
      );
      expect(result.earnedAmount).toBe(expected);
    },
  );

  it("preserves the prior one-hour fallback for legacy nonstandard durations", () => {
    const result = calculateCookEarnings(
      [booking({ party_size: null, end_time: "10:45:00" })],
      65,
      new Date("2030-01-05T05:30:00.000Z"),
      { oneTime: 180, weekly: 2_000, monthly: 5_000 },
    );
    expect(result.earnedAmount).toBe(117);
  });

  it("does not count an uncompleted cancelled booking", () => {
    const result = calculateCookEarnings(
      [booking({ status: "cancelled" })],
      65,
      new Date("2030-01-06T00:00:00Z"),
    );
    expect(result.earnedAmount).toBe(0);
    expect(result.pendingAmount).toBe(0);
    expect(result.entries).toEqual([]);
  });

  it("splits weekly plan value across selected weekdays", () => {
    const result = calculateCookEarnings(
      [
        booking({
          schedule_type: "recurring",
          recurrence_frequency: "weekly",
          service_date: null,
          subscription_start_date: "2030-01-01",
          weekdays: [2, 3],
        }),
      ],
      65,
      new Date("2030-01-03T05:00:00.000Z"),
    );

    expect(result.completedVisits).toBe(2);
    expect(result.earnedAmount).toBe(1092);
    expect(result.pendingAmount).toBe(546);
  });

  it("counts one monthly visit per anchored month and uses monthly pricing", () => {
    const result = calculateCookEarnings(
      [
        booking({
          schedule_type: "recurring",
          recurrence_frequency: "monthly",
          service_date: null,
          subscription_start_date: "2030-01-31",
          weekdays: null,
        }),
      ],
      65,
      new Date("2030-03-31T05:00:00.000Z"),
    );

    expect(result.completedVisits).toBe(3);
    expect(result.entries.map(({ completedAt }) => completedAt)).toEqual([
      "2030-03-31",
      "2030-02-28",
      "2030-01-31",
    ]);
    expect(result.earnedAmount).toBe(9_357);
    expect(result.pendingAmount).toBe(3_119);
  });
});
