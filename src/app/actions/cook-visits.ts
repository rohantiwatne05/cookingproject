"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCookSession } from "@/lib/supabase/cook-session";

const verificationSchema = z.object({
  bookingId: z.uuid(),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  phase: z.enum(["start", "end"]),
  otp: z
    .string()
    .regex(/^\d{6}$/, "Enter the six-digit code from the customer."),
});

const arrivalSchema = z.object({
  bookingId: z.uuid(),
  serviceDate: z.iso.date(),
});

export type CookVisitOtpState = {
  status?: "success" | "error";
  message?: string;
};

const errorMessages: Record<string, string> = {
  incorrect_code:
    "That code doesn't match. Check with the customer and try again.",
  too_many_attempts:
    "Too many attempts. Ask the customer to refresh their booking details for new codes.",
  already_started: "This visit has already been started.",
  already_completed: "This visit is already marked complete.",
  start_required: "Verify the start code before entering the finish code.",
  visit_not_started: "Start code entry opens at the scheduled visit time.",
  visit_window_passed:
    "The scheduled visit has ended. Contact support if service was completed.",
  visit_not_prepared:
    "The customer needs to open their booking details before you can verify this visit.",
  visit_not_scheduled: "This date is no longer part of the confirmed booking.",
};

export async function markCookVisitArrived(
  _previousState: CookVisitOtpState,
  formData: FormData,
): Promise<CookVisitOtpState> {
  const { supabase } = await requireCookSession();
  if (formData.has("occurrenceId")) {
    return {
      status: "error",
      message: "This visit is not available yet. Contact RasoiGo support.",
    };
  }
  const parsed = arrivalSchema.safeParse({
    bookingId: formData.get("bookingId"),
    serviceDate: formData.get("serviceDate"),
  });
  if (!parsed.success) {
    return { status: "error", message: "This visit could not be found." };
  }

  const { data, error } = await supabase.rpc(
    "mark_cook_booking_visit_arrived",
    {
      p_booking_id: parsed.data.bookingId,
      p_service_date: parsed.data.serviceDate,
    },
  );
  if (error) {
    throw new Error("Unable to record arrival for this visit.", {
      cause: error,
    });
  }
  if (data !== "arrived") {
    const messages: Record<string, string> = {
      visit_not_today: "Arrival can be marked on the day of the visit.",
      visit_not_scheduled: "This visit is no longer scheduled.",
      visit_completed: "This visit is already complete.",
      visit_window_passed:
        "The scheduled visit has ended. Contact support if service was completed.",
    };
    return {
      status: "error",
      message:
        messages[data] ??
        "Arrival could not be recorded. Refresh and try again.",
    };
  }

  revalidatePath("/cook/schedule");
  revalidatePath("/cook/dashboard");
  revalidatePath("/customer/bookings");
  return { status: "success", message: "Arrival recorded." };
}

export async function verifyCookBookingVisitOtp(
  _previousState: CookVisitOtpState,
  formData: FormData,
): Promise<CookVisitOtpState> {
  if (formData.has("occurrenceId")) {
    return {
      status: "error",
      message: "This visit is not available yet. Contact RasoiGo support.",
    };
  }
  const parsed = verificationSchema.safeParse({
    bookingId: formData.get("bookingId"),
    serviceDate: formData.get("serviceDate"),
    phase: formData.get("phase"),
    otp: formData.get("otp"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ??
        "Enter the six-digit code from the customer.",
    };
  }

  const { supabase } = await requireCookSession();
  const { data, error } = await supabase.rpc("verify_cook_booking_visit_otp", {
    p_booking_id: parsed.data.bookingId,
    p_service_date: parsed.data.serviceDate,
    p_phase: parsed.data.phase,
    p_otp: parsed.data.otp,
  });

  if (error) {
    return {
      status: "error",
      message:
        "We couldn't verify this visit. Refresh the schedule and try again.",
    };
  }

  if (data === "start_verified" || data === "visit_completed") {
    revalidatePath("/cook/schedule");
    revalidatePath("/cook/dashboard");
    revalidatePath("/cook/completed-visits");
    revalidatePath("/admin/completed-visits");
    revalidatePath("/customer/bookings");
    return {
      status: "success",
      message:
        data === "start_verified"
          ? "Start code accepted. Enter the finish code after cooking is done."
          : "Visit completed and saved to booking history.",
    };
  }

  return {
    status: "error",
    message:
      errorMessages[data] ??
      "We couldn't verify this visit. Refresh the schedule and try again.",
  };
}
