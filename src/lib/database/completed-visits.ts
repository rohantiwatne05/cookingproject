import type { SupabaseClient } from "@supabase/supabase-js";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
import type { Database } from "@/types/database";

type HistoryRow =
  Database["public"]["Functions"]["my_service_history"]["Returns"][number];
type CompletedVisitClient = SupabaseClient<Database>;

export type CompletedVisitHistoryItem = {
  id: string;
  bookingId?: string;
  occurrenceId?: string | null;
  serviceDate: string;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  startedAt: string | null;
  completedAt: string | null;
  status?: string;
  cookName: string | null;
  customerName: string | null;
  menuItems: string[];
  exceptionResolved?: boolean;
  ambiguousHistory?: boolean;
  quotedPrice?: number | null;
};

function historyItem(row: HistoryRow): CompletedVisitHistoryItem {
  const id = row.occurrence_id ?? row.visit_id;
  if (!id) throw new Error("A visit is missing its identity.");
  return {
    id,
    bookingId: row.booking_id,
    occurrenceId: row.occurrence_id,
    serviceDate: row.service_date,
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    status: row.status,
    cookName: row.cook_name,
    customerName: row.customer_name,
    menuItems: bookingMenuItemsSnapshotSchema
      .parse(row.selected_items)
      .map((item) => `${item.name}${item.kind === "extra" ? " (extra)" : ""}`),
    exceptionResolved: row.exception_resolved,
    ambiguousHistory: row.ambiguous_history,
  };
}

export async function listCookCompletedVisitsPage(
  supabase: CompletedVisitClient,
  page: number,
  pageSize: number,
) {
  const firstRow = (page - 1) * pageSize;
  const result = await supabase
    .rpc("my_service_history", {}, { count: "exact" })
    .order("sort_at", { ascending: false })
    .order("occurrence_id")
    .order("visit_id")
    .range(firstRow, firstRow + pageSize - 1);
  if (result.error) return { data: null, count: null, error: result.error };
  return { data: result.data.map(historyItem), count: result.count, error: null };
}

export async function listAdminCompletedVisitsPage(
  admin: CompletedVisitClient,
  page: number,
  pageSize: number,
) {
  const firstRow = (page - 1) * pageSize;
  const result = await admin
    .rpc("admin_service_history", {}, { count: "exact" })
    .order("sort_at", { ascending: false })
    .order("occurrence_id")
    .order("visit_id")
    .range(firstRow, firstRow + pageSize - 1);
  if (result.error) return { data: null, count: null, error: result.error };
  return { data: result.data.map(historyItem), count: result.count, error: null };
}
