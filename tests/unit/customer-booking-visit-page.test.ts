import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  bookings: vi.fn(),
  addresses: vi.fn(),
  started: vi.fn(),
  completed: vi.fn(),
  finishCode: vi.fn(),
  ensure: vi.fn(),
  destinations: vi.fn(),
}));

vi.mock("@/lib/supabase/customer-session", () => ({
  requireCustomerSession: vi.fn().mockResolvedValue({
    supabase: {},
    userId: "customer",
  }),
}));
vi.mock("@/lib/database/customer-bookings", () => ({
  listCustomerBookings: mocks.bookings,
}));
vi.mock("@/lib/database/customer-addresses", () => ({
  listCustomerAddresses: mocks.addresses,
}));
vi.mock("@/lib/database/booking-visits", () => ({
  listCustomerStartedVisits: mocks.started,
  listCustomerCompletedVisits: mocks.completed,
  getStartedVisitFinishCode: mocks.finishCode,
  ensureCustomerBookingVisit: mocks.ensure,
}));
vi.mock("@/lib/database/booking-destinations", () => ({
  listBookingDestinations: mocks.destinations,
}));
vi.mock("@/components/portals/portal-shell", async () => {
  const { createElement } = await import("react");
  return {
    PortalShell: ({ children }: { children: React.ReactNode }) =>
      createElement("main", null, children),
  };
});
vi.mock("@/components/portals/customer-booking-controls", () => ({
  CustomerBookingControls: () => null,
}));
vi.mock("@/components/portals/completed-visit-history", () => ({
  CompletedVisitHistory: () => null,
}));

import CustomerBookingsPage from "@/app/(customer)/customer/bookings/page";

const booking = {
  id: "booking",
  customer_id: "customer",
  address_id: "address",
  cook_id: "cook",
  cook_name: "Test Cook",
  cuisine: null,
  party_size: null,
  schedule_type: "one_time",
  recurrence_frequency: null,
  service_date: "2029-12-31",
  subscription_start_date: null,
  weekdays: null,
  start_time: "09:00:00",
  end_time: "10:00:00",
  assignment_mode: "choose",
  selected_items: [],
  status: "confirmed",
  created_at: "2029-12-01T00:00:00Z",
};
const visit = {
  id: "visit",
  booking_id: "booking",
  service_date: "2029-12-31",
  started_at: "2029-12-31T03:30:00Z",
  completed_at: null,
  created_at: "2029-12-01T00:00:00Z",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-01-02T12:00:00Z"));
  vi.clearAllMocks();
  mocks.bookings.mockResolvedValue({ data: [booking], error: null });
  mocks.addresses.mockResolvedValue({ data: [], error: null });
  mocks.destinations.mockResolvedValue({ data: [], error: null });
  mocks.started.mockResolvedValue({ data: [visit], error: null });
  mocks.completed.mockResolvedValue({ data: [], error: null });
  mocks.finishCode.mockResolvedValue({ data: "345678", error: null });
});

afterEach(() => vi.useRealTimers());

async function pageHtml(view?: string) {
  const page = await CustomerBookingsPage({
    searchParams: Promise.resolve(view ? { view } : {}),
  });
  return renderToStaticMarkup(page);
}

describe("customer started visits", () => {
  it("shows a late finish code in active bookings, not as past history", async () => {
    const active = await pageHtml();
    expect(active).toContain("Visits in progress");
    expect(active).toContain("345678");
    expect(active).not.toContain("No active bookings");
    expect(mocks.finishCode).toHaveBeenCalledWith({}, "visit");

    const history = await pageHtml("history");
    expect(history).not.toContain("Past scheduled visit");
    expect(history).not.toContain("345678");
  });

  it("keeps an overdue recurring finish code separate from the next visit", async () => {
    mocks.bookings.mockResolvedValue({
      data: [
        {
          ...booking,
          schedule_type: "recurring",
          recurrence_frequency: "weekly",
          service_date: null,
          subscription_start_date: "2029-12-25",
          weekdays: [2],
        },
      ],
      error: null,
    });
    mocks.ensure.mockResolvedValue({
      data: [{ start_otp: "111111", end_otp: "222222", completed_at: null }],
      error: null,
    });
    const html = await pageHtml();
    expect(html).toContain("345678");
    expect(html).toContain("222222");
    expect(mocks.ensure).toHaveBeenCalledWith({}, "booking", "2030-01-08");
  });

  it("offers a retry instead of hiding a finish-code error", async () => {
    mocks.finishCode.mockResolvedValue({
      data: null,
      error: new Error("offline"),
    });
    const html = await pageHtml();
    expect(html).toContain("We could not load the finish code");
    expect(html).toContain("Refresh codes");
  });
});
