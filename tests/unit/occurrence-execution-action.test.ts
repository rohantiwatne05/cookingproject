import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
const requireCookSession = vi.hoisted(() => vi.fn());
const requireCustomerSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("@/lib/supabase/cook-session", () => ({ requireCookSession }));
vi.mock("@/lib/supabase/customer-session", () => ({ requireCustomerSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import {
  acceptCookOccurrence,
  transitionAdminOccurrence,
  transitionCookOccurrence,
  transitionCustomerOccurrence,
} from "@/app/actions/occurrence-execution";

function request(action: string) {
  const form = new FormData();
  form.set("occurrenceId", "b1000000-0000-4000-8000-000000000008");
  form.set("action", action);
  form.set("reason", "Needs review");
  return form;
}

describe("occurrence execution actions", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: "verified", error: null });
    requireAdminSession.mockReset().mockResolvedValue({
      admin: { rpc },
      userId: "verified-admin",
    });
    requireCookSession.mockReset().mockResolvedValue({ supabase: { rpc } });
    requireCustomerSession.mockReset().mockResolvedValue({ supabase: { rpc } });
  });

  it("uses the verified admin identity instead of a supplied actor", async () => {
    const form = request("resolve");
    form.set("p_actor", "attacker");
    form.set("userId", "attacker");
    expect(await transitionAdminOccurrence(form)).toMatchObject({
      status: "success",
    });
    expect(rpc).toHaveBeenCalledWith("admin_transition_occurrence_visit", {
      p_occurrence_id: "b1000000-0000-4000-8000-000000000008",
      p_action: "resolve",
      p_actor: "verified-admin",
      p_reason: "Needs review",
    });
  });

  it("rejects unauthorized administrators before calling the service role", async () => {
    requireAdminSession.mockRejectedValueOnce(new Error("not authorized"));
    await expect(transitionAdminOccurrence(request("resolve"))).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not allow a cook to request customer verification", async () => {
    expect(await transitionCookOccurrence(request("verify"))).toMatchObject({
      status: "error",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("uses the authenticated customer client for occurrence verification", async () => {
    expect(await transitionCustomerOccurrence(request("verify"))).toMatchObject(
      {
        status: "success",
      },
    );
    expect(rpc).toHaveBeenCalledWith("transition_occurrence_visit", {
      p_occurrence_id: "b1000000-0000-4000-8000-000000000008",
      p_action: "verify",
      p_reason: "Needs review",
    });
  });

  it("accepts displayed terms using the authenticated cook client", async () => {
    const form = request("accept");
    form.set("policyVersion", "1.0");
    form.set("cookId", "untrusted");
    expect(await acceptCookOccurrence(form)).toMatchObject({ status: "success" });
    expect(rpc).toHaveBeenCalledWith("accept_occurrence_assignment", {
      p_occurrence_id: "b1000000-0000-4000-8000-000000000008",
      p_policy_version: "1.0",
    });
  });
});
