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
        Review individual visit status and actual times alongside legacy history.
      </p>
      <CompletedVisitHistory
        visits={result.data ?? []}
        showCustomer
        heading="Visit history"
        description="Individual visits and legacy records remain separate. Possible historical overlaps require review."
        emptyMessage="Visit history will appear here."
        basePath="/admin/completed-visits"
        page={page}
        totalPages={totalPages}
      />
    </PortalShell>
  );
}
