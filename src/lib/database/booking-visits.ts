import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type BookingVisitTable = Database["public"]["Tables"]["booking_visits"];

export type CustomerBookingVisit = Pick<
  BookingVisitTable["Row"],
  | "id"
  | "booking_id"
  | "service_date"
  | "started_at"
  | "completed_at"
  | "created_at"
>;

export type CustomerBookingVisitCodes =
  Database["public"]["Functions"]["ensure_customer_booking_visit"]["Returns"][number];

export function ensureCustomerBookingVisit(
  supabase: SupabaseClient<Database>,
  bookingId: string,
  serviceDate: string,
) {
  return supabase.rpc("ensure_customer_booking_visit", {
    p_booking_id: bookingId,
    p_service_date: serviceDate,
  });
}

export function listCustomerCompletedVisits(
  supabase: SupabaseClient<Database>,
  bookingIds: string[],
) {
  if (bookingIds.length === 0) {
    return Promise.resolve({
      data: [] as CustomerBookingVisit[],
      error: null,
    });
  }

  return supabase
    .from("booking_visits")
    .select(
      "id, booking_id, service_date, started_at, completed_at, created_at",
    )
    .in("booking_id", bookingIds)
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false });
}

export function listCustomerStartedVisits(
  supabase: SupabaseClient<Database>,
  bookingIds: string[],
) {
  if (bookingIds.length === 0) {
    return Promise.resolve({
      data: [] as CustomerBookingVisit[],
      error: null,
    });
  }

  return supabase
    .from("booking_visits")
    .select(
      "id, booking_id, service_date, started_at, completed_at, created_at",
    )
    .in("booking_id", bookingIds)
    .not("started_at", "is", null)
    .is("completed_at", null)
    .order("service_date", { ascending: true });
}

export function getStartedVisitFinishCode(
  supabase: SupabaseClient<Database>,
  visitId: string,
) {
  return supabase.rpc("get_started_visit_finish_code", {
    p_visit_id: visitId,
  });
}
