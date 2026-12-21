import { PortalShell } from "@/components/portals/portal-shell";
import { CookSupportForm } from "@/components/portals/cook-support-requests";
import { requireCookSession } from "@/lib/supabase/cook-session";

const categoryLabels: Record<string, string> = {
  schedule: "Schedule",
  address: "Address",
  payment: "Earnings",
  replacement: "Replacement",
  safety: "Safety",
  other: "Other",
};

export async function CookBookingSupport() {
  const { supabase, userId } = await requireCookSession();
  const [bookingsResult, requestsResult] = await Promise.all([
    supabase
      .from("customer_bookings")
      .select(
        "id, service_date, start_time, schedule_type, recurrence_frequency",
      )
      .eq("cook_id", userId)
      .eq("status", "confirmed")
      .order("created_at", { ascending: false }),
    supabase
      .from("cook_support_requests")
      .select("id, category, message, status, admin_note, created_at")
      .eq("cook_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  if (bookingsResult.error) {
    throw new Error("Unable to load assigned bookings.", {
      cause: bookingsResult.error,
    });
  }
  if (requestsResult.error) {
    throw new Error("Unable to load your support requests.", {
      cause: requestsResult.error,
    });
  }

  return (
    <PortalShell kind="cook" section="booking-requests">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        Bookings are automatically confirmed when assigned. Use this section to
        request help with a confirmed visit.
      </p>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_0.85fr]">
        <CookSupportForm bookings={bookingsResult.data ?? []} />
        <section className="mt-8" aria-labelledby="support-history-heading">
          <h2 id="support-history-heading" className="font-serif text-2xl">
            Your requests
          </h2>
          {(requestsResult.data ?? []).length === 0 ? (
            <div className="border-border bg-background mt-4 rounded-2xl border border-dashed p-6">
              <p className="font-semibold">No support requests</p>
              <p className="text-muted-foreground mt-2 text-sm">
                New requests and admin replies will appear here.
              </p>
            </div>
          ) : (
            <ol className="mt-4 space-y-3">
              {(requestsResult.data ?? []).map((request) => (
                <li key={request.id}>
                  <article className="border-border bg-background rounded-2xl border p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-primary text-xs font-bold uppercase">
                        {categoryLabels[request.category] ?? request.category}
                      </p>
                      <span className="bg-muted rounded-full px-3 py-1 text-xs font-bold capitalize">
                        {request.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed">
                      {request.message}
                    </p>
                    {request.admin_note && (
                      <p className="border-border text-muted-foreground mt-4 border-t pt-3 text-sm leading-relaxed">
                        <span className="text-foreground font-semibold">
                          RasoiGo:
                        </span>{" "}
                        {request.admin_note}
                      </p>
                    )}
                  </article>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </PortalShell>
  );
}
