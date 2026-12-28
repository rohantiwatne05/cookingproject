import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  applyWorkforceAssignments,
  type WorkforceBooking,
  type WorkforceCook,
  type WorkforceLeave,
  type WorkforceOccurrence,
} from "@/lib/workforce";
import {
  mealWindows,
  planningSettingsSchema,
  timeFromMinutes,
} from "@/lib/workforce-planning";

const PAGE_SIZE = 500;

async function loadPages<T>(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
  description: string,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await load(from, from + PAGE_SIZE - 1);
    if (error)
      throw new Error(`Unable to load ${description}.`, { cause: error });
    if (!data) throw new Error(`The ${description} response is missing.`);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

export async function loadWorkforceData(
  admin: SupabaseClient<Database>,
  date: string,
) {
  const [
    cooks,
    bookings,
    assignments,
    areas,
    coverage,
    leave,
    occurrences,
    occurrenceConflicts,
  ] = await Promise.all([
    loadPages<WorkforceCook & { primary_service_area_id: string | null }>(
      (from, to) =>
        admin
          .from("cook_profiles")
          .select(
            "id, display_name, is_active, service_postal_codes, available_weekdays, available_from, available_to, evening_available_from, evening_available_to, primary_service_area_id",
          )
          .order("id")
          .range(from, to),
      "cook availability",
    ),
    loadPages<WorkforceBooking & { id: string }>(
      (from, to) =>
        admin
          .from("customer_bookings")
          .select(
            "id, cook_id, schedule_type, recurrence_frequency, service_date, subscription_start_date, weekdays, start_time, end_time",
          )
          .eq("status", "confirmed")
          .or(
            `schedule_type.eq.recurring,and(schedule_type.eq.one_time,service_date.eq.${date})`,
          )
          .order("id")
          .range(from, to),
      "confirmed bookings",
    ),
    loadPages<
      Pick<
        Database["public"]["Tables"]["booking_occurrence_assignments"]["Row"],
        "booking_id" | "service_date" | "assigned_cook_id"
      >
    >(
      (from, to) =>
        admin
          .from("booking_occurrence_assignments")
          .select("booking_id, service_date, assigned_cook_id")
          .eq("service_date", date)
          .order("booking_id")
          .range(from, to),
      "occurrence assignments",
    ),
    loadPages<
      Pick<
        Database["public"]["Tables"]["service_areas"]["Row"],
        "id" | "name" | "city" | "postal_codes"
      >
    >(
      (from, to) =>
        admin
          .from("service_areas")
          .select("id, name, city, postal_codes")
          .eq("is_active", true)
          .order("id")
          .range(from, to),
      "service areas",
    ),
    loadPages<Database["public"]["Tables"]["cook_service_areas"]["Row"]>(
      (from, to) =>
        admin
          .from("cook_service_areas")
          .select("cook_id, service_area_id")
          .order("cook_id")
          .order("service_area_id")
          .range(from, to),
      "cook service areas",
    ),
    loadPages<WorkforceLeave>(
      (from, to) =>
        admin
          .from("cook_leave_requests")
          .select("cook_id, leave_date, start_time, end_time, status")
          .eq("leave_date", date)
          .eq("status", "approved")
          .order("id")
          .range(from, to),
      "approved leave",
    ),
    loadPages<WorkforceOccurrence>(
      (from, to) =>
        admin
          .rpc("admin_workforce_occurrences", { p_date: date })
          .range(from, to),
      "individual visits",
    ),
    loadPages<
      Database["public"]["Functions"]["admin_workforce_occurrence_conflicts"]["Returns"][number]
    >(
      (from, to) =>
        admin
          .rpc("admin_workforce_occurrence_conflicts", { p_date: date })
          .range(from, to),
      "individual visit conflicts",
    ),
  ]);
  const legacyParentIds = new Set<string>();
  for (let offset = 0; offset < bookings.length; offset += PAGE_SIZE) {
    const ids = bookings.slice(offset, offset + PAGE_SIZE).map(({ id }) => id);
    const retained = await loadPages(
      (from, to) =>
        admin
          .rpc("admin_workforce_legacy_parent_ids", { p_booking_ids: ids, p_date: date })
          .range(from, to),
      "legacy parent reservations",
    );
    for (const { booking_id } of retained) legacyParentIds.add(booking_id);
  }
  return {
    cooks,
    bookings: applyWorkforceAssignments(
      date,
      bookings.filter(({ id }) => legacyParentIds.has(id)),
      assignments,
    ),
    areas,
    coverage,
    leave,
    occurrences,
    occurrenceConflicts,
  };
}

export async function loadWorkforcePlanningSettings(
  admin: SupabaseClient<Database>,
) {
  const [windowResult, reserveResult] = await Promise.all([
    admin
      .from("workforce_meal_windows")
      .select("id, start_minute, end_minute")
      .order("id"),
    admin
      .from("platform_settings")
      .select("numeric_value")
      .eq("key", "workforce_reserve_percentage")
      .single(),
  ]);
  if (windowResult.error || reserveResult.error) {
    throw new Error("Unable to load workforce planning settings.", {
      cause: windowResult.error ?? reserveResult.error,
    });
  }
  const windows = windowResult.data.map((window) => ({
    id: window.id,
    start: timeFromMinutes(window.start_minute),
    end: timeFromMinutes(window.end_minute),
  }));
  const parsed = planningSettingsSchema.safeParse({
    reserve: String(reserveResult.data.numeric_value),
    windows,
  });
  if (!parsed.success)
    throw new Error("Workforce planning settings are invalid.");
  return {
    reserve: parsed.data.reserve,
    windows: mealWindows.map(({ id, label }) => {
      const window = parsed.data.windows.find((entry) => entry.id === id);
      if (!window) throw new Error("A workforce meal window is missing.");
      return { ...window, label };
    }),
  };
}
