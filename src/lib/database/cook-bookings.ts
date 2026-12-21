import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type CookBookingAddress =
  Database["public"]["Tables"]["customer_addresses"]["Row"];

export type CookBookingRecord = Pick<
  Database["public"]["Tables"]["customer_bookings"]["Row"],
  | "id"
  | "address_id"
  | "schedule_type"
  | "recurrence_frequency"
  | "service_date"
  | "subscription_start_date"
  | "weekdays"
  | "start_time"
  | "end_time"
  | "party_size"
  | "selected_items"
  | "status"
  | "created_at"
>;

export type CookScheduleBooking = CookBookingRecord & {
  address: CookBookingAddress | null;
};

export async function listCookSchedule(
  supabase: SupabaseClient<Database>,
  userId: string,
) {
  const bookingsResult = await supabase
    .from("customer_bookings")
    .select(
      "id, address_id, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, party_size, selected_items, status, created_at",
    )
    .eq("cook_id", userId)
    .eq("status", "confirmed")
    .order("service_date", { ascending: true, nullsFirst: false });

  if (bookingsResult.error || bookingsResult.data.length === 0) {
    return {
      data:
        bookingsResult.data?.map((booking) => ({
          ...booking,
          address: null,
        })) ?? [],
      error: bookingsResult.error,
    };
  }

  const addressIds = [
    ...new Set(bookingsResult.data.map(({ address_id }) => address_id)),
  ];
  const addressesResult = await supabase
    .from("customer_addresses")
    .select(
      "id, user_id, label, address_line_1, address_line_2, landmark, city, state, postal_code, is_default, created_at",
    )
    .in("id", addressIds);

  if (addressesResult.error) {
    return { data: null, error: addressesResult.error };
  }

  const addressesById = new Map(
    addressesResult.data.map((address) => [address.id, address]),
  );

  return {
    data: bookingsResult.data.map((booking) => ({
      ...booking,
      address: addressesById.get(booking.address_id) ?? null,
    })),
    error: null,
  };
}
