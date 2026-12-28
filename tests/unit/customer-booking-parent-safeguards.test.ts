import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  booking: vi.fn(),
  cancel: vi.fn(),
  stateIndex: 0,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/customer-session", () => ({
  requireCustomerSession: mocks.session,
}));
vi.mock("@/lib/database/customer-bookings", () => ({
  getCustomerBookingForManagement: mocks.booking,
  cancelCustomerBooking: mocks.cancel,
}));
vi.mock("@/lib/customer-booking-management", () => ({
  isCustomerBookingChangeAllowed: () => true,
  getCustomerBookingPartySizeForAvailability: () => 2,
}));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useTransition: () => [false, vi.fn()],
    useState: (initial: unknown) => [
      mocks.stateIndex++ === 1 ? true : initial,
      vi.fn(),
    ],
  };
});

import { cancelCustomerBooking } from "@/app/actions/customer-bookings";
import { CustomerBookingControls } from "@/components/portals/customer-booking-controls";
import type { CustomerBookingForManagement } from "@/lib/database/customer-bookings";

const id = "a6000000-0000-4000-8000-000000000007";
const booking = {
  id,
  status: "confirmed",
  start_time: "09:00:00",
  service_date: "2030-01-01",
  subscription_start_date: null,
  schedule_type: "one_time",
} as CustomerBookingForManagement;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.stateIndex = 0;
  mocks.session.mockResolvedValue({ supabase: {}, userId: "customer" });
  mocks.booking.mockResolvedValue({ data: booking, error: null });
});

describe("parent booking safeguards", () => {
  it("does not allow a different customer to cancel a booking", async () => {
    mocks.booking.mockResolvedValue({ data: null, error: null });
    expect(await cancelCustomerBooking(id)).toEqual({
      error: "This booking is no longer available to change.",
    });
    expect(mocks.booking).toHaveBeenCalledWith({}, "customer", id);
    expect(mocks.cancel).not.toHaveBeenCalled();
  });

  it("treats a repeated cancellation as successful", async () => {
    mocks.booking.mockResolvedValue({
      data: { ...booking, status: "cancelled" },
      error: null,
    });
    expect(await cancelCustomerBooking(id)).toEqual({ bookingId: id });
    expect(mocks.cancel).not.toHaveBeenCalled();
  });

  it("explains when a visit in progress blocks cancellation", async () => {
    mocks.cancel.mockResolvedValue({
      data: null,
      error: {
        message: "Contact support before cancelling a visit in progress",
      },
    });
    expect(await cancelCustomerBooking(id)).toEqual({
      error: "A visit is in progress. Contact support before cancelling.",
    });
  });

  it("shows visit counts before confirmation and hides parent rescheduling", () => {
    const html = renderToStaticMarkup(
      CustomerBookingControls({
        booking,
        canChange: true,
        occurrenceSummary: {
          booking_id: id,
          planned_count: 1,
          scheduled_count: 2,
          completed_count: 1,
          cancelled_count: 0,
          future_cancellable_count: 3,
        },
      }),
    );
    expect(html).toContain("1 planned");
    expect(html).toContain("2 scheduled");
    expect(html).toContain("3 future visits will be");
    expect(html).toContain("Contact support to change its schedule");
    expect(html).not.toContain(">Reschedule</button>");
  });
});
