import { describe, expect, it } from "vitest";
import {
  formatIndianRupees,
  getBookingPricing,
  servicePricing,
} from "@/lib/pricing";

describe("service pricing", () => {
  it("uses the finalized launch prices", () => {
    expect(servicePricing.oneTime).toMatchObject({
      originalPrice: 229,
      launchPrice: 119,
    });
    expect(servicePricing.weekly).toMatchObject({
      originalPrice: 2680,
      launchPrice: 1680,
    });
    expect(servicePricing.monthly).toMatchObject({
      originalPrice: 8999,
      launchPrice: 4799,
    });
  });

  it("formats rupees and selects the booking schedule price", () => {
    expect(formatIndianRupees(4799)).toBe("₹4,799");
    expect(getBookingPricing("one_time").launchPrice).toBe(119);
    expect(getBookingPricing("weekly").launchPrice).toBe(1680);
    expect(getBookingPricing("monthly").launchPrice).toBe(4799);
  });
});
