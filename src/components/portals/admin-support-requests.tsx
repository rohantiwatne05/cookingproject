import { AdminSupportRequestForm } from "@/components/portals/admin-support-request-form";
import { PortalShell } from "@/components/portals/portal-shell";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const labels: Record<string, string> = {
  schedule: "Schedule",
  address: "Address",
  payment: "Earnings",
  replacement: "Replacement",
  safety: "Safety",
  other: "Other",
};

export async function AdminSupportRequests({
  admin,
}: {
  admin: SupabaseClient<Database>;
}) {
  const [requestsResult, applicationsResult] = await Promise.all([
    admin
      .from("cook_support_requests")
      .select(
        "id, cook_id, booking_id, category, message, status, admin_note, created_at",
      )
      .order("created_at", { ascending: false }),
    admin.from("cook_applications").select("user_id, full_name"),
  ]);
  if (requestsResult.error) {
    throw new Error("Unable to load cook support requests.", {
      cause: requestsResult.error,
    });
  }
  if (applicationsResult.error) {
    throw new Error("Unable to load cook names.", {
      cause: applicationsResult.error,
    });
  }

  const names = new Map(
    (applicationsResult.data ?? []).map((item) => [
      item.user_id,
      item.full_name,
    ]),
  );
  const openCount =
    requestsResult.data?.filter((request) => request.status !== "resolved")
      .length ?? 0;

  return (
    <PortalShell kind="admin" section="support-requests">
      <p className="text-muted-foreground mt-8 leading-relaxed">
        Review cook support and booking issue requests. Notes are visible in the
        cook portal after saving.
      </p>
      <p className="bg-muted mt-4 inline-flex rounded-full px-4 py-2 text-sm font-bold">
        {openCount} open
      </p>
      {(requestsResult.data ?? []).length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">No cook support requests</p>
        </div>
      ) : (
        <ol className="mt-8 space-y-4">
          {(requestsResult.data ?? []).map((request) => (
            <li key={request.id}>
              <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-accent text-xs font-bold uppercase">
                      {labels[request.category] ?? request.category}
                    </p>
                    <h2 className="mt-1 font-serif text-2xl">
                      {names.get(request.cook_id) ?? "Cook"}
                    </h2>
                  </div>
                  <span className="bg-muted rounded-full px-3 py-1.5 text-xs font-bold capitalize">
                    {request.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="text-muted-foreground mt-4 text-sm leading-relaxed">
                  {request.message}
                </p>
                <AdminSupportRequestForm request={request} />
              </article>
            </li>
          ))}
        </ol>
      )}
    </PortalShell>
  );
}
