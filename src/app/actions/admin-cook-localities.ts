"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { cookLocalitiesSchema } from "@/lib/validation/cook-portal";

export async function updateAdminCookLocalities(
  _previousState: { status?: "success" | "error"; message?: string },
  formData: FormData,
): Promise<{ status?: "success" | "error"; message?: string }> {
  const cookId = z.uuid().safeParse(formData.get("cookId"));
  const localities = cookLocalitiesSchema.safeParse({
    serviceAreaIds: formData.getAll("serviceAreaIds"),
    primaryId: formData.get("primaryId"),
  });
  if (!cookId.success || !localities.success) {
    return {
      status: "error",
      message: "Choose valid localities and a primary locality.",
    };
  }
  const { admin } = await requireAdminSession();
  const { error } = await admin.rpc("admin_set_cook_localities", {
    p_cook_id: cookId.data,
    p_service_area_ids: localities.data.serviceAreaIds,
    p_primary_service_area_id: localities.data.primaryId,
  });
  if (error) {
    return {
      status: "error",
      message: "Couldn't save the localities. Refresh and try again.",
    };
  }
  revalidatePath("/admin/workforce");
  revalidatePath("/cook/availability");
  return { status: "success", message: "Localities updated." };
}
