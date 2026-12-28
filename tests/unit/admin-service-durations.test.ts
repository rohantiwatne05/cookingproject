import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { updateServiceDurations } from "@/app/actions/admin-service-durations";

describe("service duration settings", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    requireAdminSession
      .mockReset()
      .mockResolvedValue({ admin: { rpc }, userId: "admin" });
  });

  it("saves only the checked supported options", async () => {
    const form = new FormData();
    form.append("duration", "90");
    form.append("duration", "105");
    expect((await updateServiceDurations({}, form)).status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("update_service_duration_options", {
      p_enabled_minutes: [90, 105],
      p_updated_by: "admin",
    });
    expect((await updateServiceDurations({}, new FormData())).status).toBe(
      "success",
    );
    expect(rpc).toHaveBeenLastCalledWith("update_service_duration_options", {
      p_enabled_minutes: [],
      p_updated_by: "admin",
    });
  });

  it("rejects invalid options and unauthorised users", async () => {
    const form = new FormData();
    form.append("duration", "100");
    expect((await updateServiceDurations({}, form)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
    requireAdminSession.mockRejectedValue(new Error("not authorized"));
    await expect(updateServiceDurations({}, new FormData())).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
