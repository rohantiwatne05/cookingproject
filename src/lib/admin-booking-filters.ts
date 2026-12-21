export type AdminBookingStatus = "all" | "confirmed" | "cancelled";

export type AdminBookingFilters = {
  search: string;
  status: AdminBookingStatus;
  from: string;
  to: string;
  page: number;
};

export function hasInvalidAdminBookingDateRange(
  filters: Pick<AdminBookingFilters, "from" | "to">,
) {
  return Boolean(filters.from && filters.to && filters.from > filters.to);
}

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function validDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : "";
}

export function parseAdminBookingFilters(
  params: SearchParams,
): AdminBookingFilters {
  const rawPage = Number.parseInt(firstValue(params.page) ?? "1", 10);
  const rawStatus = firstValue(params.status);
  const status: AdminBookingStatus =
    rawStatus === "confirmed" || rawStatus === "cancelled" ? rawStatus : "all";

  return {
    search: (firstValue(params.q) ?? "").trim().slice(0, 80),
    status,
    from: validDate(firstValue(params.from)),
    to: validDate(firstValue(params.to)),
    page: Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1,
  };
}

export function adminBookingsHref(
  filters: AdminBookingFilters,
  page: number,
  section: "bookings" | "subscriptions" = "bookings",
) {
  const params = new URLSearchParams();
  if (filters.search) params.set("q", filters.search);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  params.set("page", String(page));

  return `/admin/${section}?${params.toString()}`;
}
