import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin-session", () => ({
  requireAdminSession: async () => ({ admin: { rpc }, userId: "admin" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { updateMonthlyPackagePricing } from "@/app/actions/admin-monthly-package-pricing";

function form(price: string) {
  const data = new FormData();
  data.set("frequency", "monthly_once");
  data.set("price", price);
  data.set("duration", "30");
  data.set("visits", "26");
  data.set("version", "1");
  data.set("enabled", "on");
  return data;
}

describe("monthly package pricing administration", () => {
  beforeEach(() => rpc.mockReset());
  it("saves exact paise and the expected version", async () => {
    rpc.mockResolvedValue({ data: { version: 2 }, error: null });
    const result = await updateMonthlyPackagePricing({}, form("3499.05"));
    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledWith(
      "update_monthly_package_pricing",
      expect.objectContaining({
        p_price_paise: 349905,
        p_expected_version: 1,
        p_admin_id: "admin",
      }),
    );
  });
  it("rejects prices beyond two decimal places", async () => {
    expect(
      (await updateMonthlyPackagePricing({}, form("3499.001"))).status,
    ).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("explains concurrent changes without overwriting them", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "Package settings changed; refresh and try again" },
    });
    expect(
      (await updateMonthlyPackagePricing({}, form("3499"))).message,
    ).toContain("another session");
  });
});
