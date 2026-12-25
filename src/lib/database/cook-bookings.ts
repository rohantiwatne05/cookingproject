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

export type CookBookingVisit = Pick<
  Database["public"]["Tables"]["booking_visits"]["Row"],
  | "id"
  | "booking_id"
  | "service_date"
  | "arrived_at"
  | "started_at"
  | "completed_at"
>;

export type CookScheduleBooking = CookBookingRecord & {
  address: CookBookingAddress | null;
  visits: CookBookingVisit[];
  destination: { place_id: string; confirmed_at: string } | null;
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
          visits: [],
          destination: null,
        })) ?? [],
      error: bookingsResult.error,
    };
  }

  const addressIds = [
    ...new Set(bookingsResult.data.map(({ address_id }) => address_id)),
  ];
  const bookingIds = bookingsResult.data.map(({ id }) => id);
  const [addressesResult, visitsResult, destinationsResult] = await Promise.all(
    [
      supabase
        .from("customer_addresses")
        .select(
          "id, user_id, label, address_line_1, address_line_2, landmark, city, state, postal_code, is_default, created_at",
        )
        .in("id", addressIds),
      supabase
        .from("booking_visits")
        .select(
          "id, booking_id, service_date, arrived_at, started_at, completed_at",
        )
        .in("booking_id", bookingIds)
        .order("service_date", { ascending: true }),
      supabase
        .from("booking_destinations")
        .select("booking_id, place_id, confirmed_at")
        .in("booking_id", bookingIds),
    ],
  );

  if (addressesResult.error) {
    return { data: null, error: addressesResult.error };
  }
  if (visitsResult.error) {
    return { data: null, error: visitsResult.error };
  }
  if (destinationsResult.error) {
    return { data: null, error: destinationsResult.error };
  }

  const addressesById = new Map(
    addressesResult.data.map((address) => [address.id, address]),
  );
  const destinationsById = new Map(
    destinationsResult.data.map((destination) => [
      destination.booking_id,
      destination,
    ]),
  );
  const visitsByBookingId = new Map<string, CookBookingVisit[]>();
  for (const visit of visitsResult.data) {
    const visits = visitsByBookingId.get(visit.booking_id) ?? [];
    visits.push(visit);
    visitsByBookingId.set(visit.booking_id, visits);
  }

  return {
    data: bookingsResult.data.map((booking) => ({
      ...booking,
      address: addressesById.get(booking.address_id) ?? null,
      visits: visitsByBookingId.get(booking.id) ?? [],
      destination: destinationsById.get(booking.id) ?? null,
    })),
    error: null,
  };
}
