"use server";

import { revalidatePath } from "next/cache";
import {
  cancelCustomerBooking as cancelCustomerBookingRecord,
  createCustomerBooking as createCustomerBookingRecord,
  getCustomerBookingForManagement,
  listAvailableCooks,
  listAvailableCooksForReschedule,
  listApprovedCooksForPostalCode,
  rescheduleCustomerBooking as rescheduleCustomerBookingRecord,
  type AvailableCook,
  type CustomerBookingForManagement,
} from "@/lib/database/customer-bookings";
import { getCustomerAddressPostalCode } from "@/lib/database/customer-addresses";
import { getServiceAreaReadiness } from "@/lib/service-area-readiness";
import {
  getCustomerBookingPartySizeForAvailability,
  isCustomerBookingChangeAllowed,
} from "@/lib/customer-booking-management";
import { getBookingEndTime } from "@/lib/validation/customer-booking";
import { requireCustomerSession } from "@/lib/supabase/customer-session";
import type { Database } from "@/types/database";
import {
  type BookingScheduleRequest,
  customerBookingMenuSelectionSchema,
  customerBookingRequestSchema,
  customerBookingScheduleChangeSchema,
} from "@/lib/validation/customer-booking";
import { z } from "zod";

const assignmentSchema = z.object({
  mode: z.enum(["choose", "auto"]),
  cookId: z.uuid().nullable(),
});

const rescheduleAssignmentSchema = z.object({
  mode: z.enum(["keep", "choose", "auto"]),
  cookId: z.uuid().nullable(),
});

export type AvailableCookOption =
  Database["public"]["Functions"]["get_customer_cook_profiles"]["Returns"][number];

async function getAvailableCookOptions(
  supabase: Awaited<ReturnType<typeof requireCustomerSession>>["supabase"],
  cooks: Pick<AvailableCook, "id">[],
  requiresNonVeg: boolean,
) {
  if (cooks.length === 0) return { cooks: [] as AvailableCookOption[] };

  const profileResult = await supabase.rpc("get_customer_cook_profiles", {
    p_cook_ids: cooks.map((cook) => cook.id),
  });
  if (profileResult.error) {
    return {
      error: "We couldn't load available cook profiles. Please try again.",
    };
  }

  return {
    cooks: profileResult.data.filter(
      (cook) => !requiresNonVeg || cook.can_cook_non_veg,
    ),
  };
}

export async function searchAvailableCooks(
  input: unknown,
  requiresNonVeg = false,
): Promise<{
  cooks?: AvailableCookOption[];
  error?: string;
}> {
  const { supabase } = await requireCustomerSession();
  const parsed = customerBookingRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Check your address and timing details." };
  }

  const { data, error } = await listAvailableCooks(supabase, parsed.data);
  if (error) {
    if (error.message.includes("not enabled for bookings")) {
      return {
        error:
          "Bookings are not open in this PIN code yet. The area needs at least 11 active cooks, including 3 non-veg cooks.",
      };
    }
    return { error: "We couldn't check cook availability. Please try again." };
  }

  return getAvailableCookOptions(supabase, data, requiresNonVeg);
}

export async function searchApprovedCooksForAddress(
  addressId: unknown,
): Promise<{ cooks?: AvailableCookOption[]; error?: string }> {
  const { supabase, userId } = await requireCustomerSession();
  const parsedAddressId = z.uuid().safeParse(addressId);

  if (!parsedAddressId.success) {
    return { error: "Choose one of your saved addresses to see cooks." };
  }

  const { data: address, error: addressError } =
    await getCustomerAddressPostalCode(supabase, userId, parsedAddressId.data);

  if (addressError) {
    return { error: "We couldn't load this address. Please try again." };
  }

  if (!address) {
    return { error: "Choose one of your saved addresses to see cooks." };
  }

  const readinessResult = await getServiceAreaReadiness(
    supabase,
    address.postal_code,
  );
  if (readinessResult.error) {
    return {
      error: "We couldn't check service availability. Please try again.",
    };
  }
  if (!readinessResult.data?.isReady) {
    const readiness = readinessResult.data;
    return {
      error: `Bookings are not open in PIN ${address.postal_code} yet. It needs ${readiness?.cooksNeeded ?? 11} more approved cooks and ${readiness?.nonVegCooksNeeded ?? 3} more non-veg cooks.`,
    };
  }

  const { data, error } = await listApprovedCooksForPostalCode(
    supabase,
    address.postal_code,
  );

  if (error) {
    return {
      error:
        "We couldn't load approved cooks for this location. Please try again.",
    };
  }

  return getAvailableCookOptions(supabase, data, false);
}

async function loadEditableBooking(
  supabase: Awaited<ReturnType<typeof requireCustomerSession>>["supabase"],
  userId: string,
  bookingId: string,
): Promise<{ booking: CustomerBookingForManagement } | { error: string }> {
  const { data: booking, error } = await getCustomerBookingForManagement(
    supabase,
    userId,
    bookingId,
  );

  if (error) {
    return { error: "We couldn't load this booking. Please try again." };
  }
  if (!booking || booking.status !== "confirmed") {
    return { error: "This booking is no longer available to change." };
  }
  if (!isCustomerBookingChangeAllowed(booking, new Date())) {
    return {
      error: "Changes must be made at least 2 hours before the next visit.",
    };
  }

  return { booking };
}

function getRescheduleRequest(
  booking: CustomerBookingForManagement,
  schedule: z.infer<typeof customerBookingScheduleChangeSchema>,
): { request: BookingScheduleRequest } | { error: string } {
  if (schedule.scheduleType !== booking.schedule_type) {
    return { error: "Keep the existing booking type when rescheduling." };
  }

  const partySize = getCustomerBookingPartySizeForAvailability(booking);
  if (partySize === null) {
    return {
      error:
        "We couldn't determine this booking's cooking duration. Please contact support.",
    };
  }

  const frequency =
    schedule.scheduleType === "one_time"
      ? "one_time"
      : booking.recurrence_frequency;
  if (
    frequency !== "one_time" &&
    frequency !== "weekly" &&
    frequency !== "monthly"
  ) {
    return {
      error:
        "We couldn't determine this booking's frequency. Please contact support.",
    };
  }
  if (
    (schedule.scheduleType === "one_time" && frequency !== "one_time") ||
    (schedule.scheduleType === "recurring" && frequency === "one_time")
  ) {
    return {
      error: "This booking's schedule needs support before it can be changed.",
    };
  }
  const weekdays = frequency === "weekly" ? (booking.weekdays ?? null) : null;
  if (
    (frequency === "weekly" && !weekdays?.length) ||
    (frequency === "monthly" && booking.weekdays !== null)
  ) {
    return {
      error: "This booking's schedule needs support before it can be changed.",
    };
  }
  if (getBookingEndTime(schedule.startTime, partySize) === null) {
    return {
      error:
        "Choose a start time that leaves enough time for this group before midnight.",
    };
  }

  return {
    request: {
      addressId: booking.address_id,
      partySize,
      frequency,
      scheduleType: schedule.scheduleType,
      serviceDate: schedule.serviceDate,
      subscriptionStartDate: schedule.subscriptionStartDate,
      weekdays,
      startTime: schedule.startTime,
    },
  };
}

function getBookingChangeError(error: { message: string }) {
  if (error.message.includes("2 hours")) {
    return "Changes must be made at least 2 hours before the next visit.";
  }
  if (error.message.includes("No cook is available")) {
    return "No cook is available for that new time. Choose another date or time.";
  }
  if (
    error.message.includes("selected cook") ||
    error.message.includes("current cook")
  ) {
    return "That cook is no longer available for the new time. Check availability again.";
  }
  if (
    error.message.includes("not found") ||
    error.message.includes("confirmed")
  ) {
    return "This booking is no longer available to change. Refresh your bookings.";
  }

  return "We couldn't update this booking. Please review the details and try again.";
}

export async function cancelCustomerBooking(
  bookingId: unknown,
): Promise<{ bookingId?: string; error?: string }> {
  const { supabase, userId } = await requireCustomerSession();
  const parsedBookingId = z.uuid().safeParse(bookingId);
  if (!parsedBookingId.success) {
    return { error: "This booking is no longer available to cancel." };
  }

  const editable = await loadEditableBooking(
    supabase,
    userId,
    parsedBookingId.data,
  );
  if ("error" in editable) return editable;

  const { data, error } = await cancelCustomerBookingRecord(
    supabase,
    editable.booking.id,
  );
  if (error) return { error: getBookingChangeError(error) };
  if (!data) {
    throw new Error("The cancelled booking response is missing its ID.");
  }

  revalidatePath("/customer/bookings");
  return { bookingId: data };
}

export async function searchCooksForReschedule(
  bookingId: unknown,
  schedule: unknown,
): Promise<{
  cooks?: AvailableCookOption[];
  currentCookId?: string;
  error?: string;
}> {
  const { supabase, userId } = await requireCustomerSession();
  const parsedBookingId = z.uuid().safeParse(bookingId);
  const parsedSchedule =
    customerBookingScheduleChangeSchema.safeParse(schedule);

  if (!parsedBookingId.success || !parsedSchedule.success) {
    return { error: "Check the new date, days, and time." };
  }

  const editable = await loadEditableBooking(
    supabase,
    userId,
    parsedBookingId.data,
  );
  if ("error" in editable) return editable;

  const request = getRescheduleRequest(editable.booking, parsedSchedule.data);
  if ("error" in request) return request;

  const { data, error } = await listAvailableCooksForReschedule(
    supabase,
    editable.booking.id,
    request.request,
  );
  if (error) {
    return { error: getBookingChangeError(error) };
  }

  const options = await getAvailableCookOptions(
    supabase,
    data,
    bookingNeedsNonVeg(editable.booking.selected_items),
  );
  if (options.error) return options;
  return { cooks: options.cooks, currentCookId: editable.booking.cook_id };
}

function bookingNeedsNonVeg(selectedItems: unknown) {
  return (
    Array.isArray(selectedItems) &&
    selectedItems.some(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        "dietaryType" in item &&
        item.dietaryType === "non_vegetarian",
    )
  );
}

export async function rescheduleCustomerBooking(
  bookingId: unknown,
  schedule: unknown,
  assignment: unknown,
): Promise<{ bookingId?: string; error?: string }> {
  const { supabase, userId } = await requireCustomerSession();
  const parsedBookingId = z.uuid().safeParse(bookingId);
  const parsedSchedule =
    customerBookingScheduleChangeSchema.safeParse(schedule);
  const parsedAssignment = rescheduleAssignmentSchema.safeParse(assignment);

  if (
    !parsedBookingId.success ||
    !parsedSchedule.success ||
    !parsedAssignment.success
  ) {
    return { error: "Check the new schedule and cook assignment." };
  }

  const { mode, cookId } = parsedAssignment.data;
  if (
    (mode === "choose" && cookId === null) ||
    (mode !== "choose" && cookId !== null)
  ) {
    return {
      error: "Choose an available cook or select automatic assignment.",
    };
  }

  const editable = await loadEditableBooking(
    supabase,
    userId,
    parsedBookingId.data,
  );
  if ("error" in editable) return editable;

  const request = getRescheduleRequest(editable.booking, parsedSchedule.data);
  if ("error" in request) return request;

  const { data, error } = await rescheduleCustomerBookingRecord(
    supabase,
    editable.booking.id,
    request.request,
    mode,
    cookId,
  );
  if (error) return { error: getBookingChangeError(error) };
  if (!data) {
    throw new Error("The rescheduled booking response is missing its ID.");
  }

  revalidatePath("/customer/bookings");
  return { bookingId: data };
}

export async function createCustomerBooking(
  input: unknown,
  assignment: unknown,
  menuSelection: unknown,
): Promise<{ bookingId?: string; error?: string }> {
  const { supabase } = await requireCustomerSession();
  const parsedRequest = customerBookingRequestSchema.safeParse(input);
  const parsedAssignment = assignmentSchema.safeParse(assignment);
  const parsedMenuSelection =
    customerBookingMenuSelectionSchema.safeParse(menuSelection);

  if (
    !parsedRequest.success ||
    !parsedAssignment.success ||
    !parsedMenuSelection.success
  ) {
    return {
      error:
        parsedMenuSelection.error?.issues[0]?.message ??
        "Check your booking details, menu selections, and assignment choice.",
    };
  }

  if (
    (parsedAssignment.data.mode === "choose" &&
      parsedAssignment.data.cookId === null) ||
    (parsedAssignment.data.mode === "auto" &&
      parsedAssignment.data.cookId !== null)
  ) {
    return { error: "Choose a cook or select automatic assignment." };
  }

  const { data, error } = await createCustomerBookingRecord(
    supabase,
    parsedRequest.data,
    parsedAssignment.data.mode,
    parsedAssignment.data.cookId,
    parsedMenuSelection.data,
  );
  if (error) {
    if (
      error.message.includes("Some selected menu items are no longer available")
    ) {
      return {
        error:
          "One or more selected menu items are no longer available. Return to the menu and choose again.",
      };
    }

    if (error.message.includes("No cook is available")) {
      return {
        error: "No cook is available for that address and timing. Try again.",
      };
    }
    if (error.message.includes("no longer available")) {
      return {
        error:
          "That cook is no longer available for this time. Check availability again.",
      };
    }
    if (error.message.includes("future start time")) {
      return {
        error: "Choose today with a future start time, or select a later date.",
      };
    }
    return {
      error:
        "We couldn't confirm this booking. Please review the details and try again.",
    };
  }

  if (!data) {
    throw new Error(
      "The booking was created without returning its identifier.",
    );
  }

  revalidatePath("/customer/bookings");
  return { bookingId: data };
}
