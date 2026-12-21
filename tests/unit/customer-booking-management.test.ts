import { describe, expect, it } from "vitest";
import {
  getCustomerBookingPartySizeForAvailability,
  isCustomerBookingChangeAllowed,
} from "@/lib/customer-booking-management";

describe("customer booking management", () => {
  it("allows changes at the two-hour boundary but not inside it", () => {
    const booking = {
      status: "confirmed",
      schedule_type: "one_time",
      recurrence_frequency: null,
      service_date: "2026-12-21",
      subscription_start_date: null,
      weekdays: null,
      start_time: "10:00:00",
      end_time: "11:30:00",
    };

    expect(
      isCustomerBookingChangeAllowed(
        booking,
        new Date("2026-12-21T02:30:00.000Z"),
      ),
    ).toBe(true);
    expect(
      isCustomerBookingChangeAllowed(
        booking,
        new Date("2026-12-21T02:31:00.000Z"),
      ),
    ).toBe(false);
  });

  it("applies the cutoff to the next occurrence in a recurring series", () => {
    const booking = {
      status: "confirmed",
      schedule_type: "recurring",
      recurrence_frequency: "weekly",
      service_date: null,
      subscription_start_date: "2026-12-01",
      weekdays: [7],
      start_time: "09:00:00",
      end_time: "10:30:00",
    };

    expect(
      isCustomerBookingChangeAllowed(
        booking,
        new Date("2026-12-20T01:30:00.000Z"),
      ),
    ).toBe(true);
    expect(
      isCustomerBookingChangeAllowed(
        booking,
        new Date("2026-12-20T02:30:00.000Z"),
      ),
    ).toBe(false);
  });

  it("uses the stored duration to recover a legacy booking's party size", () => {
    expect(
      getCustomerBookingPartySizeForAvailability({
        party_size: null,
        start_time: "09:00:00",
        end_time: "10:30:00",
      }),
    ).toBe(3);
  });

  it("uses the subscription start date to find the first recurring visit", () => {
    expect(
      isCustomerBookingChangeAllowed(
        {
          status: "confirmed",
          schedule_type: "recurring",
          recurrence_frequency: "weekly",
          service_date: null,
          subscription_start_date: "2026-12-25",
          weekdays: [5],
          start_time: "09:00:00",
          end_time: "10:30:00",
        },
        new Date("2026-12-20T02:00:00.000Z"),
      ),
    ).toBe(true);
  });

  it("applies the change cutoff to the next monthly date", () => {
    const booking = {
      status: "confirmed",
      schedule_type: "recurring",
      recurrence_frequency: "monthly",
      service_date: null,
      subscription_start_date: "2030-01-31",
      weekdays: null,
      start_time: "09:00:00",
      end_time: "10:30:00",
    };

    expect(
      isCustomerBookingChangeAllowed(
        booking,
        new Date("2030-02-28T01:00:00.000Z"),
      ),
    ).toBe(true);
    expect(
      isCustomerBookingChangeAllowed(
        booking,
        new Date("2030-02-28T02:00:00.000Z"),
      ),
    ).toBe(false);
  });
});
