"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import type { ServiceBasePrices } from "@/lib/pricing";
import { servicePriceSettings } from "@/lib/service-pricing-settings";

export type ServicePricingSettingsState = {
  status?: "success" | "error";
  message?: string;
  prices?: ServiceBasePrices;
};

const serviceBasePricesSchema = z.object({
  oneTime: z.coerce
    .number()
    .int("Use a whole amount in rupees.")
    .min(1, "Enter a price of at least ₹1.")
    .max(1_000_000, "Prices must be ₹10,00,000 or less."),
  weekly: z.coerce
    .number()
    .int("Use a whole amount in rupees.")
    .min(1, "Enter a price of at least ₹1.")
    .max(1_000_000, "Prices must be ₹10,00,000 or less."),
  monthly: z.coerce
    .number()
    .int("Use a whole amount in rupees.")
    .min(1, "Enter a price of at least ₹1.")
    .max(1_000_000, "Prices must be ₹10,00,000 or less."),
});

export async function updateServiceBasePrices(
  previousState: ServicePricingSettingsState,
  formData: FormData,
): Promise<ServicePricingSettingsState> {
  const parsed = serviceBasePricesSchema.safeParse({
    oneTime: formData.get("oneTime"),
    weekly: formData.get("weekly"),
    monthly: formData.get("monthly"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Enter valid service base prices.",
      prices: previousState.prices,
    };
  }

  const { admin, userId } = await requireAdminSession();
  const updatedAt = new Date().toISOString();
  const { error } = await admin.from("platform_settings").upsert(
    [
      {
        key: servicePriceSettings.oneTime.key,
        numeric_value: parsed.data.oneTime,
        description: servicePriceSettings.oneTime.description,
        updated_at: updatedAt,
        updated_by: userId,
      },
      {
        key: servicePriceSettings.weekly.key,
        numeric_value: parsed.data.weekly,
        description: servicePriceSettings.weekly.description,
        updated_at: updatedAt,
        updated_by: userId,
      },
      {
        key: servicePriceSettings.monthly.key,
        numeric_value: parsed.data.monthly,
        description: servicePriceSettings.monthly.description,
        updated_at: updatedAt,
        updated_by: userId,
      },
    ],
    { onConflict: "key" },
  );

  if (error) {
    return {
      status: "error",
      message: "We couldn't save the service base prices. Please try again.",
      prices: previousState.prices,
    };
  }

  revalidatePath("/admin/pricing");
  revalidatePath("/pricing");
  revalidatePath("/customer/bookings/new");
  revalidatePath("/cook/earnings");

  return {
    status: "success",
    message:
      "Service base prices saved. Longer cooking sessions will scale proportionally.",
    prices: parsed.data,
  };
}
