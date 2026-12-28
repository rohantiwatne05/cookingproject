"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import {
  mealWindows,
  mealWindowMinutes,
  planningSettingsSchema,
} from "@/lib/workforce-planning";

type SettingsState = { status?: "success" | "error"; message?: string };

export async function updateWorkforceSettings(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { admin, userId } = await requireAdminSession();
  const parsed = planningSettingsSchema.safeParse({
    reserve: formData.get("reserve"),
    windows: mealWindows.map(({ id }) => ({
      id,
      start: formData.get(`${id}_start`),
      end: formData.get(`${id}_end`),
    })),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        "Enter valid, non-overlapping meal windows and a reserve from 0 to 99%.",
    };
  }
  const { error } = await admin.rpc("update_workforce_planning_settings", {
    p_windows: parsed.data.windows.map((window) => ({
      id: window.id,
      start_minute: mealWindowMinutes(window.start),
      end_minute: mealWindowMinutes(window.end),
    })),
    p_reserve: parsed.data.reserve,
    p_updated_by: userId,
  });
  if (error) {
    return {
      status: "error",
      message: "Couldn't save the planning settings. Refresh and try again.",
    };
  }
  revalidatePath("/admin/workforce");
  return { status: "success", message: "Planning settings saved." };
}
