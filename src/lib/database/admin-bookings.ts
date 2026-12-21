import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type AdminBookingClient = SupabaseClient<Database>;

export type AdminBookingRecord = Pick<
  Database["public"]["Tables"]["customer_bookings"]["Row"],
  | "id"
  | "customer_id"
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
  | "assignment_mode"
  | "selected_items"
  | "status"
  | "created_at"
>;

export type AdminBooking = AdminBookingRecord & {
  customer: Pick<
    Database["public"]["Tables"]["customer_profiles"]["Row"],
    "user_id" | "full_name"
  > | null;
  address: Pick<
    Database["public"]["Tables"]["customer_addresses"]["Row"],
    | "id"
    | "label"
    | "address_line_1"
    | "address_line_2"
    | "city"
    | "postal_code"
  > | null;
};

export async function listAdminBookings(
  admin: AdminBookingClient,
  limit?: number,
) {
  let query = admin
    .from("customer_bookings")
    .select(
      "id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, assignment_mode, selected_items, status, created_at",
    )
    .order("created_at", { ascending: false });

  if (limit !== undefined) {
    query = query.limit(limit);
  }

  const bookingsResult = await query;

  if (bookingsResult.error) {
    return { data: null, error: bookingsResult.error };
  }

  const bookings = bookingsResult.data ?? [];
  if (bookings.length === 0) {
    return { data: [] as AdminBooking[], error: null };
  }

  const customerIds = [
    ...new Set(bookings.map(({ customer_id }) => customer_id)),
  ];
  const addressIds = [...new Set(bookings.map(({ address_id }) => address_id))];
  const [customersResult, addressesResult] = await Promise.all([
    admin
      .from("customer_profiles")
      .select("user_id, full_name")
      .in("user_id", customerIds),
    admin
      .from("customer_addresses")
      .select("id, label, address_line_1, address_line_2, city, postal_code")
      .in("id", addressIds),
  ]);

  if (customersResult.error) {
    return { data: null, error: customersResult.error };
  }
  if (addressesResult.error) {
    return { data: null, error: addressesResult.error };
  }

  const customersById = new Map(
    (customersResult.data ?? []).map((customer) => [
      customer.user_id,
      customer,
    ]),
  );
  const addressesById = new Map(
    (addressesResult.data ?? []).map((address) => [address.id, address]),
  );

  return {
    data: bookings.map((booking) => ({
      ...booking,
      customer: customersById.get(booking.customer_id) ?? null,
      address: addressesById.get(booking.address_id) ?? null,
    })),
    error: null,
  };
}
