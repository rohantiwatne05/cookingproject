import { PortalShell } from "@/components/portals/portal-shell";
import { CompletedVisitHistory } from "@/components/portals/completed-visit-history";
import { listCookCompletedVisitsPage } from "@/lib/database/completed-visits";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

const PAGE_SIZE = 20;

function pageNumber(value: string | string[] | undefined) {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export async function CookCompletedVisits({
  supabase,
  searchParams,
}: {
  supabase: SupabaseClient<Database>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  let page = pageNumber(params.page);
  let result = await listCookCompletedVisitsPage(
    supabase,
    page,
    PAGE_SIZE,
  );

  if (result.error) {
    throw new Error("Unable to load completed visits.", {
      cause: result.error,
    });
  }

  const totalPages = Math.max(1, Math.ceil((result.count ?? 0) / PAGE_SIZE));
  if (page > totalPages) {
    page = totalPages;
    result = await listCookCompletedVisitsPage(
      supabase,
      page,
      PAGE_SIZE,
    );
    if (result.error) {
      throw new Error("Unable to load completed visits.", {
        cause: result.error,
      });
    }
  }

  return (
    <PortalShell kind="cook" section="completed-visits">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        Review your individual visits and earlier completed visits.
      </p>
      <CompletedVisitHistory
        visits={result.data ?? []}
        heading="Visit history"
        description="Individual visits show their current status and actual times. Earlier legacy visits remain separate."
        emptyMessage="Your visit history will appear here."
        basePath="/cook/completed-visits"
        page={page}
        totalPages={totalPages}
      />
    </PortalShell>
  );
}
