export type ServiceBasePrices = {
  oneTime: number;
  weekly: number;
  monthly: number;
};

export const defaultServiceBasePrices: ServiceBasePrices = {
  oneTime: 119,
  weekly: 1_680,
  monthly: 4_799,
};

export const servicePricing = {
  oneTime: {
    name: "One-time visit",
    description: "A single home-cooking visit at your preferred time.",
    originalPrice: 229,
    launchPrice: defaultServiceBasePrices.oneTime,
  },
  weekly: {
    name: "Weekly visit",
    description: "A recurring weekly cooking arrangement.",
    originalPrice: 2_680,
    launchPrice: defaultServiceBasePrices.weekly,
  },
  monthly: {
    name: "Monthly plan",
    description: "Regular home-cooking support for the month.",
    originalPrice: 8_999,
    launchPrice: defaultServiceBasePrices.monthly,
  },
};

export type ServicePricingPlan = {
  name: string;
  description: string;
  originalPrice: number;
  launchPrice: number;
};

export type ServicePricingCatalog = Record<
  keyof ServiceBasePrices,
  ServicePricingPlan
>;

export function getServicePricingCatalog(
  basePrices: ServiceBasePrices = defaultServiceBasePrices,
): ServicePricingCatalog {
  return {
    oneTime: { ...servicePricing.oneTime, launchPrice: basePrices.oneTime },
    weekly: { ...servicePricing.weekly, launchPrice: basePrices.weekly },
    monthly: { ...servicePricing.monthly, launchPrice: basePrices.monthly },
  };
}

export function formatIndianRupees(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getBookingPricing(
  frequency: "one_time" | "weekly" | "monthly",
  durationMinutes = 60,
  basePrices: ServiceBasePrices = defaultServiceBasePrices,
): ServicePricingPlan {
  const servicePlans = getServicePricingCatalog(basePrices);
  const pricing =
    frequency === "one_time"
      ? servicePlans.oneTime
      : frequency === "monthly"
        ? servicePlans.monthly
        : servicePlans.weekly;

  const durationMultiplier = durationMinutes / 60;
  return {
    ...pricing,
    originalPrice: Math.round(pricing.originalPrice * durationMultiplier),
    launchPrice: Math.round(pricing.launchPrice * durationMultiplier),
  };
}
