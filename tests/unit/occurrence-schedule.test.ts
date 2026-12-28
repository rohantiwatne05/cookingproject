import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listCookSchedule } from "@/lib/database/cook-bookings";
import type { Database } from "@/types/database";

const booking = {
  id: "booking-1",
  address_id: "address-1",
  schedule_type: "recurring",
  recurrence_frequency: "weekly",
  service_date: null,
  subscription_start_date: "2030-01-01",
  weekdays: [1, 2, 3, 4, 5],
  start_time: "09:00",
  end_time: "10:00",
  party_size: 2,
  selected_items: [],
  status: "confirmed",
  created_at: "2030-01-01T00:00:00Z",
};
const assignment = {
  booking_id: booking.id,
  service_date: "2030-01-07",
  original_cook_id: "original",
  assigned_cook_id: "replacement",
  status: "reassigned",
};
const visits = [
  {
    booking_id: booking.id,
    service_date: "2030-01-07",
    id: "visit-1",
    arrived_at: null,
    started_at: null,
    completed_at: null,
  },
  {
    booking_id: booking.id,
    service_date: "2030-01-08",
    id: "visit-2",
    arrived_at: null,
    started_at: null,
    completed_at: null,
  },
];

function client(
  userId: "original" | "replacement",
  occurrences: object[] = [],
  backedBookingIds: string[] = [],
) {
  return {
    rpc: (name: string) => ({
      range: async () => ({
        data:
          name === "cook_occurrence_backed_bookings"
            ? backedBookingIds.map((booking_id) => ({ booking_id }))
            : occurrences,
        error: null,
      }),
    }),
    from(table: string) {
      if (table === "customer_bookings") {
        return {
          select: () => ({
            eq: (field: string) =>
              field === "cook_id"
                ? {
                    eq: () => ({
                      order: async () => ({
                        data: userId === "original" ? [booking] : [],
                        error: null,
                      }),
                    }),
                  }
                : { in: async () => ({ data: [booking], error: null }) },
          }),
        };
      }
      if (table === "booking_occurrence_assignments") {
        return { select: async () => ({ data: [assignment], error: null }) };
      }
      if (table === "customer_addresses") {
        return {
          select: () => ({
            in: async () => ({ data: [{ id: "address-1" }], error: null }),
          }),
        };
      }
      if (table === "booking_destinations") {
        return {
          select: () => ({ in: async () => ({ data: [], error: null }) }),
        };
      }
      if (table === "booking_visits") {
        return {
          select: () => ({
            in: () => ({ order: async () => ({ data: visits, error: null }) }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

describe("occurrence schedule", () => {
  it("removes the reassigned date from the original cook's schedule", async () => {
    const result = await listCookSchedule(client("original"), "original");
    expect(result.error).toBeNull();
    expect(result.data?.[0].excludedDates).toEqual(["2030-01-07"]);
    expect(result.data?.[0].visits.map((visit) => visit.service_date)).toEqual([
      "2030-01-08",
    ]);
  });

  it("shows only the assigned occurrence to the replacement cook", async () => {
    const result = await listCookSchedule(client("replacement"), "replacement");
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(1);
    expect(result.data?.[0].schedule_type).toBe("one_time");
    expect(result.data?.[0].service_date).toBe("2030-01-07");
    expect(result.data?.[0].visits.map((visit) => visit.service_date)).toEqual([
      "2030-01-07",
    ]);
  });

  it("keeps independently scheduled same-day occurrences distinct", async () => {
    const occurrence = {
      booking_id: booking.id,
      service_date: "2030-01-08",
      start_time: "09:00",
      end_time: "10:00",
      party_size: 2,
      selected_items: [],
      booking_created_at: booking.created_at,
      address_id: booking.address_id,
      address: null,
      destination: null,
    };
    const result = await listCookSchedule(
      client("replacement", [
        { ...occurrence, occurrence_id: "occurrence-1" },
        {
          ...occurrence,
          occurrence_id: "occurrence-2",
          start_time: "11:00",
          end_time: "12:30",
        },
      ]),
      "replacement",
    );
    const individual = result.data?.filter((entry) => entry.occurrence_id);
    expect(
      individual?.map((entry) => [
        entry.occurrence_id,
        entry.start_time,
        entry.end_time,
      ]),
    ).toEqual([
      ["occurrence-1", "09:00", "10:00"],
      ["occurrence-2", "11:00", "12:30"],
    ]);
    expect(individual?.every((entry) => entry.visits.length === 0)).toBe(true);
  });

  it("does not display a parent booking when occurrences belong to another cook", async () => {
    const result = await listCookSchedule(
      client("original", [], [booking.id]),
      "original",
    );
    expect(result.data).toEqual([]);
  });

  it("shows assigned occurrences but not the legacy parent for an occurrence-backed booking", async () => {
    const occurrence = {
      occurrence_id: "occurrence-1",
      booking_id: booking.id,
      service_date: "2030-01-08",
      start_time: "09:00",
      end_time: "10:00",
      party_size: 2,
      selected_items: [],
      booking_created_at: booking.created_at,
      address_id: booking.address_id,
      address: null,
      destination: null,
    };
    const result = await listCookSchedule(
      client("original", [occurrence], [booking.id]),
      "original",
    );
    expect(result.data?.map((row) => row.occurrence_id)).toEqual([
      "occurrence-1",
    ]);
  });
});
