import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { ServiceBasePrices } from "@/lib/pricing";

export const servicePriceSettings = {
  oneTime: {
    key: "service_price_one_time_60_minutes",
    description:
      "Launch base price for a one-time 60-minute home-cooking visit",
  },
  weekly: {
    key: "service_price_weekly_60_minutes",
    description: "Launch base price for a weekly 60-minute home-cooking visit",
  },
  monthly: {
    key: "service_price_monthly_60_minutes",
    description: "Launch base price for a monthly 60-minute home-cooking visit",
  },
} as const;

const MAX_SERVICE_BASE_PRICE = 1_000_000;

export async function getServiceBasePrices(
  admin = createAdminClient(),
): Promise<ServiceBasePrices> {
  const { data, error } = await admin
    .from("platform_settings")
    .select("key, numeric_value")
    .in(
      "key",
      Object.values(servicePriceSettings).map(({ key }) => key),
    );

  if (error) {
    throw new Error("Unable to load service base prices.", { cause: error });
  }

  const values = new Map(
    data.map(({ key, numeric_value }) => [key, Number(numeric_value)]),
  );

  function readPrice(key: string) {
    const price = values.get(key);
    if (
      price === undefined ||
      !Number.isSafeInteger(price) ||
      price < 1 ||
      price > MAX_SERVICE_BASE_PRICE
    ) {
      throw new Error(`The service base price setting "${key}" is invalid.`);
    }

    return price;
  }

  return {
    oneTime: readPrice(servicePriceSettings.oneTime.key),
    weekly: readPrice(servicePriceSettings.weekly.key),
    monthly: readPrice(servicePriceSettings.monthly.key),
  };
}
