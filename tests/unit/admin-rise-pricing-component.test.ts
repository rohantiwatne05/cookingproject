import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/admin-pricing", () => ({
  updateRiseHourlyRate: vi.fn(),
}));

import { AdminRisePricing } from "@/components/portals/admin-rise-pricing";

describe("AdminRisePricing", () => {
  it("shows saved rates and clearly marks plans without a rate", () => {
    const html = renderToStaticMarkup(
      createElement(AdminRisePricing, {
        rates: {
          one_time: 250,
          weekly_once: null,
          weekly_twice: null,
          monthly_once: null,
          monthly_twice: null,
        },
      }),
    );

    expect(html).toMatch(/id="rise-rate-one_time"[^>]*value="250"/);
    expect(html).toContain("Rate not set");
    expect(html).toContain("RISE booking is not active yet");
  });
});
