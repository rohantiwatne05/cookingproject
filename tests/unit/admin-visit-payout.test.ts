import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import {
  recordCookPayout,
  reconcileHistoricalVisit,
} from "@/app/actions/admin-payout";

const cookId = "a2000000-0000-4000-8000-000000000002";
const visitId = "a2000000-0000-4000-8000-000000000007";

function form() {
  const data = new FormData();
  data.set("cookId", cookId);
  data.set("amount", "100");
  data.set("periodLabel", "Test period");
  data.set("referenceNote", "Transfer reference 123");
  data.set("transferConfirmed", "on");
  data.append("visitIds", visitId);
  return data;
}

describe("visit-linked payouts", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    requireAdminSession.mockReset().mockResolvedValue({
      admin: { rpc },
      userId: "admin",
    });
  });

  it("records the selected visits through the protected atomic function", async () => {
    expect((await recordCookPayout({}, form())).status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("record_confirmed_cook_payout_for_visits", {
      p_cook_id: cookId,
      p_amount: 100,
      p_period_label: "Test period",
      p_reference_note: "Transfer reference 123",
      p_recorded_by: "admin",
      p_visit_ids: [visitId],
      p_transfer_confirmed: true,
    });
  });

  it("rejects missing and duplicate visits without recording a payout", async () => {
    const missing = form();
    missing.delete("visitIds");
    expect((await recordCookPayout({}, missing)).status).toBe("error");
    const duplicate = form();
    duplicate.append("visitIds", visitId);
    expect((await recordCookPayout({}, duplicate)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires a transfer reference and explicit confirmation", async () => {
    const missingEvidence = form();
    missingEvidence.delete("referenceNote");
    expect((await recordCookPayout({}, missingEvidence)).status).toBe("error");
    const missingConfirmation = form();
    missingConfirmation.delete("transferConfirmed");
    expect((await recordCookPayout({}, missingConfirmation)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires an admin session and reports failed writes", async () => {
    requireAdminSession.mockRejectedValueOnce(new Error("not authorized"));
    await expect(recordCookPayout({}, form())).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ error: new Error("already paid") });
    expect((await recordCookPayout({}, form())).status).toBe("error");
  });

  it("requires evidence and attestation before reconciling a historical visit", async () => {
    const data = new FormData();
    data.set("visitId", visitId);
    data.set("decision", "verified_unpaid");
    data.set("evidence", "Bank statement reviewed");
    expect((await reconcileHistoricalVisit({}, data)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
    data.set("attested", "on");
    expect((await reconcileHistoricalVisit({}, data)).status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("reconcile_historical_visit", {
      p_visit_id: visitId,
      p_decision: "verified_unpaid",
      p_evidence: "Bank statement reviewed",
      p_attested: true,
      p_admin_id: "admin",
    });
  });

  it("does not allow a non-admin to reconcile a historical visit", async () => {
    requireAdminSession.mockRejectedValueOnce(new Error("not authorized"));
    await expect(reconcileHistoricalVisit({}, new FormData())).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
