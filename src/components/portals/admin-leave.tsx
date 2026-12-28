import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AdminLeaveDecision } from "@/components/portals/admin-leave-decision";
import { leaveWhen } from "@/lib/leave";
import { loadLeavePages } from "@/lib/database/leave";
import { PortalShell } from "@/components/portals/portal-shell";
import { WorkforceOfflineNotice } from "@/components/portals/workforce-offline-notice";
import type { Database } from "@/types/database";

export async function AdminLeave({
  admin,
}: {
  admin: SupabaseClient<Database>;
}) {
  const [requests, cooks, conflicts] = await Promise.all([
    loadLeavePages(
      (from, to) =>
        admin
          .from("cook_leave_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      "leave requests",
    ),
    loadLeavePages(
      (from, to) =>
        admin
          .from("cook_profiles")
          .select("id, display_name")
          .order("id")
          .range(from, to),
      "cooks",
    ),
    loadLeavePages(
      (from, to) =>
        admin
          .rpc("admin_leave_conflicts")
          .order("leave_id")
          .order("booking_id")
          .range(from, to),
      "leave conflicts",
    ),
  ]);
  return (
    <PortalShell kind="admin" section="leave">
      <section className="rg-card mt-6 space-y-4 p-5 sm:p-7">
        <h2 className="font-serif text-2xl">Leave requests</h2>
        <p className="text-muted-foreground text-sm">
          Approving leave does not cancel confirmed bookings. Resolve any
          flagged conflicts with the customer and cook.
        </p>
        <WorkforceOfflineNotice />
        {requests.length === 0 && <p>No leave requests have been submitted.</p>}
        {requests.map((request) => {
          const affected = conflicts.filter(
            (conflict) => conflict.leave_id === request.id,
          );
          return (
            <article
              key={request.id}
              className="border-border bg-background rounded-xl border p-4"
            >
              <h3 className="font-bold">
                {cooks.find((cook) => cook.id === request.cook_id)
                  ?.display_name ?? request.cook_id}
              </h3>
              <p className="text-sm">{leaveWhen(request)}</p>
              <p className="text-sm">Status: {request.status}</p>
              <p className="mt-2 text-sm break-words">
                Reason: {request.reason}
              </p>
              {request.reviewed_at && (
                <p className="text-sm">
                  Reviewed by {request.reviewed_by} on{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(request.reviewed_at))}
                  {request.review_note ? ` — ${request.review_note}` : ""}
                </p>
              )}
              {affected.length > 0 && (
                <div
                  role="status"
                  className="bg-sun-soft mt-3 rounded-xl p-3 text-sm"
                >
                  <p className="font-bold">
                    Confirmed booking conflict — admin action needed
                  </p>
                  <ul className="break-all">
                    {affected.map((item) => (
                      <li key={item.booking_id}>{item.booking_id}</li>
                    ))}
                  </ul>
                  <Link
                    href="/admin/bookings"
                    className="inline-flex min-h-11 items-center underline"
                  >
                    Review bookings
                  </Link>
                </div>
              )}
              {request.status === "pending" && (
                <AdminLeaveDecision id={request.id} />
              )}
            </article>
          );
        })}
      </section>
    </PortalShell>
  );
}
