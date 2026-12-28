"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { requireCookSession } from "@/lib/supabase/cook-session";

type State = { status?: "success" | "error"; message?: string };

export async function submitCookLeave(
  _previous: State,
  form: FormData,
): Promise<State> {
  const { supabase } = await requireCookSession();
  const parsed = z
    .object({
      date: z.iso.date(),
      type: z.enum(["full", "partial"]),
      start: z.string(),
      end: z.string(),
      reason: z.string().trim().min(1).max(500),
    })
    .safeParse({
      date: form.get("date"),
      type: form.get("type"),
      start: form.get("start") ?? "",
      end: form.get("end") ?? "",
      reason: form.get("reason"),
    });
  if (
    !parsed.success ||
    (parsed.data.type === "partial" &&
      (!/^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.data.start) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.data.end) ||
        parsed.data.start >= parsed.data.end))
  ) {
    return {
      status: "error",
      message: "Check the date, times and reason, then try again.",
    };
  }
  const { error } = await supabase.rpc("submit_cook_leave", {
    p_date: parsed.data.date,
    p_start: parsed.data.type === "partial" ? parsed.data.start : null,
    p_end: parsed.data.type === "partial" ? parsed.data.end : null,
    p_full_day: parsed.data.type === "full",
    p_reason: parsed.data.reason,
  });
  if (error)
    return {
      status: "error",
      message:
        "Could not submit leave. Check that the date is today or later and try again.",
    };
  revalidatePath("/cook/availability");
  revalidatePath("/admin/leave");
  return { status: "success", message: "Leave request submitted for review." };
}

export async function reviewCookLeave(
  _previous: State,
  form: FormData,
): Promise<State> {
  const { admin, userId } = await requireAdminSession();
  const parsed = z
    .object({
      id: z.uuid(),
      decision: z.enum(["approved", "rejected"]),
      note: z.string().trim().max(500),
    })
    .safeParse({
      id: form.get("id"),
      decision: form.get("decision"),
      note: form.get("note") ?? "",
    });
  if (!parsed.success)
    return {
      status: "error",
      message: "Check the review details and try again.",
    };
  const { error } = await admin.rpc("review_cook_leave", {
    p_leave_id: parsed.data.id,
    p_reviewer_id: userId,
    p_decision: parsed.data.decision,
    p_note: parsed.data.note || null,
  });
  if (error)
    return {
      status: "error",
      message: "Could not save the decision. Refresh and try again.",
    };
  revalidatePath("/cook/availability");
  revalidatePath("/admin/leave");
  return { status: "success", message: "Leave decision saved." };
}
