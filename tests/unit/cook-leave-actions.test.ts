import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCookSession: vi.fn(),
  requireAdminSession: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/supabase/cook-session", () => ({
  requireCookSession: mocks.requireCookSession,
}));
vi.mock("@/lib/supabase/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { reviewCookLeave, submitCookLeave } from "@/app/actions/cook-leave";

describe("cook leave actions", () => {
  beforeEach(() => vi.resetAllMocks());

  it("requires an admin session before reviewing leave", async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error("not admin"));
    await expect(reviewCookLeave({}, new FormData())).rejects.toThrow(
      "not admin",
    );
  });

  it("requires a cook session before submitting leave", async () => {
    mocks.requireCookSession.mockRejectedValue(new Error("not cook"));
    await expect(submitCookLeave({}, new FormData())).rejects.toThrow(
      "not cook",
    );
  });

  it("rejects a partial interval ending before it starts", async () => {
    const rpc = vi.fn();
    mocks.requireCookSession.mockResolvedValue({ supabase: { rpc } });
    const form = new FormData();
    form.set("date", "2027-01-02");
    form.set("type", "partial");
    form.set("start", "15:00");
    form.set("end", "14:00");
    form.set("reason", "Appointment");
    expect(await submitCookLeave({}, form)).toMatchObject({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends a full-day request without partial times", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    mocks.requireCookSession.mockResolvedValue({ supabase: { rpc } });
    const form = new FormData();
    form.set("date", "2027-01-02");
    form.set("type", "full");
    form.set("reason", "Appointment");
    expect(await submitCookLeave({}, form)).toMatchObject({
      status: "success",
    });
    expect(rpc).toHaveBeenCalledWith("submit_cook_leave", {
      p_date: "2027-01-02",
      p_start: null,
      p_end: null,
      p_full_day: true,
      p_reason: "Appointment",
    });
  });
});
