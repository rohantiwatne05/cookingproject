import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/customer-session", () => ({
  requireCustomerSession: async () => ({ supabase: { rpc } }),
}));

import { previewMonthlyPackage } from "@/app/actions/customer-bookings";

const input = {
  startDate: "2030-01-01",
  frequency: "monthly_once",
  weeklyOff: 1,
  startTimes: ["09:15"],
  durations: [60],
};
const terms = {
  price_paise: 349900,
  visit_count: 26,
  pricing_version: 1,
  schedule_supported: true,
};
const occurrences = Array.from({ length: 26 }, (_, index) => ({
  service_date: `2030-01-${String(index + 1).padStart(2, "0")}`,
  visit_slot: 1,
  start_time: "09:15",
  end_time: "10:15",
  duration_minutes: 60,
  pricing_version: 1,
}));

describe("monthly package preview", () => {
  beforeEach(() => rpc.mockReset());
  it("uses the configured package price and server-generated visits", async () => {
    rpc.mockImplementation((name: string) =>
      Promise.resolve({
        data: name === "preview_monthly_package" ? [terms] : occurrences,
        error: null,
      }),
    );
    const result = await previewMonthlyPackage(input);
    expect(result.preview?.price_paise).toBe(349900);
    expect(result.occurrences).toHaveLength(26);
    expect(rpc).toHaveBeenCalledWith("preview_monthly_package_occurrences", {
      p_start_date: "2030-01-01",
      p_frequency: "monthly_once",
      p_weekly_off: 1,
      p_start_times: ["09:15"],
      p_durations: [60],
    });
  });
  it("rejects a missing second visit without calling the database", async () => {
    expect(
      (await previewMonthlyPackage({ ...input, frequency: "monthly_twice" }))
        .error,
    ).toContain("each visit");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("reports disabled or missing pricing", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "Monthly package is unavailable" },
    });
    expect((await previewMonthlyPackage(input)).error).toContain("unavailable");
  });
  it("explains overlapping package visits", async () => {
    rpc.mockImplementation((name: string) =>
      Promise.resolve(
        name === "preview_monthly_package"
          ? { data: [terms], error: null }
          : {
              data: null,
              error: { message: "Visits for the same booking cannot overlap" },
            },
      ),
    );
    expect(
      (
        await previewMonthlyPackage({
          ...input,
          frequency: "monthly_twice",
          startTimes: ["09:15", "09:30"],
          durations: [60, 60],
        })
      ).error,
    ).toContain("do not overlap");
  });
  it("rejects a preview if pricing changed between queries", async () => {
    rpc.mockImplementation((name: string) =>
      Promise.resolve({
        data:
          name === "preview_monthly_package"
            ? [terms]
            : occurrences.map((visit) => ({ ...visit, pricing_version: 2 })),
        error: null,
      }),
    );
    expect((await previewMonthlyPackage(input)).error).toContain(
      "settings changed",
    );
  });
  it("keeps the existing terms preview for unsupported package configurations", async () => {
    rpc.mockResolvedValue({
      data: [{ ...terms, schedule_supported: false }],
      error: null,
    });
    const result = await previewMonthlyPackage(input);
    expect(result.preview?.schedule_supported).toBe(false);
    expect(result.occurrences).toBeUndefined();
    expect(rpc).toHaveBeenCalledOnce();
  });
});
