import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BookingScheduleRequest,
  CustomerBookingMenuSelection,
  CustomerBookingRequest,
} from "@/lib/validation/customer-booking";
import { getBookingEndTime } from "@/lib/validation/customer-booking";
import type { Database } from "@/types/database";

type CustomerBookingClient = SupabaseClient<Database>;

export type AvailableCook =
  Database["public"]["Functions"]["find_available_cooks"]["Returns"][number];
export type CustomerBooking =
  Database["public"]["Tables"]["customer_bookings"]["Row"];
export type BookingQuotePreview =
  Database["public"]["Functions"]["calculate_booking_quote"]["Returns"][number];
export type CustomerOccurrenceSummary =
  Database["public"]["Functions"]["customer_occurrence_summaries"]["Returns"][number];

export function listCustomerOccurrenceSummaries(
  supabase: CustomerBookingClient,
  bookingIds: string[],
) {
  return supabase.rpc("customer_occurrence_summaries", {
    p_booking_ids: bookingIds,
  });
}

export function getBookingQuotePreview(
  supabase: CustomerBookingClient,
  durationMinutes: number,
) {
  return supabase.rpc("calculate_booking_quote", {
    p_frequency: "one_time",
    p_duration_minutes: durationMinutes,
  });
}

export function listCustomerBookingQuotes(
  supabase: CustomerBookingClient,
  bookingIds: string[],
) {
  return supabase
    .from("booking_quotes")
    .select("booking_id, total")
    .in("booking_id", bookingIds);
}

export type CustomerBookingForManagement = Pick<
  CustomerBooking,
  | "id"
  | "address_id"
  | "cook_id"
  | "cook_name"
  | "party_size"
  | "schedule_type"
  | "recurrence_frequency"
  | "service_date"
  | "subscription_start_date"
  | "weekdays"
  | "start_time"
  | "end_time"
  | "service_duration_minutes"
  | "assignment_mode"
  | "selected_items"
  | "status"
>;

function scheduleArguments(request: BookingScheduleRequest) {
  return {
    p_address_id: request.addressId,
    p_schedule_type: request.scheduleType,
    p_service_date:
      request.scheduleType === "one_time" ? request.serviceDate : null,
    p_subscription_start_date:
      request.scheduleType === "recurring"
        ? request.subscriptionStartDate
        : null,
    p_weekdays: request.frequency === "weekly" ? request.weekdays : null,
    p_start_time: request.startTime,
  };
}

function availabilityArguments(request: BookingScheduleRequest) {
  const endTime = getBookingEndTime(
    request.startTime,
    request.partySize,
    request.serviceDurationMinutes,
  );
  if (endTime === null) {
    throw new Error("Unable to calculate a valid booking duration.");
  }

  return {
    ...scheduleArguments(request),
    p_cuisine: null,
    p_end_time: endTime,
  };
}

export function listAvailableCooks(
  supabase: CustomerBookingClient,
  request: BookingScheduleRequest,
) {
  return supabase.rpc("find_available_cooks", availabilityArguments(request));
}

export function listAvailableCooksForReschedule(
  supabase: CustomerBookingClient,
  bookingId: string,
  request: BookingScheduleRequest,
) {
  return supabase.rpc("find_available_cooks_for_reschedule", {
    p_booking_id: bookingId,
    ...availabilityArguments(request),
  });
}

export function listApprovedCooksForPostalCode(
  supabase: CustomerBookingClient,
  postalCode: string,
) {
  return supabase
    .from("cook_profiles")
    .select("id, display_name, supported_cuisines")
    .eq("is_active", true)
    .contains("service_postal_codes", [postalCode])
    .order("display_name", { ascending: true });
}

export function cancelCustomerBooking(
  supabase: CustomerBookingClient,
  bookingId: string,
) {
  return supabase.rpc("cancel_customer_booking", {
    p_booking_id: bookingId,
  });
}

export function rescheduleCustomerBooking(
  supabase: CustomerBookingClient,
  bookingId: string,
  schedule: BookingScheduleRequest,
  assignmentMode: "keep" | "choose" | "auto",
  cookId: string | null,
) {
  return supabase.rpc("reschedule_customer_booking", {
    p_booking_id: bookingId,
    p_schedule_type: schedule.scheduleType,
    p_service_date:
      schedule.scheduleType === "one_time" ? schedule.serviceDate : null,
    p_weekdays: schedule.frequency === "weekly" ? schedule.weekdays : null,
    p_subscription_start_date:
      schedule.scheduleType === "recurring"
        ? schedule.subscriptionStartDate
        : null,
    p_start_time: schedule.startTime,
    p_assignment_mode: assignmentMode,
    p_cook_id: cookId,
  });
}

export function createCustomerBooking(
  supabase: CustomerBookingClient,
  request: CustomerBookingRequest,
  assignmentMode: "choose" | "auto",
  cookId: string | null,
  menuSelection: CustomerBookingMenuSelection,
  quote?: { requestId: string; basePrice: number; total: number },
) {
  if (request.frequency === "one_time") {
    if (!quote || !request.serviceDate) {
      throw new Error("A one-time booking requires a reviewed quote.");
    }
    return supabase.rpc("create_one_time_booking_with_quote", {
      p_request_id: quote.requestId,
      p_address_id: request.addressId,
      p_service_date: request.serviceDate,
      p_start_time: request.startTime,
      p_assignment_mode: assignmentMode,
      p_cook_id: cookId,
      p_selected_dish_ids: menuSelection.dishIds,
      p_selected_extra_ids: menuSelection.extraIds,
      p_party_size: request.partySize,
      p_optional_duration_minutes: request.serviceDurationMinutes ?? null,
      p_expected_base_price: quote.basePrice,
      p_expected_total: quote.total,
    });
  }
  return supabase.rpc("create_recurring_booking_with_duration", {
    p_address_id: request.addressId,
    p_service_date: null,
    p_subscription_start_date: request.subscriptionStartDate,
    p_weekdays: request.frequency === "weekly" ? request.weekdays : null,
    p_start_time: request.startTime,
    p_assignment_mode: assignmentMode,
    p_cook_id: cookId,
    p_selected_dish_ids: menuSelection.dishIds,
    p_selected_extra_ids: menuSelection.extraIds,
    p_party_size: request.partySize,
    p_optional_duration_minutes: request.serviceDurationMinutes ?? null,
  });
}

export function listCustomerBookings(
  supabase: CustomerBookingClient,
  userId: string,
) {
  return supabase
    .from("customer_bookings")
    .select(
      "id, customer_id, address_id, cook_id, cook_name, cuisine, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, service_duration_minutes, optional_duration_selected, assignment_mode, selected_items, status, created_at",
    )
    .eq("customer_id", userId)
    .order("created_at", { ascending: false });
}

export function getCustomerBookingForManagement(
  supabase: CustomerBookingClient,
  userId: string,
  bookingId: string,
) {
  return supabase
    .from("customer_bookings")
    .select(
      "id, address_id, cook_id, cook_name, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, service_duration_minutes, assignment_mode, selected_items, status",
    )
    .eq("customer_id", userId)
    .eq("id", bookingId)
    .maybeSingle();
}
