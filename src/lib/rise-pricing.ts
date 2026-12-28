export const risePlans = [
  { id: "one_time", label: "One-time", key: "rise_rate_one_time" },
  {
    id: "weekly_once",
    label: "Weekly, once daily",
    key: "rise_rate_weekly_once",
  },
  {
    id: "weekly_twice",
    label: "Weekly, twice daily",
    key: "rise_rate_weekly_twice",
  },
  {
    id: "monthly_once",
    label: "Monthly, once daily",
    key: "rise_rate_monthly_once",
  },
  {
    id: "monthly_twice",
    label: "Monthly, twice daily",
    key: "rise_rate_monthly_twice",
  },
] as const;

export type RisePlan = (typeof risePlans)[number]["id"];
export type RiseHourlyRates = Record<RisePlan, number | null>;
