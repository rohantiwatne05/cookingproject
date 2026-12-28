import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  getLegacyBookingVisit,
  getOccurrenceBookingVisit,
  requireLegacyVisit,
} from "@/lib/database/booking-visits";
import type { Database } from "@/types/database";

describe("visit identity lookups", () => {
  it("uses booking/date only for legacy visits", async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      void input;
      return Response.json({ id: "legacy" });
    });
    const client = createClient<Database>("http://localhost:54321", "test", {
      global: { fetch },
    });

    const result = await getLegacyBookingVisit(client, "booking", "2030-01-01");
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(result.data?.id).toBe("legacy");
    expect(url.searchParams.get("booking_id")).toBe("eq.booking");
    expect(url.searchParams.get("service_date")).toBe("eq.2030-01-01");
    expect(url.searchParams.get("occurrence_id")).toBe("is.null");
  });

  it("looks up the exact occurrence without using its booking or date", async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      void input;
      return Response.json({ id: "second" });
    });
    const client = createClient<Database>("http://localhost:54321", "test", {
      global: { fetch },
    });

    const result = await getOccurrenceBookingVisit(client, "occurrence-2");
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(result.data?.id).toBe("second");
    expect(url.searchParams.get("occurrence_id")).toBe("eq.occurrence-2");
    expect(url.searchParams.has("booking_id")).toBe(false);
    expect(url.searchParams.has("service_date")).toBe(false);
  });

  it("does not treat an occurrence visit as a legacy visit", () => {
    expect(() => requireLegacyVisit({ booking_id: null })).toThrow(
      "A legacy visit is missing its booking.",
    );
  });
});
