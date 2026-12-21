"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";

const requestSchema = z.object({
  requestId: z.uuid(),
  status: z.enum(["open", "in_review", "resolved"]),
  adminNote: z.string().trim().max(1000).nullable(),
});

export type AdminSupportState = {
  status?: "error" | "success";
  message?: string;
};

export async function updateCookSupportRequest(
  _previousState: AdminSupportState,
  formData: FormData,
): Promise<AdminSupportState> {
  const parsed = requestSchema.safeParse({
    requestId: formData.get("requestId"),
    status: formData.get("status"),
    adminNote: formData.get("adminNote") || null,
  });
  if (!parsed.success) {
    return { status: "error", message: "Check the support update." };
  }

  const { admin } = await requireAdminSession();
  const { error } = await admin
    .from("cook_support_requests")
    .update({
      status: parsed.data.status,
      admin_note: parsed.data.adminNote,
    })
    .eq("id", parsed.data.requestId);
  if (error) {
    return {
      status: "error",
      message: "We couldn't update this request. Please retry.",
    };
  }

  revalidatePath("/admin/support-requests");
  revalidatePath("/cook/booking-requests");
  return { status: "success", message: "Support request updated." };
}
