import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireAdminSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin-session", () => ({ requireAdminSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateWorkforceSettings } from "@/app/actions/admin-workforce-settings";

function validForm() {
  const form = new FormData();
  form.set("reserve", "20");
  form.set("breakfast_lunch_start", "06:00");
  form.set("breakfast_lunch_end", "15:00");
  form.set("evening_snacks_start", "15:00");
  form.set("evening_snacks_end", "18:00");
  form.set("dinner_start", "18:00");
  form.set("dinner_end", "22:00");
  return form;
}

describe("workforce settings action", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    requireAdminSession.mockReset().mockResolvedValue({
      admin: { rpc },
      userId: "reviewer",
    });
  });

  it("saves the validated settings through the admin-only RPC", async () => {
    expect((await updateWorkforceSettings({}, validForm())).status).toBe(
      "success",
    );
    expect(rpc).toHaveBeenCalledWith("update_workforce_planning_settings", {
      p_reserve: 20,
      p_updated_by: "reviewer",
      p_windows: [
        { id: "breakfast_lunch", start_minute: 360, end_minute: 900 },
        { id: "evening_snacks", start_minute: 900, end_minute: 1080 },
        { id: "dinner", start_minute: 1080, end_minute: 1320 },
      ],
    });
  });

  it("rejects overlapping windows before the database call", async () => {
    const form = validForm();
    form.set("dinner_start", "17:59");
    expect((await updateWorkforceSettings({}, form)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not save when the admin session is rejected", async () => {
    requireAdminSession.mockRejectedValue(new Error("not authorized"));
    await expect(updateWorkforceSettings({}, validForm())).rejects.toThrow(
      "not authorized",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
