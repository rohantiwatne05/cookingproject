import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const requireCookSession = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/cook-session", () => ({ requireCookSession }));
vi.mock("next/cache", () => ({ revalidatePath }));

import { updateCookServiceAreas } from "@/app/actions/cook-portal";

const area = "e3000000-0000-4000-8000-000000000001";

describe("cook locality selection", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    requireCookSession.mockReset().mockResolvedValue({ supabase: { rpc } });
    revalidatePath.mockReset();
  });

  it("saves selected areas through the authenticated cook client", async () => {
    const form = new FormData();
    form.append("serviceAreaIds", area);
    form.set("primaryId", area);
    expect(await updateCookServiceAreas({}, form)).toEqual({
      status: "success",
      message: "Your localities are updated.",
    });
    expect(rpc).toHaveBeenCalledWith("update_cook_localities", {
      p_service_area_ids: [area],
      p_primary_service_area_id: area,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/workforce");
  });

  it("rejects duplicate selections without writing", async () => {
    const form = new FormData();
    form.append("serviceAreaIds", area);
    form.append("serviceAreaIds", area);
    form.set("primaryId", area);
    expect((await updateCookServiceAreas({}, form)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports database failures rather than claiming success", async () => {
    rpc.mockResolvedValue({ error: { message: "failed" } });
    const form = new FormData();
    form.append("serviceAreaIds", area);
    form.set("primaryId", area);
    expect((await updateCookServiceAreas({}, form)).status).toBe("error");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a primary locality outside the selected coverage", async () => {
    const form = new FormData();
    form.append("serviceAreaIds", area);
    form.set("primaryId", "e3000000-0000-4000-8000-000000000002");
    expect((await updateCookServiceAreas({}, form)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
});
