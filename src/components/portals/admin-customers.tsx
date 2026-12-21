import Link from "next/link";
import { CalendarDays, ClipboardList, UserRound } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const pageSize = 20;

function customerPageHref(search: string, page: number) {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  params.set("page", String(page));
  return `/admin/customers?${params.toString()}`;
}

export async function AdminCustomers({
  admin,
  searchParams,
}: {
  admin: SupabaseClient<Database>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawSearch = Array.isArray(params.q) ? params.q[0] : params.q;
  const search = (rawSearch ?? "").trim().slice(0, 80);
  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const parsedPage = Number.parseInt(rawPage ?? "1", 10);
  const page = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1;
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;

  let query = admin
    .from("customer_profiles")
    .select("user_id, full_name, created_at", { count: "exact" })
    .order("created_at", { ascending: false });
  if (search) query = query.ilike("full_name", pattern);

  const {
    data: customers,
    count,
    error,
  } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  if (error) {
    throw new Error("Unable to load customers.", { cause: error });
  }

  const customerIds = (customers ?? []).map((customer) => customer.user_id);
  const bookingsResult = customerIds.length
    ? await admin
        .from("customer_bookings")
        .select("customer_id")
        .in("customer_id", customerIds)
    : { data: [], error: null };
  if (bookingsResult.error) {
    throw new Error("Unable to load customer booking activity.", {
      cause: bookingsResult.error,
    });
  }

  const bookingCounts = new Map<string, number>();
  for (const booking of bookingsResult.data) {
    bookingCounts.set(
      booking.customer_id,
      (bookingCounts.get(booking.customer_id) ?? 0) + 1,
    );
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <PortalShell kind="admin" section="customers">
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <p className="text-muted-foreground max-w-2xl leading-relaxed">
          Browse customer accounts and see how many bookings each has made.
        </p>
        <p className="bg-muted rounded-full px-4 py-2 text-sm font-bold">
          {totalCount} {totalCount === 1 ? "customer" : "customers"}
        </p>
      </div>

      <form
        method="get"
        className="border-border bg-background mt-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-end"
        aria-label="Search customers"
      >
        <div className="w-full sm:max-w-md">
          <label htmlFor="customer-search" className="text-sm font-bold">
            Search by name
          </label>
          <input
            id="customer-search"
            name="q"
            type="search"
            maxLength={80}
            defaultValue={search}
            placeholder="Enter a customer name"
            className="border-border bg-card mt-2 min-h-11 w-full rounded-xl border px-3"
          />
        </div>
        <button
          type="submit"
          className="bg-primary text-primary-foreground inline-flex min-h-11 items-center justify-center rounded-full px-5 font-bold"
        >
          Search
        </button>
        {search && (
          <Link
            href="/admin/customers"
            className="text-primary inline-flex min-h-11 items-center px-3 font-semibold underline underline-offset-4"
          >
            Clear search
          </Link>
        )}
      </form>

      {!customers?.length ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">
            {search ? "No customers found" : "No customers yet"}
          </p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            {search
              ? "Try another name or clear the search."
              : "Customer accounts will appear here after customers sign up."}
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {customers.map((customer) => {
            const bookingCount = bookingCounts.get(customer.user_id) ?? 0;
            return (
              <li key={customer.user_id}>
                <article className="border-border bg-background flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="bg-sage-soft text-primary grid size-11 shrink-0 place-items-center rounded-full">
                      <UserRound size={20} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-semibold break-words">
                        {customer.full_name}
                      </h2>
                      <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-sm">
                        <CalendarDays size={15} aria-hidden="true" />
                        Joined{" "}
                        {new Intl.DateTimeFormat("en-IN", {
                          dateStyle: "medium",
                          timeZone: "Asia/Kolkata",
                        }).format(new Date(customer.created_at))}
                      </p>
                    </div>
                  </div>
                  <p className="text-muted-foreground inline-flex items-center gap-2 text-sm font-semibold">
                    <ClipboardList size={16} aria-hidden="true" />
                    {bookingCount} {bookingCount === 1 ? "booking" : "bookings"}
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Customer result pages"
          className="mt-6 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="text-muted-foreground text-sm">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link
                href={customerPageHref(search, page - 1)}
                className="border-border inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
              >
                Previous
              </Link>
            ) : (
              <span className="border-border text-muted-foreground inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold opacity-60">
                Previous
              </span>
            )}
            {page < totalPages ? (
              <Link
                href={customerPageHref(search, page + 1)}
                className="border-border inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
              >
                Next
              </Link>
            ) : (
              <span className="border-border text-muted-foreground inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold opacity-60">
                Next
              </span>
            )}
          </div>
        </nav>
      )}
    </PortalShell>
  );
}
