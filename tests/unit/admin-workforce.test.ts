import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const loadWorkforceData = vi.hoisted(() => vi.fn());
const loadWorkforcePlanningSettings = vi.hoisted(() => vi.fn());
vi.mock("@/lib/database/workforce", () => ({
  loadWorkforceData,
  loadWorkforcePlanningSettings,
}));
vi.mock("@/app/actions/customer-sign-out", () => ({ signOutPortal: vi.fn() }));
vi.mock("@/app/actions/admin-cook-localities", () => ({
  updateAdminCookLocalities: vi.fn(),
}));
vi.mock("@/app/actions/cook-portal", () => ({
  updateCookServiceAreas: vi.fn(),
}));
vi.mock("@/app/actions/admin-workforce-settings", () => ({
  updateWorkforceSettings: vi.fn(),
}));

import { AdminWorkforce } from "@/components/portals/admin-workforce";

const admin = {} as SupabaseClient<Database>;
const areaId = "e3000000-0000-4000-8000-000000000001";

describe("admin workforce view", () => {
  beforeEach(() => {
    loadWorkforcePlanningSettings.mockResolvedValue({
      reserve: 20,
      windows: [
        {
          id: "breakfast_lunch",
          label: "Breakfast and lunch",
          start: "06:00",
          end: "15:00",
        },
        {
          id: "evening_snacks",
          label: "Evening snacks",
          start: "15:00",
          end: "18:00",
        },
        { id: "dinner", label: "Dinner", start: "18:00", end: "22:00" },
      ],
    });
    loadWorkforceData.mockReset();
    loadWorkforceData.mockResolvedValue({
      cooks: [
        {
          id: "cook-1",
          display_name: "Cook one",
          is_active: true,
          service_postal_codes: ["411001"],
          available_weekdays: [1, 2, 3, 4, 5, 6, 7],
          available_from: "08:00:00",
          available_to: "12:00:00",
          evening_available_from: "16:00:00",
          evening_available_to: "20:00:00",
        },
      ],
      bookings: [],
      occurrences: [],
      occurrenceConflicts: [],
      leave: [],
      areas: [{ id: areaId, name: "Kharadi", postal_codes: ["411001"] }],
      coverage: [{ cook_id: "cook-1", service_area_id: areaId }],
    });
  });

  it("shows cook-confirmed locality coverage and planning limitations", async () => {
    const element = await AdminWorkforce({
      admin,
      searchParams: Promise.resolve({
        date: "2030-01-05",
        hour: "9",
        area: areaId,
      }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Kharadi");
    expect(html).toContain("Cook one");
    expect(html).toContain("Free for the full hour");
    expect(html).toContain("Customer bookings also");
    expect(html).toContain("require matching locality and PIN coverage");
    expect(html).toContain("Insufficient data");
    expect(html).toContain("Individual-visit peak");
    expect(html).toContain(
      "Individual-visit demand uses the visit address locality",
    );
    expect(html).toContain("Projected demand");
    expect(html).toContain("20%");
    expect(html).toContain("Breakfast and lunch");
  });

  it("rejects malformed filters before loading workforce data", async () => {
    const element = await AdminWorkforce({
      admin,
      searchParams: Promise.resolve({ date: "not-a-date" }),
    });
    expect(renderToStaticMarkup(element)).toContain("filters are not valid");
    expect(loadWorkforceData).not.toHaveBeenCalled();
  });

  it("shows assigned occurrence demand separately from unassigned proposals", async () => {
    loadWorkforceData.mockResolvedValue({
      cooks: [
        {
          id: "cook-1",
          display_name: "Cook one",
          is_active: true,
          service_postal_codes: ["411001"],
          available_weekdays: [1, 2, 3, 4, 5, 6, 7],
          available_from: "08:00",
          available_to: "12:00",
          evening_available_from: "16:00",
          evening_available_to: "20:00",
          primary_service_area_id: areaId,
        },
      ],
      bookings: [],
      occurrences: [
        {
          id: "visit-1",
          booking_id: "booking",
          service_date: "2030-01-05",
          start_time: "09:00",
          end_time: "10:30",
          status: "scheduled",
          assigned_cook_id: "cook-1",
          address_id: "address-1",
          service_area_id: areaId,
          interval_start: "2030-01-05T09:00:00+05:30",
          interval_end: "2030-01-05T10:30:00+05:30",
          interval_source: "scheduled",
        },
        {
          id: "visit-2",
          booking_id: "booking",
          service_date: "2030-01-05",
          start_time: "09:30",
          end_time: "10:30",
          status: "planned",
          assigned_cook_id: null,
          address_id: "address-1",
          service_area_id: areaId,
          interval_start: "2030-01-05T09:30:00+05:30",
          interval_end: "2030-01-05T10:30:00+05:30",
          interval_source: "scheduled",
        },
      ],
      occurrenceConflicts: [
        {
          cook_id: "cook-1",
          first_occurrence_id: "visit-1",
          second_occurrence_id: "visit-3",
          first_start: "2030-01-05T09:00:00+05:30",
          first_end: "2030-01-05T10:30:00+05:30",
          second_start: "2030-01-05T10:35:00+05:30",
          second_end: "2030-01-05T11:35:00+05:30",
          first_source: "actual",
          second_source: "scheduled",
          first_area_id: areaId,
          second_area_id: areaId,
          conflict_type: "travel",
          reason: "Not enough time for travel and the required buffer",
        },
      ],
      leave: [],
      areas: [{ id: areaId, name: "Kharadi", postal_codes: ["411001"] }],
      coverage: [{ cook_id: "cook-1", service_area_id: areaId }],
    });
    const html = renderToStaticMarkup(
      await AdminWorkforce({
        admin,
        searchParams: Promise.resolve({ date: "2030-01-05", hour: "9" }),
      }),
    );
    expect(html).toMatch(/Individual-visit peak<\/p><p[^>]*>1<\/p>/);
    expect(html).toMatch(
      /Cooks required for individual-visit peak \(20% reserve\)<\/p><p[^>]*>2<\/p>/,
    );
    expect(html).toMatch(
      /Unassigned planned visits during the hour \(not confirmed\)<\/p><p[^>]*>1<\/p>/,
    );
    expect(html).toContain("Travel conflict");
    expect(html).toContain("visit-1");
    expect(html).toContain("visit-3");
    expect(html).toContain("(actual)");
    expect(html).toContain(
      "Not enough time for travel and the required buffer",
    );
    expect(html).toContain("Insufficient data");
  });

  it("explains when no active localities are configured", async () => {
    loadWorkforceData.mockResolvedValue({
      cooks: [],
      bookings: [],
      occurrences: [],
      occurrenceConflicts: [],
      leave: [],
      areas: [],
      coverage: [],
    });
    const element = await AdminWorkforce({
      admin,
      searchParams: Promise.resolve({ date: "2030-01-05" }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("No active localities are configured");
    expect(html).toContain("No cook profiles match this view");
  });

  it("shows approved-leave counts, capacity impact and existing booking conflicts", async () => {
    loadWorkforceData.mockResolvedValue({
      cooks: [
        {
          id: "cook-1",
          display_name: "Cook one",
          is_active: true,
          service_postal_codes: ["411001"],
          available_weekdays: [1, 2, 3, 4, 5, 6, 7],
          available_from: "08:00:00",
          available_to: "12:00:00",
          evening_available_from: "16:00:00",
          evening_available_to: "20:00:00",
          primary_service_area_id: areaId,
        },
        {
          id: "cook-2",
          display_name: "Cook two",
          is_active: true,
          service_postal_codes: ["411001"],
          available_weekdays: [1, 2, 3, 4, 5, 6, 7],
          available_from: "08:00:00",
          available_to: "12:00:00",
          evening_available_from: "16:00:00",
          evening_available_to: "20:00:00",
          primary_service_area_id: areaId,
        },
      ],
      bookings: [
        {
          cook_id: "cook-1",
          schedule_type: "one_time",
          recurrence_frequency: null,
          service_date: "2030-01-05",
          subscription_start_date: null,
          weekdays: null,
          start_time: "09:00:00",
          end_time: "10:00:00",
        },
      ],
      occurrences: [],
      occurrenceConflicts: [],
      leave: ["cook-1", "cook-2"].map((id) => ({
        cook_id: id,
        leave_date: "2030-01-05",
        start_time: "09:30:00",
        end_time: "10:30:00",
        status: "approved",
      })),
      areas: [{ id: areaId, name: "Kharadi", postal_codes: ["411001"] }],
      coverage: [
        { cook_id: "cook-1", service_area_id: areaId },
        { cook_id: "cook-2", service_area_id: areaId },
      ],
    });
    const element = await AdminWorkforce({
      admin,
      searchParams: Promise.resolve({
        date: "2030-01-05",
        hour: "9",
        area: areaId,
      }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toMatch(/Active cooks on approved leave<\/p><p[^>]*>2<\/p>/);
    expect(html).toMatch(
      /Otherwise-free cooks unavailable due to leave<\/p><p[^>]*>1<\/p>/,
    );
    expect(html).toContain("Booked during this hour · Approved leave conflict");
    expect(html).toContain("Approved leave during this hour");
    expect(html).toContain("Insufficient data");
    expect(html).toContain("20%");
  });
});
