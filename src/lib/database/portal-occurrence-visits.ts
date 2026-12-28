import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type PortalOccurrenceVisit =
  Database["public"]["Functions"]["list_portal_occurrence_visits"]["Returns"][number];

export async function listPortalOccurrenceVisits(
  supabase: SupabaseClient<Database>,
) {
  const visits: PortalOccurrenceVisit[] = [];
  for (let from = 0; ; from += 500) {
    const result = await supabase
      .rpc("list_portal_occurrence_visits")
      .range(from, from + 499);
    if (result.error) return { data: null, error: result.error };
    if (!result.data) throw new Error("Individual visits response is missing.");
    visits.push(...result.data);
    if (result.data.length < 500) return { data: visits, error: null };
  }
}
