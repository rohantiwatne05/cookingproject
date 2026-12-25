import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export function listBookingDestinations(
  supabase: SupabaseClient<Database>,
  bookingIds: string[],
) {
  return supabase
    .from("booking_destinations")
    .select("booking_id, confirmed_at")
    .in("booking_id", bookingIds);
}
