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

  it("uses configured launch base prices before scaling the duration", () => {
    const configuredPrices = {
      oneTime: 200,
      weekly: 3_000,
      monthly: 9_000,
    };

    expect(getBookingPricing("one_time", 90, configuredPrices)).toMatchObject({
      originalPrice: 344,
      launchPrice: 300,
    });
    expect(getBookingPricing("weekly", 150, configuredPrices).launchPrice).toBe(
      7_500,
    );
    expect(
      getBookingPricing("monthly", 120, configuredPrices).launchPrice,
    ).toBe(18_000);
  });

  it.each([
    [60, [119, 1_680, 4_799], [229, 2_680, 8_999]],
    [90, [179, 2_520, 7_199], [344, 4_020, 13_499]],
    [105, [208, 2_940, 8_398], [401, 4_690, 15_748]],
    [120, [238, 3_360, 9_598], [458, 5_360, 17_998]],
    [150, [298, 4_200, 11_998], [573, 6_700, 22_498]],
  ])(
    "scales launch and original prices proportionally for %i minutes",
    (durationMinutes, launchPrices, originalPrices) => {
      const frequencies = ["one_time", "weekly", "monthly"] as const;
      const pricing = frequencies.map((frequency) =>
        getBookingPricing(frequency, durationMinutes),
      );

      expect(pricing.map(({ launchPrice }) => launchPrice)).toEqual(
        launchPrices,
      );
      expect(pricing.map(({ originalPrice }) => originalPrice)).toEqual(
        originalPrices,
      );
    },
  );
});
