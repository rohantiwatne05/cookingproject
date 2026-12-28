"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { requireCookSession } from "@/lib/supabase/cook-session";
import { requireCustomerSession } from "@/lib/supabase/customer-session";

const requestSchema = z.object({
  occurrenceId: z.uuid(),
  action: z.string(),
  reason: z.string().trim().max(500).optional(),
});

type Result = { status: "success" | "error"; message: string };

function refreshVisits() {
  for (const path of [
    "/admin/bookings",
    "/admin/workforce",
    "/cook/schedule",
    "/customer/bookings",
  ]) {
    revalidatePath(path);
  }
}

export async function transitionCookOccurrence(
  formData: FormData,
): Promise<Result> {
  const { supabase } = await requireCookSession();
  const parsed = requestSchema
    .extend({
      action: z.enum([
        "arrive",
        "start",
        "complete",
        "cancel",
        "raise_exception",
      ]),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", message: "Invalid visit request." };
  const { data, error } = await supabase.rpc("transition_occurrence_visit", {
    p_occurrence_id: parsed.data.occurrenceId,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason || null,
  });
  if (error) {
    console.error("Occurrence execution failed:", error);
    return {
      status: "error",
      message: "The visit could not be updated. Contact support.",
    };
  }
  refreshVisits();
  return { status: "success", message: `Visit status: ${data}.` };
}

export async function acceptCookOccurrence(formData: FormData): Promise<Result> {
  const { supabase } = await requireCookSession();
  const parsed = z.object({
    occurrenceId: z.uuid(),
    policyVersion: z.string().trim().min(1).max(100),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "Invalid assignment request." };
  const { error } = await supabase.rpc("accept_occurrence_assignment", {
    p_occurrence_id: parsed.data.occurrenceId,
    p_policy_version: parsed.data.policyVersion,
  });
  if (error) {
    console.error("Occurrence acceptance failed:", error);
    return {
      status: "error",
      message: "The assignment could not be accepted. Refresh and review the terms again.",
    };
  }
  refreshVisits();
  return { status: "success", message: "Assignment accepted." };
}

export async function transitionCustomerOccurrence(
  formData: FormData,
): Promise<Result> {
  const { supabase } = await requireCustomerSession();
  const parsed = requestSchema
    .extend({
      action: z.enum(["verify", "cancel", "raise_exception"]),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", message: "Invalid visit request." };
  const { data, error } = await supabase.rpc("transition_occurrence_visit", {
    p_occurrence_id: parsed.data.occurrenceId,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason || null,
  });
  if (error) {
    console.error("Occurrence execution failed:", error);
    return {
      status: "error",
      message: "The visit could not be updated. Contact support.",
    };
  }
  refreshVisits();
  return { status: "success", message: `Visit status: ${data}.` };
}

export async function transitionAdminOccurrence(
  formData: FormData,
): Promise<Result> {
  const { admin, userId } = await requireAdminSession();
  const parsed = requestSchema
    .extend({
      action: z.enum(["raise_exception", "resolve", "resolve_cancel"]),
      reason: z.string().trim().min(1).max(500),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { status: "error", message: "Invalid visit request." };
  const { data, error } = await admin.rpc("admin_transition_occurrence_visit", {
    p_occurrence_id: parsed.data.occurrenceId,
    p_action: parsed.data.action,
    p_actor: userId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    console.error("Admin occurrence execution failed:", error);
    return {
      status: "error",
      message:
        "The visit could not be updated. Review its details and try again.",
    };
  }
  refreshVisits();
  return { status: "success", message: `Visit status: ${data}.` };
}
