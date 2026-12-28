import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCustomerSession: vi.fn(),
  requireAdminSession: vi.fn(),
  customerRpc: vi.fn(),
  adminRpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/customer-session", () => ({
  requireCustomerSession: mocks.requireCustomerSession,
}));
vi.mock("@/lib/supabase/admin-session", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));

import {
  decideRiseDurationReview,
  requestRiseDurationReview,
} from "@/app/actions/rise-duration-reviews";

const requestId = "f1110000-0000-4000-8003-000000000001";
const dishId = "f1110000-0000-4000-8002-000000000001";
const input = {
  idempotencyKey: requestId,
  serviceDate: "2030-01-03",
  mealType: "lunch",
  householdSize: 5,
  dishIds: [dishId],
};

function decisionForm(decision: string, minutes: string) {
  const data = new FormData();
  data.set("requestId", requestId);
  data.set("decision", decision);
  data.set("minutes", minutes);
  data.set("note", " Reviewed ");
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireCustomerSession.mockResolvedValue({
    supabase: { rpc: mocks.customerRpc },
  });
  mocks.requireAdminSession.mockResolvedValue({
    admin: { rpc: mocks.adminRpc },
    userId: "admin-id",
  });
  mocks.customerRpc.mockResolvedValue({ data: requestId, error: null });
  mocks.adminRpc.mockResolvedValue({ data: requestId, error: null });
});

describe("RISE duration review actions", () => {
  it("requests a review through the authenticated customer client", async () => {
    expect(await requestRiseDurationReview(input)).toEqual({ requestId });
    expect(mocks.customerRpc).toHaveBeenCalledWith(
      "request_rise_duration_review",
      expect.objectContaining({
        p_idempotency_key: requestId,
        p_meal_type: "lunch",
        p_dish_ids: [dishId],
      }),
    );
  });

  it("rejects duplicate or invalid input without calling the database", async () => {
    expect(
      await requestRiseDurationReview({ ...input, dishIds: [dishId, dishId] }),
    ).toHaveProperty("error");
    expect(
      await requestRiseDurationReview({ ...input, householdSize: 0 }),
    ).toHaveProperty("error");
    expect(mocks.customerRpc).not.toHaveBeenCalled();
  });

  it("does not submit without an authenticated customer session", async () => {
    mocks.requireCustomerSession.mockRejectedValue(
      new Error("No customer session"),
    );
    await expect(requestRiseDurationReview(input)).rejects.toThrow(
      "No customer session",
    );
    expect(mocks.customerRpc).not.toHaveBeenCalled();
  });

  it("surfaces changed catalogue details and unexpected database failures", async () => {
    mocks.customerRpc.mockResolvedValueOnce({
      data: null,
      error: {
        message: "One or more selected dishes are unavailable for this meal",
      },
    });
    expect(await requestRiseDurationReview(input)).toHaveProperty("error");
    mocks.customerRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "database unavailable" },
    });
    await expect(requestRiseDurationReview(input)).rejects.toThrow(
      "Unable to request a RISE duration review.",
    );
  });

  it("records an approval using the verified administrator identity", async () => {
    expect(
      await decideRiseDurationReview({}, decisionForm("approved", "120")),
    ).toMatchObject({ status: "success" });
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "decide_rise_duration_review",
      expect.objectContaining({
        p_request_id: requestId,
        p_reviewer_id: "admin-id",
        p_decision: "approved",
        p_duration_minutes: 120,
        p_note: "Reviewed",
      }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/admin/duration-reviews",
    );
  });

  it("rejects invalid approvals and sends no duration for a rejection", async () => {
    expect(
      await decideRiseDurationReview({}, decisionForm("approved", "0")),
    ).toMatchObject({ status: "error" });
    expect(mocks.adminRpc).not.toHaveBeenCalled();

    expect(
      await decideRiseDurationReview({}, decisionForm("rejected", "")),
    ).toMatchObject({ status: "success" });
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "decide_rise_duration_review",
      expect.objectContaining({ p_duration_minutes: null }),
    );
  });

  it("does not write when the admin session cannot be verified", async () => {
    mocks.requireAdminSession.mockRejectedValue(new Error("No admin session"));
    await expect(
      decideRiseDurationReview({}, decisionForm("approved", "120")),
    ).rejects.toThrow("No admin session");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("reports an already-decided request without claiming success", async () => {
    mocks.adminRpc.mockResolvedValue({
      data: null,
      error: { message: "The review request is missing or already decided" },
    });
    expect(
      await decideRiseDurationReview({}, decisionForm("approved", "120")),
    ).toMatchObject({ status: "error" });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
