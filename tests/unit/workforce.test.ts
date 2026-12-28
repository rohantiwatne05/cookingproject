import { describe, expect, it } from "vitest";
import {
  calculateWorkforceDay,
  applyWorkforceAssignments,
  summarizeOccurrenceDemand,
  workforceHour,
  type WorkforceBooking,
  type WorkforceCook,
  type WorkforceLeave,
  type WorkforceOccurrence,
} from "@/lib/workforce";
import { calculateHiringRecommendation } from "@/lib/workforce-planning";

const cook: WorkforceCook = {
  id: "cook-1",
  display_name: "Cook one",
  is_active: true,
  service_postal_codes: ["411001"],
  available_weekdays: [1, 2, 3, 4, 5, 6, 7],
  available_from: "08:00:00",
  available_to: "12:00:00",
  evening_available_from: "16:00:00",
  evening_available_to: "20:00:00",
};

const booking: WorkforceBooking = {
  cook_id: "cook-1",
  schedule_type: "one_time",
  recurrence_frequency: null,
  service_date: "2030-01-05",
  subscription_start_date: null,
  weekdays: null,
  start_time: "09:00:00",
  end_time: "10:00:00",
};

describe("workforce day", () => {
  it("uses scheduled occurrence intervals without reserving planned or cancelled visits", () => {
    const base: WorkforceOccurrence = {
      id: "occurrence-1",
      booking_id: "booking-1",
      service_date: "2030-01-05",
      start_time: "09:00:00",
      end_time: "09:30:00",
      status: "scheduled",
      assigned_cook_id: "cook-1",
      address_id: "address-1",
      service_area_id: "area-1",
      interval_start: "2030-01-05T09:00:00+05:30",
      interval_end: "2030-01-05T09:30:00+05:30",
      interval_source: "scheduled",
    };
    const occurrences: WorkforceOccurrence[] = [
      base,
      {
        ...base,
        id: "occurrence-2",
        start_time: "10:00:00",
        end_time: "11:30:00",
        interval_start: "2030-01-05T10:00:00+05:30",
        interval_end: "2030-01-05T11:30:00+05:30",
      },
      {
        ...base,
        id: "occurrence-3",
        booking_id: "booking-2",
        assigned_cook_id: "cook-2",
        start_time: "09:15:00",
        end_time: "10:45:00",
        interval_start: "2030-01-05T09:15:00+05:30",
        interval_end: "2030-01-05T10:45:00+05:30",
      },
      {
        ...base,
        id: "planned",
        status: "planned",
        assigned_cook_id: null,
        start_time: "08:00:00",
        interval_start: "2030-01-05T08:00:00+05:30",
      },
      {
        ...base,
        id: "cancelled",
        status: "cancelled",
        assigned_cook_id: null,
        start_time: "08:00:00",
        interval_start: "2030-01-05T08:00:00+05:30",
      },
    ];
    const day = calculateWorkforceDay(
      "2030-01-05",
      [cook, { ...cook, id: "cook-2" }],
      [],
      new Map(),
      null,
      [],
      occurrences,
    );
    expect(workforceHour(day, "2030-01-05", 8).available).toHaveLength(2);
    const nine = workforceHour(day, "2030-01-05", 9);
    expect(nine.assigned).toHaveLength(2);
    expect(nine.occurrencePeak).toBe(2);
    expect(
      calculateHiringRecommendation(nine.occurrencePeak, 0, 20),
    ).toMatchObject({ required: 3 });
    expect(workforceHour(day, "2030-01-05", 11).occurrencePeak).toBe(1);
    expect(day[0].occurrenceOverlap).toBe(false);
  });

  it("flags overlaps involving an individual occurrence and a legacy reservation", () => {
    const day = calculateWorkforceDay(
      "2030-01-05",
      [cook],
      [booking],
      new Map(),
      null,
      [],
      [
        {
          id: "occurrence",
          booking_id: "another-booking",
          service_date: "2030-01-05",
          start_time: "09:30",
          end_time: "10:30",
          status: "scheduled",
          assigned_cook_id: "cook-1",
          address_id: "address-1",
          service_area_id: "area-1",
          interval_start: "2030-01-05T09:30:00+05:30",
          interval_end: "2030-01-05T10:30:00+05:30",
          interval_source: "scheduled",
        },
      ],
    );
    expect(day[0].occurrenceOverlap).toBe(true);
    expect(workforceHour(day, "2030-01-05", 9).available).toHaveLength(0);
  });

  it("attributes hourly demand to the visit locality and uses completed actual intervals", () => {
    const visit: WorkforceOccurrence = {
      id: "visit-1",
      booking_id: "booking",
      service_date: "2030-01-05",
      start_time: "09:00",
      end_time: "10:00",
      status: "completed",
      assigned_cook_id: "cook-1",
      address_id: "address-1",
      service_area_id: "area-2",
      interval_start: "2030-01-05T10:15:00+05:30",
      interval_end: "2030-01-05T11:15:00+05:30",
      interval_source: "actual",
    };
    const planned: WorkforceOccurrence = {
      ...visit,
      id: "visit-2",
      status: "planned",
      assigned_cook_id: null,
      interval_source: "scheduled",
      interval_start: "2030-01-05T10:30:00+05:30",
      interval_end: "2030-01-05T11:30:00+05:30",
    };
    expect(
      summarizeOccurrenceDemand([visit, planned], "2030-01-05", 9, "area-2"),
    ).toEqual({ assigned: 0, unassignedPlanned: 0, peak: 0 });
    expect(
      summarizeOccurrenceDemand([visit, planned], "2030-01-05", 10, "area-1")
        .peak,
    ).toBe(0);
    expect(
      summarizeOccurrenceDemand([visit, planned], "2030-01-05", 10, "area-2"),
    ).toEqual({ assigned: 1, unassignedPlanned: 1, peak: 1 });
    const day = calculateWorkforceDay(
      "2030-01-05",
      [cook],
      [],
      new Map(),
      null,
      [],
      [visit],
    );
    expect(workforceHour(day, "2030-01-05", 9).assigned).toHaveLength(0);
    expect(workforceHour(day, "2030-01-05", 10).assigned).toHaveLength(1);
    expect(
      summarizeOccurrenceDemand(
        [{ ...visit, status: "planned" }],
        "2030-01-05",
        10,
        "area-2",
      ).peak,
    ).toBe(1);
    expect(
      summarizeOccurrenceDemand(
        [{ ...visit, status: "cancelled" }],
        "2030-01-05",
        10,
        "area-2",
      ).peak,
    ).toBe(0);
    const laggingStatus = calculateWorkforceDay(
      "2030-01-05",
      [cook],
      [],
      new Map(),
      null,
      [],
      [{ ...visit, status: "planned" }],
    );
    expect(workforceHour(laggingStatus, "2030-01-05", 10).assigned).toHaveLength(
      1,
    );
  });

  it("calculates peak simultaneous visits rather than cooks booked at any point in an hour", () => {
    const cooks = [cook, { ...cook, id: "cook-2" }];
    const first = { ...booking, start_time: "09:00:00", end_time: "09:20:00" };
    const second = {
      ...booking,
      cook_id: "cook-2",
      start_time: "09:20:00",
      end_time: "09:50:00",
    };
    const build = (visits: WorkforceBooking[]) =>
      workforceHour(
        calculateWorkforceDay("2030-01-05", cooks, visits, new Map(), null, []),
        "2030-01-05",
        9,
      );
    expect(build([first, second]).assigned).toHaveLength(2);
    expect(build([first, second]).peakConcurrent).toBe(1);
    const overlapping = build([first, { ...second, start_time: "09:19:00" }]);
    expect(overlapping.peakConcurrent).toBe(2);
    expect(
      calculateHiringRecommendation(overlapping.peakConcurrent, 2, 20),
    ).toMatchObject({ required: 3, additional: 1 });
  });
  it("uses the assigned legacy occurrence cook only on the matching date", () => {
    const assignments = [
      {
        booking_id: "booking-1",
        service_date: "2030-01-05",
        assigned_cook_id: "cook-2",
      },
    ];
    const bookings = [{ ...booking, id: "booking-1" }];
    const cooks = [cook, { ...cook, id: "cook-2" }];
    const day = calculateWorkforceDay(
      "2030-01-05",
      cooks,
      applyWorkforceAssignments("2030-01-05", bookings, assignments),
      new Map(),
      null,
      [],
    );
    expect(
      workforceHour(day, "2030-01-05", 9).assigned.map(
        (entry) => entry.cook.id,
      ),
    ).toEqual(["cook-2"]);
    expect(
      applyWorkforceAssignments("2030-01-06", bookings, assignments)[0].cook_id,
    ).toBe("cook-1");
    expect(calculateHiringRecommendation(null, null, 20)).toEqual({
      status: "INSUFFICIENT_DATA",
    });
  });
  it("uses explicit localities and counts a cook once across overlapping areas", () => {
    const coverage = new Map([["cook-1", ["area-1", "area-2"]]]);
    expect(
      calculateWorkforceDay("2030-01-05", [cook], [], coverage, null, []),
    ).toHaveLength(1);
    expect(
      calculateWorkforceDay("2030-01-05", [cook], [], coverage, "area-1", []),
    ).toHaveLength(1);
    expect(
      calculateWorkforceDay("2030-01-05", [cook], [], coverage, "other", []),
    ).toHaveLength(0);
    expect(
      calculateWorkforceDay("2030-01-05", [cook], [], new Map(), "area-1", []),
    ).toHaveLength(0);
  });

  it("requires a full shift hour and excludes any overlapping booking", () => {
    const day = calculateWorkforceDay(
      "2030-01-05",
      [cook],
      [booking],
      new Map(),
      null,
      [],
    );
    expect(workforceHour(day, "2030-01-05", 8).available).toHaveLength(1);
    expect(workforceHour(day, "2030-01-05", 9).assigned).toHaveLength(1);
    expect(workforceHour(day, "2030-01-05", 9).available).toHaveLength(0);
    expect(workforceHour(day, "2030-01-05", 10).available).toHaveLength(1);
    expect(workforceHour(day, "2030-01-05", 12).available).toHaveLength(0);
  });

  it("keeps off-day or inactive bookings visible without calling those cooks available", () => {
    const off = { ...cook, available_weekdays: [1] };
    const day = calculateWorkforceDay(
      "2030-01-05",
      [off],
      [booking],
      new Map(),
      null,
      [],
    );
    expect(workforceHour(day, "2030-01-05", 9).assigned).toHaveLength(1);
    expect(workforceHour(day, "2030-01-05", 9).available).toHaveLength(0);
    expect(day[0].utilization).toBeNull();
    const inactive = calculateWorkforceDay(
      "2030-01-05",
      [{ ...cook, is_active: false }],
      [],
      new Map(),
      null,
      [],
    );
    expect(workforceHour(inactive, "2030-01-05", 8).available).toHaveLength(0);
  });

  it("expands recurring schedules and handles month-end anchors", () => {
    const monthly: WorkforceBooking = {
      ...booking,
      schedule_type: "recurring",
      recurrence_frequency: "monthly",
      service_date: null,
      subscription_start_date: "2030-01-31",
    };
    const day = calculateWorkforceDay(
      "2030-02-28",
      [cook],
      [monthly],
      new Map(),
      null,
      [],
    );
    expect(workforceHour(day, "2030-02-28", 9).assigned).toHaveLength(1);
    expect(
      workforceHour(
        calculateWorkforceDay(
          "2030-02-27",
          [cook],
          [monthly],
          new Map(),
          null,
          [],
        ),
        "2030-02-27",
        9,
      ).assigned,
    ).toHaveLength(0);
  });

  it("uses the selected weekday and subscription start for weekly visits", () => {
    const weekly: WorkforceBooking = {
      ...booking,
      schedule_type: "recurring",
      recurrence_frequency: "weekly",
      service_date: null,
      subscription_start_date: "2030-01-05",
      weekdays: [6],
    };
    const covered = new Map([["cook-1", ["area-1"]]]);
    const before = calculateWorkforceDay(
      "2029-12-29",
      [cook],
      [weekly],
      covered,
      "area-1",
      [],
    );
    const matching = calculateWorkforceDay(
      "2030-01-05",
      [cook],
      [weekly],
      covered,
      "area-1",
      [],
    );
    const offDay = calculateWorkforceDay(
      "2030-01-06",
      [cook],
      [weekly],
      covered,
      "area-1",
      [],
    );
    expect(workforceHour(before, "2029-12-29", 9).assigned).toHaveLength(0);
    expect(workforceHour(matching, "2030-01-05", 9).assigned).toHaveLength(1);
    expect(workforceHour(offDay, "2030-01-06", 9).assigned).toHaveLength(0);
  });

  it("does not mark unconfirmed or partially matching windows as a free full hour", () => {
    const partial = { ...cook, available_from: "08:30:00" };
    const unconfirmed = {
      ...cook,
      id: "cook-2",
      evening_available_from: null,
      evening_available_to: null,
    };
    const day = calculateWorkforceDay(
      "2030-01-05",
      [partial, unconfirmed],
      [],
      new Map(),
      null,
      [],
    );
    expect(workforceHour(day, "2030-01-05", 8).available).toHaveLength(0);
    expect(
      workforceHour(day, "2030-01-05", 9).available.map(
        (entry) => entry.cook.id,
      ),
    ).toEqual(["cook-1"]);
  });

  it("unions overlapping booking time when calculating utilization", () => {
    const overlapping = {
      ...booking,
      start_time: "09:30:00",
      end_time: "10:30:00",
    };
    const day = calculateWorkforceDay(
      "2030-01-05",
      [cook],
      [booking, overlapping],
      new Map(),
      null,
      [],
    );
    expect(day[0].utilization).toBe(19);
    expect(workforceHour(day, "2030-01-05", 10).available).toHaveLength(0);
  });

  it("does not invent a recurring start date", () => {
    expect(() =>
      calculateWorkforceDay(
        "2030-01-05",
        [cook],
        [{ ...booking, schedule_type: "recurring", service_date: null }],
        new Map(),
        null,
        [],
      ),
    ).toThrow("missing its start date");
  });

  it("excludes approved full-day and partial-day leave only on overlapping hours", () => {
    const leave: WorkforceLeave[] = [
      {
        cook_id: "cook-1",
        leave_date: "2030-01-05",
        start_time: "09:30:00",
        end_time: "10:15:00",
        status: "approved",
      },
      {
        cook_id: "cook-2",
        leave_date: "2030-01-05",
        start_time: "00:00:00",
        end_time: "24:00:00",
        status: "approved",
      },
      {
        cook_id: "cook-3",
        leave_date: "2030-01-05",
        start_time: "00:00:00",
        end_time: "24:00:00",
        status: "pending",
      },
      {
        cook_id: "cook-4",
        leave_date: "2030-01-05",
        start_time: "00:00:00",
        end_time: "24:00:00",
        status: "rejected",
      },
      {
        cook_id: "cook-5",
        leave_date: "2030-01-06",
        start_time: "00:00:00",
        end_time: "24:00:00",
        status: "approved",
      },
    ];
    const cooks = [
      cook,
      ...[2, 3, 4, 5].map((n) => ({ ...cook, id: `cook-${n}` })),
    ];
    const day = calculateWorkforceDay(
      "2030-01-05",
      cooks,
      [],
      new Map(),
      null,
      leave,
    );
    const before = workforceHour(day, "2030-01-05", 8);
    const overlap = workforceHour(day, "2030-01-05", 9);
    const endOverlap = workforceHour(day, "2030-01-05", 10);
    const after = workforceHour(day, "2030-01-05", 11);
    expect(before.available.map((entry) => entry.cook.id)).toEqual([
      "cook-1",
      "cook-3",
      "cook-4",
      "cook-5",
    ]);
    expect(overlap.onLeave.map((entry) => entry.cook.id)).toEqual([
      "cook-1",
      "cook-2",
    ]);
    expect(overlap.available.map((entry) => entry.cook.id)).toEqual([
      "cook-3",
      "cook-4",
      "cook-5",
    ]);
    expect(overlap.leaveImpact).toHaveLength(2);
    expect(endOverlap.leaveImpact).toHaveLength(2);
    expect(after.leaveImpact).toHaveLength(1);
    expect(
      calculateHiringRecommendation(4, overlap.available.length, 20),
    ).toEqual({
      status: "AVAILABLE",
      required: 5,
      additional: 2,
    });
  });

  it("counts affected cooks without double-counting booking conflicts or duplicate leave", () => {
    const leave: WorkforceLeave[] = [
      {
        cook_id: "cook-1",
        leave_date: "2030-01-05",
        start_time: "09:00:00",
        end_time: "10:00:00",
        status: "approved",
      },
      {
        cook_id: "cook-1",
        leave_date: "2030-01-05",
        start_time: "09:15:00",
        end_time: "09:30:00",
        status: "approved",
      },
      {
        cook_id: "cook-2",
        leave_date: "2030-01-05",
        start_time: "09:00:00",
        end_time: "10:00:00",
        status: "approved",
      },
      {
        cook_id: "cook-3",
        leave_date: "2030-01-05",
        start_time: "09:00:00",
        end_time: "10:00:00",
        status: "approved",
      },
    ];
    const cooks = [
      cook,
      { ...cook, id: "cook-2" },
      { ...cook, id: "cook-3", is_active: false },
    ];
    const coverage = new Map([
      ["cook-1", ["area-1"]],
      ["cook-2", ["area-1"]],
      ["cook-3", ["area-1"]],
    ]);
    const day = calculateWorkforceDay(
      "2030-01-05",
      cooks,
      [booking],
      coverage,
      "area-1",
      leave,
    );
    const result = workforceHour(day, "2030-01-05", 9);
    expect(result.onLeave).toHaveLength(2);
    expect(result.assigned).toHaveLength(1);
    expect(result.leaveImpact.map((entry) => entry.cook.id)).toEqual([
      "cook-2",
    ]);
    expect(result.available).toHaveLength(0);
    expect(workforceHour(day, "2030-01-05", 10).onLeave).toHaveLength(0);
  });

  it("uses India-local midnight boundaries and scopes leave counts to the selected locality", () => {
    const leave: WorkforceLeave[] = [
      {
        cook_id: "cook-1",
        leave_date: "2030-01-05",
        start_time: "00:00:00",
        end_time: "24:00:00",
        status: "approved",
      },
      {
        cook_id: "cook-2",
        leave_date: "2030-01-05",
        start_time: "00:00:00",
        end_time: "24:00:00",
        status: "approved",
      },
    ];
    const cooks = [cook, { ...cook, id: "cook-2" }];
    const coverage = new Map([
      ["cook-1", ["area-1"]],
      ["cook-2", ["area-2"]],
    ]);
    const day = calculateWorkforceDay(
      "2030-01-05",
      cooks,
      [],
      coverage,
      "area-1",
      leave,
    );
    expect(workforceHour(day, "2030-01-05", 0).onLeave).toHaveLength(1);
    expect(workforceHour(day, "2030-01-05", 23).onLeave).toHaveLength(1);
    expect(workforceHour(day, "2030-01-06", 0).onLeave).toHaveLength(0);
    expect(workforceHour(day, "2030-01-05", 0).leaveImpact).toHaveLength(0);
  });
});
