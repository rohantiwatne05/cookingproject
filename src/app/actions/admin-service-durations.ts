"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";

type DurationSettingsState = { status?: "success" | "error"; message?: string };

const enabledDurationsSchema = z
  .array(z.enum(["90", "105", "120"]))
  .refine((values) => new Set(values).size === values.length);

export async function updateServiceDurations(
  _previous: DurationSettingsState,
  formData: FormData,
): Promise<DurationSettingsState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = enabledDurationsSchema.safeParse(formData.getAll("duration"));
  if (!parsed.success) {
    return {
      status: "error" as const,
      message: "Choose valid duration options.",
    };
  }
  const { error } = await admin.rpc("update_service_duration_options", {
    p_enabled_minutes: parsed.data.map(Number),
    p_updated_by: userId,
  });
  if (error) {
    return {
      status: "error" as const,
      message: "Couldn't save the duration options. Try again.",
    };
  }
  revalidatePath("/admin/pricing");
  revalidatePath("/customer/bookings/new");
  return { status: "success" as const, message: "Duration options saved." };
}
