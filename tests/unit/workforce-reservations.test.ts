import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { loadWorkforceData } from "@/lib/database/workforce";
import type { Database } from "@/types/database";

const date = "2030-01-05";

function clientWithReservations(failClassification = false) {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const table = url.pathname.split("/").pop();
    if (table === "admin_workforce_legacy_parent_ids" && failClassification) {
      return new Response(JSON.stringify({ message: "Unavailable" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    const booking = {
      cook_id: "cook",
      schedule_type: "one_time",
      recurrence_frequency: null,
      service_date: date,
      subscription_start_date: null,
      weekdays: [],
      start_time: "09:00",
      end_time: "10:00",
    };
    const rows: Record<string, unknown[]> = {
      customer_bookings: [
        { ...booking, id: "legacy" },
        { ...booking, id: "occurrence-only" },
      ],
      booking_occurrence_assignments: [
        { booking_id: "legacy", service_date: date, assigned_cook_id: "replacement" },
      ],
      admin_workforce_legacy_parent_ids: [{ booking_id: "legacy" }],
      admin_workforce_occurrences: [
        { id: "visit", booking_id: "occurrence-only", assigned_cook_id: "cook" },
      ],
    };
    return new Response(JSON.stringify(rows[table ?? ""] ?? []), {
      headers: { "Content-Type": "application/json" },
    });
  });
  return createClient<Database>("http://localhost:54321", "test-key", {
    global: { fetch: fetcher },
  });
}

describe("workforce parent reservations", () => {
  it("keeps classified legacy assignments and avoids counting occurrence-only parents", async () => {
    const result = await loadWorkforceData(clientWithReservations(), date);
    expect(result.bookings).toHaveLength(1);
    expect(result.bookings[0].cook_id).toBe("replacement");
    expect(result.occurrences.map(({ id }) => id)).toEqual(["visit"]);
  });

  it("does not silently omit reservations when classification fails", async () => {
    await expect(loadWorkforceData(clientWithReservations(true), date)).rejects.toThrow(
      "Unable to load legacy parent reservations.",
    );
  });
});
