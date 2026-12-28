import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  upsert: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("@/lib/service-pricing-settings", () => ({
  servicePriceSettings: {},
}));

import { updateRiseHourlyRate } from "@/app/actions/admin-pricing";

function form(plan: string, rate: string) {
  const data = new FormData();
  data.set("plan", plan);
  data.set("rate", rate);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdminSession.mockResolvedValue({
    userId: "admin-id",
    admin: { from: () => ({ upsert: mocks.upsert }) },
  });
  mocks.upsert.mockResolvedValue({ error: null });
});

describe("updateRiseHourlyRate", () => {
  it("saves only the selected plan through an authenticated admin session", async () => {
    const result = await updateRiseHourlyRate({}, form("weekly_twice", "250"));

    expect(result).toMatchObject({ status: "success", rate: 250 });
    expect(mocks.requireAdminSession).toHaveBeenCalledOnce();
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        key: "rise_rate_weekly_twice",
        numeric_value: 250,
        updated_by: "admin-id",
      }),
      { onConflict: "key" },
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/pricing");
  });

  it("rejects invalid rates and unknown plans without writing", async () => {
    expect(
      await updateRiseHourlyRate({}, form("weekly_once", "0")),
    ).toMatchObject({
      status: "error",
    });
    expect(
      await updateRiseHourlyRate({}, form("invalid", "100")),
    ).toMatchObject({
      status: "error",
    });
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("reports a database failure without claiming the rate was saved", async () => {
    mocks.upsert.mockResolvedValue({ error: { message: "database error" } });

    expect(
      await updateRiseHourlyRate({}, form("one_time", "200")),
    ).toMatchObject({
      status: "error",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not write when the admin session cannot be verified", async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error("No admin session"));

    await expect(
      updateRiseHourlyRate({}, form("one_time", "200")),
    ).rejects.toThrow("No admin session");
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
