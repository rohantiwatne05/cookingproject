import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCustomerSession: vi.fn(),
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/customer-session", () => ({
  requireCustomerSession: mocks.requireCustomerSession,
}));

import { confirmBookingPlace } from "@/app/actions/booking-place";
import { isPlaceConfirmationCurrent } from "@/lib/google-maps-browser";

const bookingId = "f8000000-0000-4000-8000-000000000005";
const address = "1 Place Street, Pune, Maharashtra, 411001";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireCustomerSession.mockResolvedValue({
    supabase: { rpc: mocks.rpc },
  });
  mocks.rpc.mockResolvedValue({ error: null });
});

describe("booking location confirmation", () => {
  it("saves only the selected place ID through the authenticated client", async () => {
    expect(await confirmBookingPlace(bookingId, "place-1", address)).toEqual({
      error: null,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("confirm_customer_booking_place", {
      p_booking_id: bookingId,
      p_place_id: "place-1",
      p_expected_address: address,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/cook/schedule");
  });

  it("rejects invalid input and surfaces database failures", async () => {
    expect(
      (await confirmBookingPlace(bookingId, " ", address)).error,
    ).toBeTruthy();
    expect(mocks.rpc).not.toHaveBeenCalled();
    mocks.rpc.mockResolvedValue({ error: { message: "unavailable" } });
    expect(
      (await confirmBookingPlace(bookingId, "place-1", address)).error,
    ).toBeTruthy();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("requires reconfirmation at 30 days and rejects invalid timestamps", () => {
    const now = Date.parse("2030-02-01T00:00:00Z");
    const limit = 30 * 24 * 60 * 60 * 1000;
    expect(
      isPlaceConfirmationCurrent(new Date(now - limit + 1).toISOString(), now),
    ).toBe(true);
    expect(
      isPlaceConfirmationCurrent(new Date(now - limit).toISOString(), now),
    ).toBe(false);
    expect(
      isPlaceConfirmationCurrent(new Date(now + 1).toISOString(), now),
    ).toBe(false);
    expect(isPlaceConfirmationCurrent("invalid", now)).toBe(false);
  });
});
