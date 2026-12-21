import type { SupabaseClient } from "@supabase/supabase-js";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
import type { Database, Json } from "@/types/database";

type VisitRow = Pick<
  Database["public"]["Tables"]["booking_visits"]["Row"],
  "id" | "booking_id" | "service_date" | "started_at" | "completed_at"
>;
type CompletedVisitClient = SupabaseClient<Database>;

export type CompletedVisitHistoryItem = {
  id: string;
  serviceDate: string;
  startedAt: string;
  completedAt: string;
  cookName: string | null;
  customerName: string | null;
  menuItems: string[];
};

const menuItemNames = (value: Json) =>
  bookingMenuItemsSnapshotSchema
    .parse(value)
    .map((item) => `${item.name}${item.kind === "extra" ? " (extra)" : ""}`);

export async function listCookCompletedVisitsPage(
  supabase: CompletedVisitClient,
  userId: string,
  page: number,
  pageSize: number,
) {
  const firstRow = (page - 1) * pageSize;
  const result = await supabase
    .from("booking_visits")
    .select("id, booking_id, service_date, started_at, completed_at", {
      count: "exact",
    })
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false })
    .range(firstRow, firstRow + pageSize - 1);

  if (result.error) {
    return { data: null, count: null, error: result.error };
  }

  const visits = result.data as VisitRow[];
  if (visits.length === 0) {
    return {
      data: [] as CompletedVisitHistoryItem[],
      count: result.count,
      error: null,
    };
  }

  const bookingIds = [...new Set(visits.map((visit) => visit.booking_id))];
  const bookingsResult = await supabase
    .from("customer_bookings")
    .select("id, cook_name, selected_items")
    .eq("cook_id", userId)
    .in("id", bookingIds);

  if (bookingsResult.error) {
    return { data: null, count: result.count, error: bookingsResult.error };
  }

  const bookingsById = new Map(
    bookingsResult.data.map((booking) => [booking.id, booking]),
  );
  return {
    data: visits.map((visit) => {
      const booking = bookingsById.get(visit.booking_id);
      if (!booking || !visit.started_at || !visit.completed_at) {
        throw new Error(
          "A completed visit is missing its booking or timestamps.",
        );
      }

      return {
        id: visit.id,
        serviceDate: visit.service_date,
        startedAt: visit.started_at,
        completedAt: visit.completed_at,
        cookName: booking.cook_name,
        customerName: null,
        menuItems: menuItemNames(booking.selected_items),
      };
    }),
    count: result.count,
    error: null,
  };
}

export async function listAdminCompletedVisitsPage(
  admin: CompletedVisitClient,
  page: number,
  pageSize: number,
) {
  const firstRow = (page - 1) * pageSize;
  const result = await admin
    .from("booking_visits")
    .select("id, booking_id, service_date, started_at, completed_at", {
      count: "exact",
    })
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false })
    .range(firstRow, firstRow + pageSize - 1);

  if (result.error) {
    return { data: null, count: null, error: result.error };
  }

  const visits = result.data as VisitRow[];
  if (visits.length === 0) {
    return {
      data: [] as CompletedVisitHistoryItem[],
      count: result.count,
      error: null,
    };
  }

  const bookingIds = [...new Set(visits.map((visit) => visit.booking_id))];
  const bookingsResult = await admin
    .from("customer_bookings")
    .select("id, customer_id, cook_name, selected_items")
    .in("id", bookingIds);

  if (bookingsResult.error) {
    return { data: null, count: result.count, error: bookingsResult.error };
  }

  const customerIds = [
    ...new Set(bookingsResult.data.map((booking) => booking.customer_id)),
  ];
  const customersResult = await admin
    .from("customer_profiles")
    .select("user_id, full_name")
    .in("user_id", customerIds);

  if (customersResult.error) {
    return { data: null, count: result.count, error: customersResult.error };
  }

  const bookingsById = new Map(
    bookingsResult.data.map((booking) => [booking.id, booking]),
  );
  const customersById = new Map(
    customersResult.data.map((customer) => [
      customer.user_id,
      customer.full_name,
    ]),
  );

  return {
    data: visits.map((visit) => {
      const booking = bookingsById.get(visit.booking_id);
      if (!booking || !visit.started_at || !visit.completed_at) {
        throw new Error(
          "A completed visit is missing its booking or timestamps.",
        );
      }

      return {
        id: visit.id,
        serviceDate: visit.service_date,
        startedAt: visit.started_at,
        completedAt: visit.completed_at,
        cookName: booking.cook_name,
        customerName: customersById.get(booking.customer_id) ?? null,
        menuItems: menuItemNames(booking.selected_items),
      };
    }),
    count: result.count,
    error: null,
  };
}
