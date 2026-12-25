import type { CookScheduleBooking } from "@/lib/database/cook-bookings";
import { CookScheduleClient } from "@/components/portals/cook-schedule-client";
import { bookingMenuItemsSnapshotSchema } from "@/lib/validation/customer-booking";

export function CookSchedule({
  bookings,
  limit,
}: {
  bookings: CookScheduleBooking[];
  limit?: number;
}) {
  const parsedBookings = bookings.map((booking) => ({
    ...booking,
    selectedItems: bookingMenuItemsSnapshotSchema.parse(booking.selected_items),
  }));

  return (
    <CookScheduleClient
      bookings={parsedBookings}
      limit={limit}
      browserKey={process.env.GOOGLE_MAPS_BROWSER_KEY ?? ""}
    />
  );
}
