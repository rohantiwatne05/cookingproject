"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";

type TravelTimeState = { status?: "success" | "error"; message?: string };

const travelTimeSchema = z
  .object({
    from: z.uuid(),
    to: z.uuid(),
    action: z.enum(["save", "remove"]),
    minutes: z
      .string()
      .regex(/^[1-9]\d{0,2}$/)
      .transform(Number)
      .pipe(z.number().int().max(480))
      .nullable(),
  })
  .refine((value) => value.action === "remove" || value.minutes !== null);

export async function updateTravelTime(
  _previous: TravelTimeState,
  formData: FormData,
): Promise<TravelTimeState> {
  const { admin, userId } = await requireAdminSession();
  const action = formData.get("operation");
  const parsed = travelTimeSchema.safeParse({
    from: formData.get("from"),
    to: formData.get("to"),
    action,
    minutes: action === "remove" ? null : formData.get("minutes"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Choose two localities and enter 1 to 480 minutes.",
    };
  }
  const { error } = await admin.rpc("update_locality_travel_time", {
    p_from: parsed.data.from,
    p_to: parsed.data.to,
    p_minutes: parsed.data.minutes,
    p_updated_by: userId,
  });
  if (error) {
    return {
      status: "error",
      message:
        "Couldn't save the route. Check that both localities are active and try again.",
    };
  }
  revalidatePath("/admin/service-areas");
  return {
    status: "success",
    message:
      parsed.data.action === "remove"
        ? "Travel time removed."
        : "Travel time saved.",
  };
}
