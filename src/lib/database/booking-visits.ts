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
> & { booking_id: string };

export function requireLegacyVisit<T extends { booking_id: string | null }>(
  visit: T,
): T & { booking_id: string } {
  if (visit.booking_id === null) {
    throw new Error("A legacy visit is missing its booking.");
  }
  return { ...visit, booking_id: visit.booking_id };
}

export function getLegacyBookingVisit(
  supabase: SupabaseClient<Database>,
  bookingId: string,
  serviceDate: string,
) {
  return supabase
    .from("booking_visits")
    .select("*")
    .eq("booking_id", bookingId)
    .eq("service_date", serviceDate)
    .is("occurrence_id", null)
    .maybeSingle();
}

// Privileged callers must authorize the occurrence before using this lookup.
export function getOccurrenceBookingVisit(
  supabase: SupabaseClient<Database>,
  occurrenceId: string,
) {
  return supabase
    .from("booking_visits")
    .select("*")
    .eq("occurrence_id", occurrenceId)
    .maybeSingle();
}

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

export async function listCustomerCompletedVisits(
  supabase: SupabaseClient<Database>,
  bookingIds: string[],
) {
  if (bookingIds.length === 0) {
    return {
      data: [] as CustomerBookingVisit[],
      error: null,
    };
  }

  const result = await supabase
    .from("booking_visits")
    .select(
      "id, booking_id, service_date, started_at, completed_at, created_at",
    )
    .in("booking_id", bookingIds)
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false });
  if (result.error) return result;
  return { ...result, data: result.data.map(requireLegacyVisit) };
}

export async function listCustomerStartedVisits(
  supabase: SupabaseClient<Database>,
  bookingIds: string[],
) {
  if (bookingIds.length === 0) {
    return {
      data: [] as CustomerBookingVisit[],
      error: null,
    };
  }

  const result = await supabase
    .from("booking_visits")
    .select(
      "id, booking_id, service_date, started_at, completed_at, created_at",
    )
    .in("booking_id", bookingIds)
    .not("started_at", "is", null)
    .is("completed_at", null)
    .order("service_date", { ascending: true });
  if (result.error) return result;
  return { ...result, data: result.data.map(requireLegacyVisit) };
}

export function getStartedVisitFinishCode(
  supabase: SupabaseClient<Database>,
  visitId: string,
) {
  return supabase.rpc("get_started_visit_finish_code", {
    p_visit_id: visitId,
  });
}
