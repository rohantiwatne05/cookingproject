"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import type { Database } from "@/types/database";

export type MonthlyPackageSetting =
  Database["public"]["Functions"]["get_monthly_package_pricing"]["Returns"][number];
export type MonthlyPackagePricingState = {
  status?: "success" | "error";
  message?: string;
  setting?: MonthlyPackageSetting;
};

const settingsSchema = z.object({
  frequency: z.enum(["monthly_once", "monthly_twice"]),
  price: z.string().regex(/^\d{1,7}(\.\d{1,2})?$/),
  duration: z.coerce.number().int().min(1).max(366),
  visits: z.coerce.number().int().min(1).max(732),
  version: z.coerce.number().int().positive(),
  enabled: z.boolean(),
});

export async function updateMonthlyPackagePricing(
  previous: MonthlyPackagePricingState,
  formData: FormData,
): Promise<MonthlyPackagePricingState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = settingsSchema.safeParse({
    frequency: formData.get("frequency"),
    price: formData.get("price"),
    duration: formData.get("duration"),
    visits: formData.get("visits"),
    version: formData.get("version"),
    enabled: formData.get("enabled") === "on",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter valid package settings.",
      setting: previous.setting,
    };
  }
  const [whole, fraction = ""] = parsed.data.price.split(".");
  const pricePaise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (pricePaise < 1 || pricePaise > 100_000_000) {
    return {
      status: "error",
      message: "Enter a price between ₹0.01 and ₹10,00,000.",
      setting: previous.setting,
    };
  }
  const { data, error } = await admin.rpc("update_monthly_package_pricing", {
    p_frequency: parsed.data.frequency,
    p_price_paise: pricePaise,
    p_duration_days: parsed.data.duration,
    p_visit_count: parsed.data.visits,
    p_enabled: parsed.data.enabled,
    p_expected_version: parsed.data.version,
    p_admin_id: userId,
  });
  if (error || !data) {
    return {
      status: "error",
      message: error?.message.includes("Package settings changed")
        ? "Settings changed in another session. Refresh before saving."
        : "Couldn't save the package settings. Please try again.",
      setting: previous.setting,
    };
  }
  revalidatePath("/admin/pricing");
  return {
    status: "success",
    message: "Package settings saved.",
    setting: data,
  };
}
