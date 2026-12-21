export const servicePricing = {
  oneTime: {
    name: "One-time visit",
    description: "A single home-cooking visit at your preferred time.",
    originalPrice: 229,
    launchPrice: 119,
  },
  weekly: {
    name: "Weekly visit",
    description: "A recurring weekly cooking arrangement.",
    originalPrice: 2_680,
    launchPrice: 1_680,
  },
  monthly: {
    name: "Monthly plan",
    description: "Regular home-cooking support for the month.",
    originalPrice: 8_999,
    launchPrice: 4_799,
  },
} as const;

export type ServicePricingPlan =
  (typeof servicePricing)[keyof typeof servicePricing];

export function formatIndianRupees(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getBookingPricing(
  frequency: "one_time" | "weekly" | "monthly",
) {
  if (frequency === "one_time") return servicePricing.oneTime;
  return frequency === "monthly"
    ? servicePricing.monthly
    : servicePricing.weekly;
}
