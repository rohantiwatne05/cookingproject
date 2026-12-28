import Link from "next/link";
import { MapPin } from "lucide-react";
import { PortalShell } from "@/components/portals/portal-shell";
import { AdminTravelTimes } from "@/components/portals/admin-travel-times";
import {
  groupActiveCooksByPostalCode,
  listActiveCooks,
} from "@/lib/database/cook-directory";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

async function loadTravelTimes(admin: SupabaseClient<Database>) {
  const routes: Database["public"]["Tables"]["locality_travel_times"]["Row"][] =
    [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await admin
      .from("locality_travel_times")
      .select("*")
      .order("from_service_area_id")
      .order("to_service_area_id")
      .range(from, from + 499);
    if (error || !data) {
      throw new Error("Unable to load travel times.", { cause: error });
    }
    routes.push(...data);
    if (data.length < 500) return routes;
  }
}

export async function AdminServiceAreas({
  admin,
}: {
  admin: SupabaseClient<Database>;
}) {
  const [areasResult, cooksResult, routes] = await Promise.all([
    admin
      .from("service_areas")
      .select("id, name, city, state, postal_codes, is_active, created_at")
      .order("name"),
    listActiveCooks(admin),
    loadTravelTimes(admin),
  ]);
  if (areasResult.error) {
    throw new Error("Unable to load service areas.", {
      cause: areasResult.error,
    });
  }
  if (cooksResult.error) {
    throw new Error("Unable to load cook coverage.", {
      cause: cooksResult.error,
    });
  }

  const readinessByPostalCode = new Map(
    groupActiveCooksByPostalCode(cooksResult.data ?? []).map((group) => [
      group.postalCode,
      group.readiness,
    ]),
  );
  const areas = areasResult.data ?? [];

  return (
    <PortalShell kind="admin" section="service-areas">
      <p className="text-muted-foreground mt-8 max-w-2xl leading-relaxed">
        Review configured service areas and the active cook coverage for each
        PIN code. Booking readiness requires at least 11 active cooks, including
        3 who can prepare non-vegetarian dishes.
      </p>
      <AdminTravelTimes areas={areas} routes={routes} />

      {areas.length === 0 ? (
        <div className="border-border bg-background mt-8 rounded-2xl border border-dashed p-6">
          <p className="font-semibold">No service areas configured</p>
          <p className="text-muted-foreground mt-2 leading-relaxed">
            Add service areas through the existing setup process. You can still
            review approved cook coverage in the Cooks section.
          </p>
          <Link
            href="/admin/cooks"
            className="bg-primary text-primary-foreground mt-5 inline-flex min-h-11 items-center rounded-full px-5 font-bold"
          >
            View cooks
          </Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {areas.map((area) => {
            const postalCodes = [
              ...new Set(
                area.postal_codes
                  .map((postalCode) => postalCode.trim())
                  .filter(Boolean),
              ),
            ];
            return (
              <li key={area.id}>
                <article className="border-border bg-background rounded-2xl border p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="bg-sage-soft text-primary grid size-11 shrink-0 place-items-center rounded-full">
                        <MapPin size={20} aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="font-serif text-2xl">{area.name}</h2>
                        <p className="text-muted-foreground mt-1">
                          {area.city}, {area.state}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1.5 text-sm font-bold ${
                        area.is_active
                          ? "bg-sage-soft text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {area.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>

                  {postalCodes.length === 0 ? (
                    <p className="text-muted-foreground border-border mt-5 rounded-xl border border-dashed p-4 text-sm">
                      No PIN codes are listed for this service area.
                    </p>
                  ) : (
                    <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {postalCodes.map((postalCode) => {
                        const readiness = readinessByPostalCode.get(postalCode);
                        const activeCookCount = readiness?.activeCookCount ?? 0;
                        const nonVegCookCount = readiness?.nonVegCookCount ?? 0;
                        const cooksMeetReadiness = readiness?.isReady ?? false;
                        const isReady = area.is_active && cooksMeetReadiness;
                        return (
                          <li
                            key={postalCode}
                            className="border-border rounded-xl border p-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-semibold">
                                PIN code {postalCode}
                              </h3>
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                  isReady
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-muted text-foreground"
                                }`}
                              >
                                {!area.is_active
                                  ? "Area inactive"
                                  : isReady
                                    ? "Ready"
                                    : "Needs cooks"}
                              </span>
                            </div>
                            <p className="text-muted-foreground mt-3 text-sm">
                              {activeCookCount} active{" "}
                              {activeCookCount === 1 ? "cook" : "cooks"} ·{" "}
                              {nonVegCookCount} non-veg
                            </p>
                            {!cooksMeetReadiness && (
                              <p className="text-muted-foreground mt-1 text-sm">
                                Needs {Math.max(11 - activeCookCount, 0)} more
                                cooks and {Math.max(3 - nonVegCookCount, 0)}{" "}
                                more non-veg cooks.
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </PortalShell>
  );
}
