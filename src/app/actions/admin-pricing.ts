"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import type { ServiceBasePrices } from "@/lib/pricing";
import { servicePriceSettings } from "@/lib/service-pricing-settings";
import { risePlans } from "@/lib/rise-pricing";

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

export type RiseHourlyRateState = {
  status?: "success" | "error";
  message?: string;
  rate?: number;
};

const riseHourlyRateSchema = z.object({
  plan: z.enum(risePlans.map((plan) => plan.id)),
  rate: z.coerce
    .number()
    .int("Use a whole amount in rupees.")
    .min(1, "Enter a rate of at least ₹1.")
    .max(1_000_000, "Rates must be ₹10,00,000 or less."),
});

export async function updateRiseHourlyRate(
  previousState: RiseHourlyRateState,
  formData: FormData,
): Promise<RiseHourlyRateState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = riseHourlyRateSchema.safeParse({
    plan: formData.get("plan"),
    rate: formData.get("rate"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Enter a valid hourly rate.",
      rate: previousState.rate,
    };
  }

  const plan = risePlans.find((item) => item.id === parsed.data.plan);
  if (!plan) {
    return {
      status: "error",
      message: "Choose a valid RISE plan.",
      rate: previousState.rate,
    };
  }

  const { error } = await admin.from("platform_settings").upsert(
    {
      key: plan.key,
      numeric_value: parsed.data.rate,
      description: `RISE hourly cooking rate: ${plan.label}`,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  if (error) {
    return {
      status: "error",
      message: "We couldn't save the hourly rate. Please try again.",
      rate: previousState.rate,
    };
  }

  revalidatePath("/admin/pricing");
  return {
    status: "success",
    message: "Hourly rate saved.",
    rate: parsed.data.rate,
  };
}
