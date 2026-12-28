import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireCookSession: vi.fn(),
  createAdminClient: vi.fn(),
  getServiceBasePrices: vi.fn(),
}));

vi.mock("@/lib/supabase/cook-session", () => ({
  requireCookSession: mocks.requireCookSession,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));
vi.mock("@/lib/service-pricing-settings", () => ({
  getServiceBasePrices: mocks.getServiceBasePrices,
}));
vi.mock("@/components/portals/portal-shell", () => ({
  PortalShell: ({ children }: { children: React.ReactNode }) => children,
}));

import { CookEarnings } from "@/components/portals/cook-earnings";

describe("cook payout history", () => {
  it("displays the independently recorded payout without recalculating it", async () => {
    const payout = {
      id: "payout-1",
      amount: 1234,
      period_label: "January",
      reference_note: "Previously recorded",
      paid_at: "2030-01-06T00:00:00Z",
    };
    const order = vi.fn().mockResolvedValue({ data: [payout], error: null });
    const supabase = {
      rpc: vi.fn((name: string) => {
        if (name === "cook_occurrence_backed_bookings") {
          return Promise.resolve({ data: [], error: null });
        }
        if (name === "my_occurrence_earnings_review") {
          return {
            eq: () => ({
              order: () => ({
                order: () => ({
                  range: () => Promise.resolve({ data: [], count: 0, error: null }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected RPC: ${name}`);
      }),
      from: vi.fn((table: string) => {
        if (table === "customer_bookings") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [], error: null }),
            }),
          };
        }
        if (table === "cook_payouts") {
          return { select: () => ({ eq: () => ({ order }) }) };
        }
        if (table === "booking_occurrence_assignments") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    };
    const admin = {
      from: vi.fn((table: string) => ({
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({
                data:
                  table === "platform_settings"
                    ? { numeric_value: 65 }
                    : { verified_visits_from: "2030-01-01T00:00:00Z" },
                error: null,
              }),
          }),
        }),
      })),
    };
    mocks.requireCookSession.mockResolvedValue({ supabase, userId: "cook-1" });
    mocks.createAdminClient.mockReturnValue(admin);
    mocks.getServiceBasePrices.mockResolvedValue({
      oneTime: 180,
      weekly: 2000,
      monthly: 5000,
    });

    const html = renderToStaticMarkup(await CookEarnings());

    expect(html).toContain("January");
    expect(html).toContain("Previously recorded");
    expect(html).toContain("₹1,234");
    expect(payout.amount).toBe(1234);
    expect(supabase.from.mock.calls.map(([table]) => table)).toEqual([
      "customer_bookings",
      "cook_payouts",
      "booking_occurrence_assignments",
    ]);
  });
});
