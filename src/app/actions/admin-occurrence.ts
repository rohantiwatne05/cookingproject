"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/lib/supabase/admin-session";
import { listAvailableCooksForOccurrence } from "@/lib/database/occurrence-matcher";

const reassignmentSchema = z.object({
  bookingId: z.uuid(),
  serviceDate: z.iso.date(),
  cookId: z.uuid(),
  reason: z.string().trim().min(1).max(500),
});

const assignmentSchema = reassignmentSchema.extend({
  occurrenceId: z.uuid(),
});

export type OccurrenceReassignmentState = {
  status?: "success" | "error";
  message?: string;
};

export type OccurrenceCookMatches = {
  status?: "success" | "error";
  message?: string;
  cooks?: { id: string; displayName: string }[];
};

export async function findOccurrenceCooks(
  _previous: OccurrenceCookMatches,
  formData: FormData,
): Promise<OccurrenceCookMatches> {
  const parsed = z
    .object({ bookingId: z.uuid(), occurrenceId: z.uuid() })
    .safeParse({
      bookingId: formData.get("bookingId"),
      occurrenceId: formData.get("occurrenceId"),
    });
  if (!parsed.success) {
    await requireAdminSession();
    return { status: "error", message: "This visit could not be found." };
  }
  const { data, error } = await listAvailableCooksForOccurrence(
    parsed.data.bookingId,
    parsed.data.occurrenceId,
  );
  if (error || !data) {
    console.error("Unable to find occurrence cooks:", error);
    return {
      status: "error",
      message: "Unable to check availability. Refresh and try again.",
    };
  }
  return {
    status: "success",
    cooks: data.map(({ id, display_name }) => ({
      id,
      displayName: display_name,
    })),
    message:
      data.length === 0
        ? "No eligible cooks are available. Check coverage, documents, leave and travel, then try again."
        : undefined,
  };
}

export async function reassignOccurrence(
  _previous: OccurrenceReassignmentState,
  formData: FormData,
): Promise<OccurrenceReassignmentState> {
  const { admin, userId } = await requireAdminSession();
  if (formData.has("occurrenceId")) {
    const parsed = assignmentSchema.safeParse({
      bookingId: formData.get("bookingId"),
      occurrenceId: formData.get("occurrenceId"),
      serviceDate: formData.get("serviceDate"),
      cookId: formData.get("cookId"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Choose a visit and cook, and provide a reason.",
      };
    }
    const expectedCook = formData.has("expectedCookId")
      ? z.uuid().safeParse(formData.get("expectedCookId"))
      : null;
    if (expectedCook && !expectedCook.success) {
      return {
        status: "error",
        message: "Refresh this visit before reassigning.",
      };
    }
    const args = {
      p_booking_id: parsed.data.bookingId,
      p_occurrence_id: parsed.data.occurrenceId,
      p_service_date: parsed.data.serviceDate,
      p_cook_id: parsed.data.cookId,
      p_admin_id: userId,
      p_reason: parsed.data.reason,
    };
    const { error } = expectedCook?.success
      ? await admin.rpc("reassign_assigned_booking_occurrence", {
          ...args,
          p_expected_cook_id: expectedCook.data,
        })
      : await admin.rpc("assign_booking_occurrence", args);
    if (error) {
      const messages = new Set([
        "Occurrence not found or booking unavailable",
        "The occurrence is already assigned or unavailable",
        "Choose a future occurrence",
        "The selected cook is not eligible or available",
        "The occurrence assignment changed; refresh and try again",
        "Cook is already assigned",
        "Visit execution requires admin review before reassignment",
        "An active visit requires admin review before changing its assignment",
      ]);
      if (!messages.has(error.message))
        console.error("Unable to assign occurrence:", error);
      return {
        status: "error",
        message: messages.has(error.message)
          ? error.message
          : "Unable to assign this visit. Refresh and try again.",
      };
    }
    revalidatePath("/admin/bookings");
    revalidatePath("/admin/subscriptions");
    revalidatePath("/cook/schedule");
    revalidatePath("/cook/dashboard");
    return {
      status: "success",
      message: expectedCook ? "Visit reassigned." : "Visit assigned.",
    };
  }
  const parsed = reassignmentSchema.safeParse({
    bookingId: formData.get("bookingId"),
    serviceDate: formData.get("serviceDate"),
    cookId: formData.get("cookId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return {
      status: "error" as const,
      message: "Choose a visit date and cook, and provide a reason.",
    };
  }
  const { error } = await admin.rpc("reassign_booking_occurrence", {
    p_booking_id: parsed.data.bookingId,
    p_service_date: parsed.data.serviceDate,
    p_cook_id: parsed.data.cookId,
    p_admin_id: userId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    const messages = new Set([
      "Choose a future scheduled recurring visit",
      "Cook is already assigned",
      "The visit has already started",
      "The replacement cook is not eligible or available",
      "The replacement cook cannot prepare non-vegetarian dishes",
      "Individual visits exist for this booking; use occurrence assignment",
    ]);
    if (!messages.has(error.message)) {
      console.error("Unable to reassign occurrence:", error);
    }
    return {
      status: "error" as const,
      message: messages.has(error.message)
        ? error.message
        : "Unable to reassign this visit. Refresh and try again.",
    };
  }
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/subscriptions");
  revalidatePath("/cook/schedule");
  revalidatePath("/cook/dashboard");
  return { status: "success" as const, message: "Visit reassigned." };
}
