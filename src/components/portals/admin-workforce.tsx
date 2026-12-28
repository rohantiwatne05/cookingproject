import Link from "next/link";
import { z } from "zod";
import { PortalShell } from "@/components/portals/portal-shell";
import { WorkforceOfflineNotice } from "@/components/portals/workforce-offline-notice";
import { CookServiceAreaSettings } from "@/components/portals/cook-service-area-settings";
import { AdminWorkforceSettings } from "@/components/portals/admin-workforce-settings";
import {
  loadWorkforceData,
  loadWorkforcePlanningSettings,
} from "@/lib/database/workforce";
import { getIndiaDateKey } from "@/lib/cook-schedule";
import { formatTimeInIndia } from "@/lib/format-time";
import {
  calculateWorkforceDay,
  summarizeOccurrenceDemand,
  workforceHour,
} from "@/lib/workforce";
import { calculateHiringRecommendation } from "@/lib/workforce-planning";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function InvalidFilters() {
  return (
    <PortalShell kind="admin" section="workforce">
      <div
        role="alert"
        className="border-border bg-background mt-8 rounded-xl border p-5"
      >
        <p className="font-semibold">Those workforce filters are not valid.</p>
        <Link
          href="/admin/workforce"
          className="text-primary mt-3 inline-flex min-h-11 items-center underline"
        >
          Reset filters
        </Link>
      </div>
    </PortalShell>
  );
}

export async function AdminWorkforce({
  admin,
  searchParams,
}: {
  admin: SupabaseClient<Database>;
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const date = first(params.date) ?? getIndiaDateKey(new Date());
  const rawHour = first(params.hour) ?? "9";
  const areaId = first(params.area) || null;
  const hour = Number(rawHour);
  if (
    !z.iso.date().safeParse(date).success ||
    !/^(?:[6-9]|1[0-9]|20)$/.test(rawHour) ||
    (areaId !== null && !z.uuid().safeParse(areaId).success)
  ) {
    return <InvalidFilters />;
  }

  const [
    {
      cooks,
      bookings,
      areas,
      coverage,
      leave,
      occurrences,
      occurrenceConflicts,
    },
    planningSettings,
  ] = await Promise.all([
    loadWorkforceData(admin, date),
    loadWorkforcePlanningSettings(admin),
  ]);
  const mealId = first(params.meal) ?? "breakfast_lunch";
  const selectedMeal = planningSettings.windows.find(
    (window) => window.id === mealId,
  );
  if (!selectedMeal) return <InvalidFilters />;
  const hiring = calculateHiringRecommendation(
    null,
    null,
    planningSettings.reserve,
  );
  const sortedAreas = [...areas].sort((a, b) => a.name.localeCompare(b.name));
  if (areaId !== null && !areas.some((area) => area.id === areaId)) {
    return <InvalidFilters />;
  }
  const coverageByCook = new Map<string, string[]>();
  for (const entry of coverage) {
    const areaIds = coverageByCook.get(entry.cook_id) ?? [];
    areaIds.push(entry.service_area_id);
    coverageByCook.set(entry.cook_id, areaIds);
  }
  const workforce = calculateWorkforceDay(
    date,
    cooks,
    bookings,
    coverageByCook,
    areaId,
    leave,
    occurrences,
  );
  const selected = workforceHour(workforce, date, hour);
  const occurrenceDemand = summarizeOccurrenceDemand(
    occurrences,
    date,
    hour,
    areaId,
  );
  const occurrenceRequirement = calculateHiringRecommendation(
    occurrenceDemand.peak,
    0,
    20,
  );
  const conflicts = occurrenceConflicts.filter(
    (conflict) =>
      areaId === null ||
      conflict.first_area_id === areaId ||
      conflict.second_area_id === areaId,
  );
  const unknownOccurrenceLocalities = occurrences.filter(
    (occurrence) => occurrence.service_area_id === null,
  ).length;
  const unconfiguredCount = cooks.filter(
    (cook) =>
      cook.is_active &&
      !(coverageByCook.get(cook.id) ?? []).some((id) =>
        areas.some((area) => area.id === id),
      ),
  ).length;
  const activeCount = workforce.filter((entry) => entry.cook.is_active).length;
  const localityPending = cooks.filter(
    (cook) =>
      !cook.primary_service_area_id ||
      !areas.some((area) => area.id === cook.primary_service_area_id) ||
      !(coverageByCook.get(cook.id) ?? []).includes(
        cook.primary_service_area_id,
      ),
  );
  const hoursPending = cooks.filter(
    (cook) => !cook.evening_available_from || !cook.evening_available_to,
  );
  const selectedAvailable = new Set(
    selected.available.map((entry) => entry.cook.id),
  );
  const selectedAssigned = new Set(
    selected.assigned.map((entry) => entry.cook.id),
  );
  const selectedOnLeave = new Set(
    selected.onLeave.map((entry) => entry.cook.id),
  );
  const period = (startHour: number) =>
    `${formatTimeInIndia(`${String(startHour).padStart(2, "0")}:00`).replace(" IST", "")}–${formatTimeInIndia(`${String(startHour + 1).padStart(2, "0")}:00`)}`;
  const visitTime = (value: string) =>
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(value));

  return (
    <PortalShell kind="admin" section="workforce">
      <WorkforceOfflineNotice />
      <form
        className="rg-card mt-8 grid gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(13rem,1.3fr)_auto]"
        method="get"
      >
        <input type="hidden" name="meal" value={mealId} />
        <div>
          <label htmlFor="workforce-date" className="text-sm font-bold">
            Date
          </label>
          <input
            id="workforce-date"
            className="rg-field mt-2"
            type="date"
            name="date"
            defaultValue={date}
            required
          />
        </div>
        <div>
          <label htmlFor="workforce-area" className="text-sm font-bold">
            Locality
          </label>
          <select
            id="workforce-area"
            name="area"
            defaultValue={areaId ?? ""}
            className="rg-field mt-2"
          >
            <option value="">All localities</option>
            {sortedAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="workforce-hour" className="text-sm font-bold">
            Time window
          </label>
          <select
            id="workforce-hour"
            name="hour"
            defaultValue={rawHour}
            className="rg-field mt-2"
          >
            {Array.from({ length: 15 }, (_, index) => index + 6).map(
              (value) => (
                <option key={value} value={value}>
                  {period(value)}
                </option>
              ),
            )}
          </select>
        </div>
        <button className="rg-action rg-action--primary self-end" type="submit">
          Show workforce
        </button>
      </form>

      <div className="bg-sun-soft mt-5 rounded-xl p-4 text-sm leading-relaxed">
        <p className="font-semibold">Planning view, not a booking guarantee</p>
        <p className="mt-1">
          Localities are chosen by cooks. A cook is free only if their full hour
          fits a saved window and has no confirmed booking or approved leave
          during that hour. PIN booking readiness, document verification, travel
          and buffers are not checked here. Current saved windows are used even
          for past dates. Customer bookings also require matching locality and
          PIN coverage. Legacy schedules and individual visits are both shown
          conservatively and may represent the same reservation. Check overlaps
          with support. Individual-visit demand uses the visit address locality;
          cook availability uses each cook&apos;s coverage. Completed visits use
          verified start and finish times where available, otherwise scheduled
          times.
        </p>
        <p className="mt-1">
          {unconfiguredCount} active{" "}
          {unconfiguredCount === 1 ? "cook has" : "cooks have"} not selected an
          active locality; they are included in the all-localities view but not
          in locality filters. A cook covering several localities can appear in
          each.
        </p>
      </div>

      {areas.length === 0 && (
        <p
          role="status"
          className="border-border bg-background mt-5 rounded-xl border p-4"
        >
          No active localities are configured. Cooks cannot select localities
          until they are added.
        </p>
      )}
      {unknownOccurrenceLocalities > 0 && (
        <p role="status" className="bg-sun-soft mt-4 rounded-xl p-4 text-sm">
          {unknownOccurrenceLocalities} individual visits have no saved
          locality. They are included in all localities, but not a specific
          locality.
        </p>
      )}

      <section className="rg-card mt-6 p-5" aria-labelledby="hiring-forecast">
        <h2 id="hiring-forecast" className="font-serif text-2xl">
          Hiring forecast
        </h2>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="hour" value={rawHour} />
          {areaId && <input type="hidden" name="area" value={areaId} />}
          <label className="text-sm font-bold">
            Meal window
            <select className="rg-field mt-1" name="meal" defaultValue={mealId}>
              {planningSettings.windows.map((window) => (
                <option key={window.id} value={window.id}>
                  {window.label} ({window.start}–{window.end})
                </option>
              ))}
            </select>
          </label>
          <button className="rg-action rg-action--secondary">
            Show forecast
          </button>
        </form>
        {hiring.status === "INSUFFICIENT_DATA" && (
          <>
            <p className="mt-4 font-semibold" role="status">
              Insufficient data
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              A reliable 28-day locality history is not available. Projected
              demand and hiring recommendations cannot be calculated for{" "}
              {selectedMeal.label.toLowerCase()}. The configured hiring reserve
              is {planningSettings.reserve}% and does not remove cooks from
              booking availability.
            </p>
          </>
        )}
        <AdminWorkforceSettings settings={planningSettings} />
      </section>

      <section className="rg-card mt-6 p-5" aria-labelledby="reconciliation">
        <h2 id="reconciliation" className="font-serif text-2xl">
          Locality and hours reconciliation
        </h2>
        <p className="text-muted-foreground mt-2 text-sm">
          {localityPending.length} cook profiles need a primary locality;{" "}
          {hoursPending.length} need split working hours. No locality is
          assigned automatically.
        </p>
        {cooks.length > 0 && (
          <ul className="mt-4 space-y-3">
            {cooks.map((cook) => (
              <li key={cook.id}>
                <details className="border-border rounded-xl border p-4">
                  <summary className="cursor-pointer font-semibold">
                    {cook.display_name}
                    {localityPending.some((entry) => entry.id === cook.id)
                      ? " · Locality pending"
                      : ""}
                    {hoursPending.some((entry) => entry.id === cook.id)
                      ? " · Hours pending"
                      : ""}
                  </summary>
                  <CookServiceAreaSettings
                    cookId={cook.id}
                    areas={areas}
                    selectedIds={coverageByCook.get(cook.id) ?? []}
                    primaryId={cook.primary_service_area_id}
                  />
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-label={`Workforce for ${period(hour)}`}
        className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          ["Active cooks", activeCount],
          ["Inactive cooks", workforce.length - activeCount],
          ["Free for the full hour", selected.available.length],
          ["Booked during the hour", selected.assigned.length],
          [
            "Assigned individual visits during the hour",
            occurrenceDemand.assigned,
          ],
          ["Individual-visit peak", occurrenceDemand.peak],
          [
            "Cooks required for individual-visit peak (20% reserve)",
            occurrenceRequirement.status === "AVAILABLE"
              ? occurrenceRequirement.required
              : "Unavailable",
          ],
          [
            "Potential overlapping schedules",
            workforce.filter((entry) => entry.occurrenceOverlap).length,
          ],
          [
            "Unassigned planned visits during the hour (not confirmed)",
            occurrenceDemand.unassignedPlanned,
          ],
          ["Active cooks on approved leave", selected.onLeave.length],
          [
            "Otherwise-free cooks unavailable due to leave",
            selected.leaveImpact.length,
          ],
        ].map(([label, value]) => (
          <div className="rg-card p-5" key={label}>
            <p className="text-muted-foreground text-sm font-semibold">
              {label}
            </p>
            <p className="mt-2 font-serif text-3xl tabular-nums">{value}</p>
          </div>
        ))}
      </section>

      <section
        className="rg-card mt-6 p-5"
        aria-labelledby="occurrence-conflicts"
      >
        <h2 id="occurrence-conflicts" className="font-serif text-2xl">
          Individual visit conflicts
        </h2>
        <p className="text-muted-foreground mt-2 text-sm">
          Travel checks use the saved directional route and required buffer.
          Missing travel times are treated as unsafe. Legacy schedules are not
          included here.
        </p>
        {conflicts.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No individual visit conflicts found for this view.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {conflicts.map((conflict) => (
              <li
                key={`${conflict.conflict_type}-${conflict.first_occurrence_id}-${conflict.second_occurrence_id}`}
                className="border-border rounded-xl border p-4 text-sm"
              >
                <p className="font-semibold">
                  {cooks.find((cook) => cook.id === conflict.cook_id)
                    ?.display_name ?? "Unknown cook"}
                  {" · "}
                  {conflict.conflict_type === "overlap"
                    ? "Time overlap"
                    : "Travel conflict"}
                </p>
                <p className="mt-1">{conflict.reason}.</p>
                <p className="text-muted-foreground mt-2 break-all">
                  Visit {conflict.first_occurrence_id}:{" "}
                  {visitTime(conflict.first_start)}–
                  {visitTime(conflict.first_end)} ({conflict.first_source})
                </p>
                <p className="text-muted-foreground mt-1 break-all">
                  Visit {conflict.second_occurrence_id}:{" "}
                  {visitTime(conflict.second_start)}–
                  {visitTime(conflict.second_end)} ({conflict.second_source})
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-labelledby="hourly-workforce">
        <h2 id="hourly-workforce" className="font-serif text-2xl">
          Availability by hour
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Free counts require the entire hour; booked counts include any
          overlap. Approved leave also blocks any overlapping hour; pending and
          rejected requests do not.
        </p>
        <ul className="border-border bg-background mt-4 divide-y rounded-xl border">
          {Array.from({ length: 15 }, (_, index) => index + 6).map((value) => {
            const result = workforceHour(workforce, date, value);
            return (
              <li
                key={value}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <span className="font-semibold">{period(value)}</span>
                <span>
                  {result.available.length} free · {result.assigned.length}{" "}
                  booked · {result.onLeave.length} on approved leave
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-8" aria-labelledby="workforce-cooks">
        <h2 id="workforce-cooks" className="font-serif text-2xl">
          Cook schedules
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Utilization is confirmed cooking time within the saved windows, not
          travel or completed work. Bookings outside saved windows still count
          as booked.
        </p>
        {workforce.length === 0 ? (
          <div className="border-border bg-background mt-4 rounded-xl border border-dashed p-5">
            <p className="font-semibold">No cook profiles match this view</p>
            <Link
              href="/admin/cooks"
              className="text-primary mt-2 inline-flex min-h-11 items-center underline"
            >
              View cooks
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {[...workforce]
              .sort((a, b) =>
                a.cook.display_name.localeCompare(b.cook.display_name),
              )
              .map((entry) => {
                const status = selectedAssigned.has(entry.cook.id)
                  ? `Booked during this hour${selectedOnLeave.has(entry.cook.id) ? " · Approved leave conflict" : ""}`
                  : !entry.cook.is_active
                    ? "Inactive"
                    : selectedOnLeave.has(entry.cook.id)
                      ? "Approved leave during this hour"
                      : !entry.configured
                        ? "Windows not confirmed"
                        : !entry.workingDay
                          ? "Weekly off"
                          : selectedAvailable.has(entry.cook.id)
                            ? "Free for the full hour"
                            : "Outside full-hour availability";
                return (
                  <li
                    key={entry.cook.id}
                    className="rg-card flex flex-wrap items-start justify-between gap-4 p-5"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold break-words">
                        {entry.cook.display_name}
                      </p>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {status}
                        {!entry.cook.is_active &&
                        selectedAssigned.has(entry.cook.id)
                          ? " · Inactive profile"
                          : ""}
                      </p>
                      {entry.occurrenceOverlap && (
                        <p className="mt-1 text-sm font-semibold">
                          Potential overlapping reservations; check for a
                          duplicate legacy schedule.
                        </p>
                      )}
                    </div>
                    <p className="text-sm">
                      {entry.utilization === null
                        ? "Utilization unavailable"
                        : `${entry.utilization}% of saved window booked`}
                    </p>
                  </li>
                );
              })}
          </ul>
        )}
      </section>
    </PortalShell>
  );
}
