import type { SupabaseClient } from "@supabase/supabase-js";
import { requireLegacyVisit } from "@/lib/database/booking-visits";
import type { Database } from "@/types/database";

export type CookBookingAddress = Pick<
  Database["public"]["Tables"]["customer_addresses"]["Row"],
  | "id"
  | "label"
  | "address_line_1"
  | "address_line_2"
  | "landmark"
  | "city"
  | "state"
  | "postal_code"
>;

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
  occurrence_id?: string;
  address: CookBookingAddress | null;
  visits: CookBookingVisit[];
  destination: { place_id: string; confirmed_at: string } | null;
  excludedDates?: string[];
};

async function listAssignedCookOccurrences(supabase: SupabaseClient<Database>) {
  const rows: Database["public"]["Functions"]["list_assigned_cook_occurrences"]["Returns"] =
    [];
  for (let from = 0; ; from += 500) {
    const result = await supabase
      .rpc("list_assigned_cook_occurrences")
      .range(from, from + 499);
    if (result.error) return { data: null, error: result.error };
    if (!result.data)
      throw new Error("The occurrence schedule response is missing.");
    rows.push(...result.data);
    if (result.data.length < 500) return { data: rows, error: null };
  }
}

async function listOccurrenceBackedBookings(
  supabase: SupabaseClient<Database>,
) {
  const rows: { booking_id: string }[] = [];
  for (let from = 0; ; from += 500) {
    const result = await supabase
      .rpc("cook_occurrence_backed_bookings")
      .range(from, from + 499);
    if (result.error) return { data: null, error: result.error };
    if (!result.data)
      throw new Error("Occurrence-backed booking response is missing.");
    rows.push(...result.data);
    if (result.data.length < 500) return { data: rows, error: null };
  }
}

export async function listCookSchedule(
  supabase: SupabaseClient<Database>,
  userId: string,
) {
  const [bookingsResult, assignmentsResult, occurrencesResult, backedResult] =
    await Promise.all([
      supabase
        .from("customer_bookings")
        .select(
          "id, address_id, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, party_size, selected_items, status, created_at",
        )
        .eq("cook_id", userId)
        .eq("status", "confirmed")
        .order("service_date", { ascending: true, nullsFirst: false }),
      supabase
        .from("booking_occurrence_assignments")
        .select(
          "booking_id, service_date, original_cook_id, assigned_cook_id, status",
        ),
      listAssignedCookOccurrences(supabase),
      listOccurrenceBackedBookings(supabase),
    ]);

  if (
    bookingsResult.error ||
    assignmentsResult.error ||
    occurrencesResult.error ||
    backedResult.error
  ) {
    return {
      data: null,
      error:
        bookingsResult.error ??
        assignmentsResult.error ??
        occurrencesResult.error ??
        backedResult.error,
    };
  }
  const occurrenceBookings: CookScheduleBooking[] = occurrencesResult.data.map(
    (occurrence) => ({
      id: occurrence.booking_id,
      occurrence_id: occurrence.occurrence_id,
      address_id: occurrence.address_id,
      schedule_type: "one_time",
      recurrence_frequency: null,
      service_date: occurrence.service_date,
      subscription_start_date: null,
      weekdays: null,
      start_time: occurrence.start_time,
      end_time: occurrence.end_time,
      party_size: occurrence.party_size,
      selected_items: occurrence.selected_items,
      status: "confirmed",
      created_at: occurrence.booking_created_at,
      address: occurrence.address,
      visits: [],
      destination: occurrence.destination,
    }),
  );
  const backedIds = new Set(backedResult.data.map((row) => row.booking_id));
  const legacyBookings = bookingsResult.data.filter(
    (booking) => !backedIds.has(booking.id),
  );
  const replacements = assignmentsResult.data.filter(
    (assignment) =>
      assignment.status === "reassigned" &&
      assignment.assigned_cook_id === userId &&
      !backedIds.has(assignment.booking_id),
  );
  const replacementIds = [
    ...new Set(replacements.map((assignment) => assignment.booking_id)),
  ];
  const replacementResult = replacementIds.length
    ? await supabase
        .from("customer_bookings")
        .select(
          "id, address_id, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, party_size, selected_items, status, created_at",
        )
        .eq("status", "confirmed")
        .in("id", replacementIds)
    : { data: [], error: null };
  if (replacementResult.error)
    return { data: null, error: replacementResult.error };
  const bookings = [...legacyBookings, ...replacementResult.data];
  if (bookings.length === 0) return { data: occurrenceBookings, error: null };

  const addressIds = [...new Set(bookings.map(({ address_id }) => address_id))];
  const bookingIds = [...new Set(bookings.map(({ id }) => id))];
  const [addressesResult, visitsResult, destinationsResult] = await Promise.all(
    [
      supabase
        .from("customer_addresses")
        .select(
          "id, user_id, label, address_line_1, address_line_2, landmark, city, state, postal_code, service_area_id, is_default, created_at",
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
  for (const row of visitsResult.data) {
    const visit = requireLegacyVisit(row);
    const visits = visitsByBookingId.get(visit.booking_id) ?? [];
    visits.push(visit);
    visitsByBookingId.set(visit.booking_id, visits);
  }

  const schedule: CookScheduleBooking[] = [
    ...occurrenceBookings,
    ...legacyBookings.map((booking) => {
      const excludedDates = assignmentsResult.data
        .filter(
          (assignment) =>
            assignment.booking_id === booking.id &&
            assignment.original_cook_id === userId &&
            assignment.assigned_cook_id !== userId,
        )
        .map((assignment) => assignment.service_date);
      return {
        ...booking,
        address: addressesById.get(booking.address_id) ?? null,
        visits: (visitsByBookingId.get(booking.id) ?? []).filter(
          (visit) => !excludedDates.includes(visit.service_date),
        ),
        destination: destinationsById.get(booking.id) ?? null,
        excludedDates,
      };
    }),
    ...replacements.flatMap((assignment) => {
      const booking = replacementResult.data.find(
        (item) => item.id === assignment.booking_id,
      );
      if (!booking) return [];
      return [
        {
          ...booking,
          schedule_type: "one_time" as const,
          recurrence_frequency: null,
          service_date: assignment.service_date,
          subscription_start_date: null,
          weekdays: null,
          address: addressesById.get(booking.address_id) ?? null,
          visits: (visitsByBookingId.get(booking.id) ?? []).filter(
            (visit) => visit.service_date === assignment.service_date,
          ),
          destination: destinationsById.get(booking.id) ?? null,
          excludedDates: [],
        },
      ];
    }),
  ];
  return { data: schedule, error: null };
}
