"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";

export type PayoutSettingsState = {
  status?: "success" | "error";
  message?: string;
  percentage?: number;
};

const payoutSchema = z.coerce
  .number()
  .min(0, "Use 0% or higher.")
  .max(100, "Use 100% or lower.");

const payoutRecordSchema = z.object({
  cookId: z.uuid(),
  amount: z.coerce.number().min(0),
  periodLabel: z.string().trim().min(1).max(100),
  referenceNote: z.string().trim().max(500).nullable(),
});

export async function updateCookPayoutPercentage(
  _previousState: PayoutSettingsState,
  formData: FormData,
): Promise<PayoutSettingsState> {
  const parsed = payoutSchema.safeParse(formData.get("percentage"));
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Enter a valid percentage.",
    };
  }

  const { admin, userId } = await requireAdminSession();
  const { data, error } = await admin.rpc("update_cook_payout_percentage", {
    p_percentage: parsed.data,
    p_updated_by: userId,
  });

  if (error) {
    return {
      status: "error",
      message: "We couldn't update the cook payout percentage. Please retry.",
    };
  }

  revalidatePath("/admin/payments");
  revalidatePath("/cook/earnings");
  return {
    status: "success",
    message: `Cook payout updated to ${data}% for completed visits.`,
    percentage: data,
  };
}

export async function recordCookPayout(
  _previousState: PayoutSettingsState,
  formData: FormData,
): Promise<PayoutSettingsState> {
  const parsed = payoutRecordSchema.safeParse({
    cookId: formData.get("cookId"),
    amount: formData.get("amount"),
    periodLabel: formData.get("periodLabel"),
    referenceNote: formData.get("referenceNote") || null,
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the payout details.",
    };
  }

  const { admin, userId } = await requireAdminSession();
  const { error } = await admin.from("cook_payouts").insert({
    cook_id: parsed.data.cookId,
    amount: parsed.data.amount,
    period_label: parsed.data.periodLabel,
    reference_note: parsed.data.referenceNote,
    recorded_by: userId,
  });
  if (error) {
    return {
      status: "error",
      message: "We couldn't record this payout. Please retry.",
    };
  }

  revalidatePath("/admin/payments");
  revalidatePath("/cook/earnings");
  return {
    status: "success",
    message: "Payout recorded and added to the cook's earnings history.",
  };
}
