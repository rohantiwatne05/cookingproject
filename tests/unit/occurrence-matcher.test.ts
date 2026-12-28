import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
import { listAvailableCooksForOccurrence } from "@/lib/database/occurrence-matcher";

describe("occurrence matcher access", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: [], error: null });
    requireAdminSession.mockReset().mockResolvedValue({ admin: { rpc } });
  });

  it("uses the authorized occurrence matcher without booking/date fallback", async () => {
    await listAvailableCooksForOccurrence("booking", "occurrence");
    expect(requireAdminSession).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("find_available_cooks_for_occurrence", {
      p_booking_id: "booking",
      p_occurrence_id: "occurrence",
    });
  });

  it("does not call the matcher for an unauthorized caller", async () => {
    requireAdminSession.mockRejectedValueOnce(new Error("not authorized"));
    await expect(
      listAvailableCooksForOccurrence("booking", "occurrence"),
    ).rejects.toThrow("not authorized");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns matcher errors without falling back to legacy matching", async () => {
    const error = { message: "Occurrence not found or booking unavailable" };
    rpc.mockResolvedValueOnce({ data: null, error });
    expect(await listAvailableCooksForOccurrence("booking", "invalid")).toEqual(
      {
        data: null,
        error,
      },
    );
    expect(rpc).toHaveBeenCalledOnce();
  });
});
