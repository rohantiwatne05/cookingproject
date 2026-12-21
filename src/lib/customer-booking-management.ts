import { getNextCookVisit } from "@/lib/cook-schedule";
import { bookingPartySizeOptions } from "@/lib/validation/customer-booking";
import type { CustomerBookingForManagement } from "@/lib/database/customer-bookings";

const CHANGE_CUTOFF_MS = 2 * 60 * 60 * 1000;

export function isCustomerBookingChangeAllowed(
  booking: Pick<
    CustomerBookingForManagement,
    | "status"
    | "schedule_type"
    | "recurrence_frequency"
    | "service_date"
    | "subscription_start_date"
    | "weekdays"
    | "start_time"
    | "end_time"
  >,
  now: Date,
) {
  if (booking.status !== "confirmed") return false;

  const nextVisit = getNextCookVisit(booking, now);
  return (
    nextVisit !== null && nextVisit.startAt - now.getTime() >= CHANGE_CUTOFF_MS
  );
}

export function getCustomerBookingPartySizeForAvailability(
  booking: Pick<
    CustomerBookingForManagement,
    "party_size" | "start_time" | "end_time"
  >,
) {
  if (booking.party_size !== null) return booking.party_size;

  const toMinutes = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const durationMinutes =
    toMinutes(booking.end_time) - toMinutes(booking.start_time);

  return (
    bookingPartySizeOptions.find(
      (option) => option.durationMinutes === durationMinutes,
    )?.partySize ?? null
  );
}
