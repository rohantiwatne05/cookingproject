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
  userId,
  searchParams,
}: {
  supabase: SupabaseClient<Database>;
  userId: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  let page = pageNumber(params.page);
  let result = await listCookCompletedVisitsPage(
    supabase,
    userId,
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
      userId,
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
        Review every visit completed with the customer’s finish code.
      </p>
      <CompletedVisitHistory
        visits={result.data ?? []}
        description="Every visit is saved after you verify the customer’s finish code."
        emptyMessage="Once you verify a finish code, that visit will be saved here."
        basePath="/cook/completed-visits"
        page={page}
        totalPages={totalPages}
      />
    </PortalShell>
  );
}
