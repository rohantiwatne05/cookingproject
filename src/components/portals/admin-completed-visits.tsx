import { PortalShell } from "@/components/portals/portal-shell";
import { CompletedVisitHistory } from "@/components/portals/completed-visit-history";
import { listAdminCompletedVisitsPage } from "@/lib/database/completed-visits";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

const PAGE_SIZE = 20;

function pageNumber(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export async function AdminCompletedVisits({
  admin,
  searchParams,
}: {
  admin: SupabaseClient<Database>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  let page = pageNumber(params.page);
  let result = await listAdminCompletedVisitsPage(admin, page, PAGE_SIZE);

  if (result.error) {
    throw new Error("Unable to load completed visits.", {
      cause: result.error,
    });
  }

  const totalPages = Math.max(1, Math.ceil((result.count ?? 0) / PAGE_SIZE));
  if (page > totalPages) {
    page = totalPages;
    result = await listAdminCompletedVisitsPage(admin, page, PAGE_SIZE);
    if (result.error) {
      throw new Error("Unable to load completed visits.", {
        cause: result.error,
      });
    }
  }

  return (
    <PortalShell kind="admin" section="completed-visits">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        View customer visits verified by their assigned cooks, including start
        and finish times.
      </p>
      <CompletedVisitHistory
        visits={result.data ?? []}
        showCustomer
        description="Only visits verified with both customer codes are listed."
        emptyMessage="Verified completed visits will appear here after a cook confirms the customer’s finish code."
        basePath="/admin/completed-visits"
        page={page}
        totalPages={totalPages}
      />
    </PortalShell>
  );
}
