import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export const optionalServiceDurations = [90, 105, 120] as const;
export type OptionalServiceDuration = (typeof optionalServiceDurations)[number];

export async function getServiceDurationOptions(
  admin: SupabaseClient<Database>,
) {
  const { data, error } = await admin
    .from("service_duration_options")
    .select("minutes, enabled")
    .order("minutes");
  if (error) {
    throw new Error("Unable to load service duration settings.", {
      cause: error,
    });
  }
  if (
    data.length !== optionalServiceDurations.length ||
    data.some(
      (option, index) => option.minutes !== optionalServiceDurations[index],
    )
  ) {
    throw new Error("Service duration settings are incomplete.");
  }
  return data;
}
