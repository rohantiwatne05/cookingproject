import type { CookScheduleBooking } from "@/lib/database/cook-bookings";
import { CookScheduleClient } from "@/components/portals/cook-schedule-client";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";
import type { PortalOccurrenceVisit } from "@/lib/database/portal-occurrence-visits";

export function CookSchedule({
  bookings,
  occurrenceVisits,
  limit,
}: {
  bookings: CookScheduleBooking[];
  occurrenceVisits: PortalOccurrenceVisit[];
  limit?: number;
}) {
  const parsedBookings = bookings.map((booking) => ({
    ...booking,
    selectedItems: bookingMenuItemsSnapshotSchema.parse(booking.selected_items),
  }));

  return (
    <CookScheduleClient
      bookings={parsedBookings}
      occurrenceVisits={occurrenceVisits}
      limit={limit}
      browserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
    />
  );
}
