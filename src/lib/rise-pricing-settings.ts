import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { risePlans, type RiseHourlyRates } from "@/lib/rise-pricing";
import type { Database } from "@/types/database";

export async function getRiseHourlyRates(
  admin: SupabaseClient<Database>,
): Promise<RiseHourlyRates> {
  const { data, error } = await admin
    .from("platform_settings")
    .select("key, numeric_value")
    .in(
      "key",
      risePlans.map((plan) => plan.key),
    );

  if (error) {
    throw new Error("Unable to load RISE hourly rates.", { cause: error });
  }

  const byKey = new Map(
    data.map(({ key, numeric_value }) => [key, Number(numeric_value)]),
  );
  const rates: RiseHourlyRates = {
    one_time: null,
    weekly_once: null,
    weekly_twice: null,
    monthly_once: null,
    monthly_twice: null,
  };
  for (const plan of risePlans) {
    const rate = byKey.get(plan.key);
    if (rate === undefined) continue;
    if (!Number.isSafeInteger(rate) || rate < 1 || rate > 1_000_000) {
      throw new Error(`The RISE hourly rate for "${plan.id}" is invalid.`);
    }
    rates[plan.id] = rate;
  }

  return rates;
}
