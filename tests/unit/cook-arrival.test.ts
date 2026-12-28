import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCookSession: vi.fn(),
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/cook-session", () => ({
  requireCookSession: mocks.requireCookSession,
}));

import {
  markCookVisitArrived,
  verifyCookBookingVisitOtp,
} from "@/app/actions/cook-visits";

function form(date = "2030-01-03") {
  const data = new FormData();
  data.set("bookingId", "f7000000-0000-4000-8000-000000000005");
  data.set("serviceDate", date);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireCookSession.mockResolvedValue({
    supabase: { rpc: mocks.rpc },
  });
  mocks.rpc.mockResolvedValue({ data: "arrived", error: null });
});

describe("markCookVisitArrived", () => {
  it("uses the authenticated cook client to record arrival", async () => {
    expect(await markCookVisitArrived({}, form())).toMatchObject({
      status: "success",
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "mark_cook_booking_visit_arrived",
      expect.objectContaining({ p_service_date: "2030-01-03" }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/cook/schedule");
  });

  it("rejects malformed dates without writing", async () => {
    expect(await markCookVisitArrived({}, form("not-a-date"))).toMatchObject({
      status: "error",
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("reports visits outside today's schedule", async () => {
    mocks.rpc.mockResolvedValue({ data: "visit_not_today", error: null });
    expect(await markCookVisitArrived({}, form())).toMatchObject({
      status: "error",
      message: "Arrival can be marked on the day of the visit.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not write without a verified cook session", async () => {
    mocks.requireCookSession.mockRejectedValue(new Error("No cook session"));
    await expect(markCookVisitArrived({}, form())).rejects.toThrow(
      "No cook session",
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("surfaces database errors instead of reporting success", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "offline" } });
    await expect(markCookVisitArrived({}, form())).rejects.toThrow(
      "Unable to record arrival",
    );
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("does not route occurrence-ID arrival or verification to legacy RPCs", async () => {
    const request = form();
    request.set("occurrenceId", "f7000000-0000-4000-8000-000000000006");
    request.set("phase", "start");
    request.set("otp", "123456");
    expect(await markCookVisitArrived({}, request)).toMatchObject({
      status: "error",
    });
    expect(await verifyCookBookingVisitOtp({}, request)).toMatchObject({
      status: "error",
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
