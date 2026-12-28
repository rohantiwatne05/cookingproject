import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BookingReviewSummary } from "@/components/portals/booking-review-summary";
import { CompletedVisitHistory } from "@/components/portals/completed-visit-history";
import type { CustomerAddress } from "@/lib/database/customer-addresses";

const address: CustomerAddress = {
  id: "address",
  user_id: "customer",
  label: "Home",
  address_line_1: "Example road",
  address_line_2: null,
  landmark: null,
  city: "Pune",
  state: "Maharashtra",
  postal_code: "411014",
  service_area_id: null,
  is_default: true,
  created_at: "2026-01-01T00:00:00Z",
};

function renderReview(frequency: "one_time" | "monthly") {
  return renderToStaticMarkup(
    createElement(BookingReviewSummary, {
      address,
      frequency,
      serviceDate: "2026-12-30",
      subscriptionStartDate: "2026-12-30",
      weeklySchedule: null,
      firstRecurringVisitDate: "2026-12-30",
      startTime: "09:00",
      endTime: "10:00",
      partySize: 1,
      durationMinutes: 60,
      menuItems: [],
      cookName: null,
      autoAssigned: true,
      pricing: {
        name: "Service",
        description: "",
        originalPrice: 229,
        launchPrice: 119,
      },
      isPending: false,
      onConfirm: vi.fn(),
      onEdit: vi.fn(),
    }),
  );
}

describe("booking price review", () => {
  it("labels the current price as an unsaved estimate without an unconfigured discount", () => {
    const html = renderReview("one_time");
    expect(html).toContain("Estimated service price");
    expect(html).toContain("₹119");
    expect(html).not.toContain("₹229");
    expect(html).toContain("This estimate is not saved with your booking");
    expect(html).toContain("Taxes and fees are not included");
    expect(html).toContain("Groceries are provided by you");
  });

  it("does not present the existing monthly visit as a daily package", () => {
    expect(renderReview("monthly")).toContain(
      "This is one visit per month, not a 26- or 52-visit package.",
    );
  });

  it("renders the server quote and duration adjustment before confirmation", () => {
    const html = renderToStaticMarkup(
      createElement(BookingReviewSummary, {
        address,
        frequency: "one_time",
        serviceDate: "2026-12-30",
        subscriptionStartDate: "",
        weeklySchedule: null,
        firstRecurringVisitDate: null,
        startTime: "09:00",
        endTime: "10:30",
        partySize: 3,
        durationMinutes: 90,
        menuItems: [],
        cookName: null,
        autoAssigned: true,
        pricing: {
          name: "Service",
          description: "",
          originalPrice: 229,
          launchPrice: 119,
        },
        reviewedQuote: {
          pricing_key: "service_price_one_time_60_minutes",
          pricing_updated_at: "2026-01-01T00:00:00Z",
          base_price: 119,
          per_visit_price: 179,
          visit_count: 1,
          total: 179,
        },
        isPending: false,
        onConfirm: vi.fn(),
        onEdit: vi.fn(),
      }),
    );
    expect(html).toContain("₹119");
    expect(html).toContain("₹60");
    expect(html).toContain("₹179");
    expect(html).toContain("checked again and saved");
    expect(html).not.toContain("This estimate is not saved");
  });

  it("shows a saved price for a completed visit without inventing historical prices", () => {
    const visit = {
      id: "visit",
      serviceDate: "2026-12-30",
      startedAt: "2026-12-30T03:30:00Z",
      completedAt: "2026-12-30T04:30:00Z",
      cookName: "Cook",
      customerName: null,
      menuItems: [],
    };
    const saved = renderToStaticMarkup(
      createElement(CompletedVisitHistory, {
        visits: [{ ...visit, quotedPrice: 119 }],
      }),
    );
    const historical = renderToStaticMarkup(
      createElement(CompletedVisitHistory, {
        visits: [{ ...visit, quotedPrice: null }],
      }),
    );
    expect(saved).toContain("Confirmed service price: ₹119");
    expect(historical).toContain("No confirmed service price was saved");
  });
});
