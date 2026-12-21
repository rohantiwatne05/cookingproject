import { describe, expect, it } from "vitest";
import {
  adminBookingsHref,
  hasInvalidAdminBookingDateRange,
  parseAdminBookingFilters,
} from "@/lib/admin-booking-filters";

describe("admin booking filters", () => {
  it("normalizes invalid parameters and caps the search term", () => {
    expect(
      parseAdminBookingFilters({
        page: "0",
        q: ` ${"a".repeat(100)} `,
        status: "unknown",
        from: "2026-02-30",
        to: "not-a-date",
      }),
    ).toEqual({
      search: "a".repeat(80),
      status: "all",
      from: "",
      to: "",
      page: 1,
    });
  });

  it("accepts supported status and valid date filters", () => {
    expect(
      parseAdminBookingFilters({
        page: "3",
        q: "  Rajesh  ",
        status: "confirmed",
        from: "2026-12-01",
        to: "2026-12-31",
      }),
    ).toEqual({
      search: "Rajesh",
      status: "confirmed",
      from: "2026-12-01",
      to: "2026-12-31",
      page: 3,
    });
  });

  it("keeps the active filters when moving between result pages", () => {
    expect(
      adminBookingsHref(
        {
          search: "Pune 411001",
          status: "cancelled",
          from: "",
          to: "2026-12-31",
          page: 1,
        },
        2,
        "subscriptions",
      ),
    ).toBe(
      "/admin/subscriptions?q=Pune+411001&status=cancelled&to=2026-12-31&page=2",
    );
  });

  it("identifies reversed date ranges without rejecting a same-day range", () => {
    expect(
      hasInvalidAdminBookingDateRange({
        from: "2026-12-31",
        to: "2026-12-01",
      }),
    ).toBe(true);
    expect(
      hasInvalidAdminBookingDateRange({
        from: "2026-12-21",
        to: "2026-12-21",
      }),
    ).toBe(false);
  });
});
