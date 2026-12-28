import "server-only";

import { requireAdminSession } from "@/lib/supabase/admin-session";

export async function listAvailableCooksForOccurrence(
  bookingId: string,
  occurrenceId: string,
) {
  const { admin } = await requireAdminSession();
  return admin.rpc("find_available_cooks_for_occurrence", {
    p_booking_id: bookingId,
    p_occurrence_id: occurrenceId,
  });
}
