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
  referenceNote: z.string().trim().min(1, "Enter transfer evidence.").max(500),
  transferConfirmed: z.literal("on", "Confirm the transfer was completed."),
  visitIds: z
    .array(z.uuid())
    .min(1, "Choose at least one completed visit.")
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Choose each visit only once.",
    ),
});

const reconciliationSchema = z.object({
  visitId: z.uuid(),
  decision: z.enum(["verified_unpaid", "verified_paid"]),
  evidence: z.string().trim().min(10).max(500),
  attested: z.literal("on"),
});

export async function reconcileHistoricalVisit(
  _previousState: PayoutSettingsState,
  formData: FormData,
): Promise<PayoutSettingsState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = reconciliationSchema.safeParse({
    visitId: formData.get("visitId"),
    decision: formData.get("decision"),
    evidence: formData.get("evidence"),
    attested: formData.get("attested"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Choose a decision, provide evidence and confirm your review.",
    };
  }
  const { error } = await admin.rpc("reconcile_historical_visit", {
    p_visit_id: parsed.data.visitId,
    p_decision: parsed.data.decision,
    p_evidence: parsed.data.evidence,
    p_attested: true,
    p_admin_id: userId,
  });
  if (error) {
    console.error("Unable to reconcile historical visit:", error);
    return {
      status: "error",
      message: "Could not reconcile this visit. Refresh and review it again.",
    };
  }
  revalidatePath("/admin/payments");
  return { status: "success", message: "Reconciliation decision recorded." };
}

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
    referenceNote: formData.get("referenceNote"),
    transferConfirmed: formData.get("transferConfirmed"),
    visitIds: formData.getAll("visitIds"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the payout details.",
    };
  }

  const { admin, userId } = await requireAdminSession();
  const { error } = await admin.rpc("record_confirmed_cook_payout_for_visits", {
    p_cook_id: parsed.data.cookId,
    p_amount: parsed.data.amount,
    p_period_label: parsed.data.periodLabel,
    p_reference_note: parsed.data.referenceNote,
    p_recorded_by: userId,
    p_visit_ids: parsed.data.visitIds,
    p_transfer_confirmed: true,
  });
  if (error) {
    return {
      status: "error",
      message:
        "The payout could not be recorded. Refresh and check that all selected visits are still unpaid.",
    };
  }

  revalidatePath("/admin/payments");
  revalidatePath("/cook/earnings");
  return {
    status: "success",
    message: "Payout recorded and added to the cook's earnings history.",
  };
}
