import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { AdminBookingFilters } from "@/lib/admin-booking-filters";

type AdminBookingClient = SupabaseClient<Database>;

export type AdminExecutionEvent =
  Database["public"]["Tables"]["booking_occurrence_execution_events"]["Row"];
export type AdminAssignmentEvent =
  Database["public"]["Tables"]["booking_occurrence_assignment_events"]["Row"];

export async function listAdminOccurrenceHistory(
  admin: AdminBookingClient,
  occurrenceIds: string[],
) {
  const execution: AdminExecutionEvent[] = [];
  const assignment: AdminAssignmentEvent[] = [];
  for (let offset = 0; offset < occurrenceIds.length; offset += 500) {
    const ids = occurrenceIds.slice(offset, offset + 500);
    for (let from = 0; ; from += 500) {
      const [executionResult, assignmentResult] = await Promise.all([
        admin
          .from("booking_occurrence_execution_events")
          .select("*")
          .in("occurrence_id", ids)
          .order("id")
          .range(from, from + 499),
        admin
          .from("booking_occurrence_assignment_events")
          .select("*")
          .in("occurrence_id", ids)
          .order("id")
          .range(from, from + 499),
      ]);
      if (executionResult.error || assignmentResult.error)
        return {
          data: null,
          error: executionResult.error ?? assignmentResult.error,
        };
      if (!executionResult.data || !assignmentResult.data)
        throw new Error("Occurrence history response is missing.");
      execution.push(...executionResult.data);
      assignment.push(...assignmentResult.data);
      if (
        executionResult.data.length < 500 &&
        assignmentResult.data.length < 500
      )
        break;
    }
  }
  return { data: { execution, assignment }, error: null };
}

export type AdminOccurrence = Pick<
  Database["public"]["Tables"]["booking_occurrences"]["Row"],
  | "id"
  | "booking_id"
  | "service_date"
  | "start_time"
  | "end_time"
  | "duration_minutes"
  | "status"
  | "assigned_cook_id"
>;

export type AdminOccurrenceExecution = Pick<
  Database["public"]["Tables"]["booking_visits"]["Row"],
  | "occurrence_id"
  | "execution_status"
  | "arrived_at"
  | "verified_at"
  | "started_at"
  | "completed_at"
>;

export async function listAdminOccurrenceExecutions(
  admin: AdminBookingClient,
  occurrenceIds: string[],
) {
  const executions: AdminOccurrenceExecution[] = [];
  for (let offset = 0; offset < occurrenceIds.length; offset += 500) {
    const ids = occurrenceIds.slice(offset, offset + 500);
    for (let from = 0; ; from += 500) {
      const result = await admin
        .from("booking_visits")
        .select(
          "occurrence_id, execution_status, arrived_at, verified_at, started_at, completed_at",
        )
        .in("occurrence_id", ids)
        .order("id")
        .range(from, from + 499);
      if (result.error) return { data: null, error: result.error };
      if (!result.data) throw new Error("Visit execution response is missing.");
      executions.push(...result.data);
      if (result.data.length < 500) break;
    }
  }
  return { data: executions, error: null, loadedAt: Date.now() };
}

export async function listAdminOccurrences(
  admin: AdminBookingClient,
  bookingIds: string[],
) {
  const occurrences: AdminOccurrence[] = [];
  if (bookingIds.length === 0) return { data: occurrences, error: null };
  for (let from = 0; ; from += 500) {
    const result = await admin
      .from("booking_occurrences")
      .select(
        "id, booking_id, service_date, start_time, end_time, duration_minutes, status, assigned_cook_id",
      )
      .in("booking_id", bookingIds)
      .order("service_date")
      .order("start_time")
      .order("id")
      .range(from, from + 499);
    if (result.error) return { data: null, error: result.error };
    if (!result.data) throw new Error("Occurrence response is missing.");
    occurrences.push(...result.data);
    if (result.data.length < 500) return { data: occurrences, error: null };
  }
}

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
  | "service_duration_minutes"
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
      "id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, service_duration_minutes, assignment_mode, selected_items, status, created_at",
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

export async function listAdminBookingsPage(
  admin: AdminBookingClient,
  filters: AdminBookingFilters,
  options: {
    pageSize: number;
    scheduleType?: "recurring";
  },
) {
  const search = filters.search.replace(/[\\%_]/g, "\\$&");
  let matchingBookingIds: string[] | null = null;

  if (search) {
    const pattern = `%${search}%`;
    const [customersResult, addressesResult, cooksResult] = await Promise.all([
      admin
        .from("customer_profiles")
        .select("user_id")
        .ilike("full_name", pattern),
      admin
        .from("customer_addresses")
        .select("id")
        .ilike("postal_code", pattern),
      admin.from("customer_bookings").select("id").ilike("cook_name", pattern),
    ]);

    if (customersResult.error) {
      return { data: null, count: null, error: customersResult.error };
    }
    if (addressesResult.error) {
      return { data: null, count: null, error: addressesResult.error };
    }
    if (cooksResult.error) {
      return { data: null, count: null, error: cooksResult.error };
    }

    const customerIds = (customersResult.data ?? []).map(
      (customer) => customer.user_id,
    );
    const addressIds = (addressesResult.data ?? []).map(
      (address) => address.id,
    );
    const [customerBookingsResult, addressBookingsResult] = await Promise.all([
      customerIds.length
        ? admin
            .from("customer_bookings")
            .select("id")
            .in("customer_id", customerIds)
        : Promise.resolve({ data: [], error: null }),
      addressIds.length
        ? admin
            .from("customer_bookings")
            .select("id")
            .in("address_id", addressIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (customerBookingsResult.error) {
      return { data: null, count: null, error: customerBookingsResult.error };
    }
    if (addressBookingsResult.error) {
      return { data: null, count: null, error: addressBookingsResult.error };
    }

    matchingBookingIds = [
      ...new Set([
        ...(cooksResult.data ?? []).map((booking) => booking.id),
        ...customerBookingsResult.data.map((booking) => booking.id),
        ...addressBookingsResult.data.map((booking) => booking.id),
      ]),
    ];

    if (matchingBookingIds.length === 0) {
      return { data: [], count: 0, error: null };
    }
  }

  const firstRow = (filters.page - 1) * options.pageSize;
  const lastRow = firstRow + options.pageSize - 1;
  let query = admin
    .from("customer_bookings")
    .select(
      "id, customer_id, address_id, cook_id, cook_name, party_size, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time, service_duration_minutes, assignment_mode, selected_items, status, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });

  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters.from) {
    query = query.gte("created_at", `${filters.from}T00:00:00+05:30`);
  }
  if (filters.to) {
    query = query.lte("created_at", `${filters.to}T23:59:59.999+05:30`);
  }
  if (options.scheduleType) {
    query = query.eq("schedule_type", options.scheduleType);
  }
  if (matchingBookingIds) {
    query = query.in("id", matchingBookingIds);
  }

  const bookingsResult = await query.range(firstRow, lastRow);

  if (bookingsResult.error) {
    return { data: null, count: null, error: bookingsResult.error };
  }

  const bookings = bookingsResult.data ?? [];
  if (bookings.length === 0) {
    return {
      data: [] as AdminBooking[],
      count: bookingsResult.count ?? 0,
      error: null,
    };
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
    return { data: null, count: null, error: customersResult.error };
  }
  if (addressesResult.error) {
    return { data: null, count: null, error: addressesResult.error };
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
    count: bookingsResult.count ?? 0,
    error: null,
  };
}
