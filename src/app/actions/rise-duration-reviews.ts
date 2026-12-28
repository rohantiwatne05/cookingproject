"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

const requestSchema = z.object({
  idempotencyKey: z.uuid(),
  serviceDate: z.iso.date(),
  mealType: z.enum(["breakfast", "lunch", "dinner", "high_tea"]),
  householdSize: z.number().int().min(1).max(8),
  dishIds: z
    .array(z.uuid())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length),
});

export async function requestRiseDurationReview(
  input: unknown,
): Promise<{ requestId: string } | { error: string }> {
  const { supabase } = await requireCustomerSession();
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Check the visit and selected dishes, then try again." };
  }

  const { data, error } = await supabase.rpc("request_rise_duration_review", {
    p_idempotency_key: parsed.data.idempotencyKey,
    p_service_date: parsed.data.serviceDate,
    p_meal_type: parsed.data.mealType,
    p_household_size: parsed.data.householdSize,
    p_dish_ids: parsed.data.dishIds,
  });
  if (error) {
    if (error.message.includes("already used for different visit details")) {
      return {
        error: "The visit details changed. Start a new review request.",
      };
    }
    if (error.message.includes("unavailable for this meal")) {
      return {
        error:
          "Some dishes are no longer available for this meal. Choose again.",
      };
    }
    if (error.message.includes("does not require review")) {
      return {
        error: "This visit now has a standard duration. Refresh and try again.",
      };
    }
    throw new Error("Unable to request a RISE duration review.", {
      cause: error,
    });
  }
  if (!data) {
    throw new Error("The duration review response is missing its identifier.");
  }

  return { requestId: data };
}

export type RiseDurationDecisionState = {
  status?: "success" | "error";
  message?: string;
};

const decisionSchema = z.discriminatedUnion("decision", [
  z.object({
    requestId: z.uuid(),
    decision: z.literal("approved"),
    minutes: z.coerce.number().int().min(1).max(1440),
    note: z.string().trim().max(1000),
  }),
  z.object({
    requestId: z.uuid(),
    decision: z.literal("rejected"),
    note: z.string().trim().max(1000),
  }),
]);

export async function decideRiseDurationReview(
  _previousState: RiseDurationDecisionState,
  formData: FormData,
): Promise<RiseDurationDecisionState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = decisionSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
    minutes: formData.get("minutes"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the decision and duration, then try again.",
    };
  }

  const { data, error } = await admin.rpc("decide_rise_duration_review", {
    p_request_id: parsed.data.requestId,
    p_reviewer_id: userId,
    p_decision: parsed.data.decision,
    p_duration_minutes:
      parsed.data.decision === "approved" ? parsed.data.minutes : null,
    p_note: parsed.data.note || null,
  });
  if (error) {
    if (error.message.includes("missing or already decided")) {
      return {
        status: "error",
        message: "This request was already reviewed or is no longer available.",
      };
    }
    throw new Error("Unable to save the RISE duration review.", {
      cause: error,
    });
  }
  if (!data) {
    throw new Error("The duration review decision response is missing its ID.");
  }

  revalidatePath("/admin/duration-reviews");
  return {
    status: "success",
    message:
      parsed.data.decision === "approved"
        ? "Duration approved. This does not confirm a booking."
        : "Duration request declined.",
  };
}
