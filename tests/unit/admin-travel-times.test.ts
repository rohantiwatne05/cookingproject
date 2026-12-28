import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { updateTravelTime } from "@/app/actions/admin-travel-times";

const from = "f1000000-0000-4000-8000-000000000003";
const to = "f1000000-0000-4000-8000-000000000004";

function form(operation: string, minutes: string) {
  const data = new FormData();
  data.set("from", from);
  data.set("to", to);
  data.set("operation", operation);
  data.set("minutes", minutes);
  return data;
}

describe("admin travel times", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    requireAdminSession
      .mockReset()
      .mockResolvedValue({ admin: { rpc }, userId: "admin" });
  });

  it("saves directional times and can remove a route", async () => {
    expect((await updateTravelTime({}, form("save", "24"))).status).toBe(
      "success",
    );
    expect(rpc).toHaveBeenCalledWith("update_locality_travel_time", {
      p_from: from,
      p_to: to,
      p_minutes: 24,
      p_updated_by: "admin",
    });
    expect((await updateTravelTime({}, form("remove", ""))).status).toBe(
      "success",
    );
    expect(rpc).toHaveBeenLastCalledWith("update_locality_travel_time", {
      p_from: from,
      p_to: to,
      p_minutes: null,
      p_updated_by: "admin",
    });
  });

  it("rejects invalid minutes and unauthorized users", async () => {
    expect((await updateTravelTime({}, form("save", "0"))).status).toBe(
      "error",
    );
    expect((await updateTravelTime({}, form("save", "481"))).status).toBe(
      "error",
    );
    expect(rpc).not.toHaveBeenCalled();
    requireAdminSession.mockRejectedValue(new Error("not authorized"));
    await expect(updateTravelTime({}, form("save", "24"))).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
