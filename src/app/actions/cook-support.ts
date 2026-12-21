"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCookSession } from "@/lib/supabase/cook-session";

const requestSchema = z.object({
  bookingId: z.uuid().nullable(),
  category: z.enum([
    "schedule",
    "address",
    "payment",
    "replacement",
    "safety",
    "other",
  ]),
  message: z
    .string()
    .trim()
    .min(10, "Add at least 10 characters so support can understand the issue.")
    .max(1000),
});

export type CookSupportState = {
  status?: "success" | "error";
  message?: string;
};

export async function createCookSupportRequest(
  _previousState: CookSupportState,
  formData: FormData,
): Promise<CookSupportState> {
  const bookingId = formData.get("bookingId");
  const parsed = requestSchema.safeParse({
    bookingId: bookingId ? bookingId : null,
    category: formData.get("category"),
    message: formData.get("message"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Check the support request details.",
    };
  }

  const { supabase, userId } = await requireCookSession();
  const { error } = await supabase.from("cook_support_requests").insert({
    cook_id: userId,
    booking_id: parsed.data.bookingId,
    category: parsed.data.category,
    message: parsed.data.message,
  });
  if (error) {
    return {
      status: "error",
      message: "We couldn't send this request. Please try again.",
    };
  }

  revalidatePath("/cook/booking-requests");
  return {
    status: "success",
    message: "Your request was sent to the RasoiGo team.",
  };
}
