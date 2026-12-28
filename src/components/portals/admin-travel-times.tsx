"use client";

import { useActionState, useState } from "react";
import { updateTravelTime } from "@/app/actions/admin-travel-times";
import { WorkforceOfflineNotice } from "@/components/portals/workforce-offline-notice";
import type { Database } from "@/types/database";

type Area = Pick<
  Database["public"]["Tables"]["service_areas"]["Row"],
  "id" | "name" | "is_active"
>;
type Route = Database["public"]["Tables"]["locality_travel_times"]["Row"];

export function AdminTravelTimes({
  areas,
  routes,
}: {
  areas: Area[];
  routes: Route[];
}) {
  const [state, action, pending] = useActionState(updateTravelTime, {});
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minutes, setMinutes] = useState("");
  const activeAreas = areas.filter((area) => area.is_active);
  const areaName = (id: string) =>
    areas.find((area) => area.id === id)?.name ?? "Unavailable locality";
  return (
    <section className="rg-card mt-6 p-5 sm:p-6" aria-labelledby="travel-times">
      <h2 id="travel-times" className="font-serif text-2xl">
        Travel times
      </h2>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Enter confirmed travel minutes for each direction, including travel
        between different addresses in the same locality. Missing routes block
        assignments between those visits. The existing transition buffer is
        added separately.
      </p>
      {routes.length === 0 ? (
        <p className="mt-4 text-sm">No travel times configured yet.</p>
      ) : (
        <ul className="mt-4 space-y-2 text-sm">
          {routes.map((route) => (
            <li
              key={`${route.from_service_area_id}-${route.to_service_area_id}`}
            >
              {areaName(route.from_service_area_id)} →{" "}
              {areaName(route.to_service_area_id)}: {route.travel_minutes} min
            </li>
          ))}
        </ul>
      )}
      <form action={action} className="mt-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold">
            From locality
            <select
              className="rg-field mt-1"
              name="from"
              required
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            >
              <option value="">Choose locality</option>
              {areas.map((area) => (
                <option value={area.id} key={area.id}>
                  {area.name}
                  {area.is_active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            To locality
            <select
              className="rg-field mt-1"
              name="to"
              required
              value={to}
              onChange={(event) => setTo(event.target.value)}
            >
              <option value="">Choose locality</option>
              {areas.map((area) => (
                <option value={area.id} key={area.id}>
                  {area.name}
                  {area.is_active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm font-bold">
          Travel time in minutes
          <input
            className="rg-field mt-1 max-w-36"
            name="minutes"
            type="number"
            min="1"
            max="480"
            step="1"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>
        {state.message && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className="text-sm"
          >
            {state.message}
          </p>
        )}
        <WorkforceOfflineNotice />
        <div className="flex flex-wrap gap-3">
          <button
            name="operation"
            value="save"
            className="rg-action rg-action--primary disabled:opacity-60"
            disabled={pending || activeAreas.length === 0}
          >
            {pending ? "Saving…" : "Save travel time"}
          </button>
          <button
            name="operation"
            value="remove"
            formNoValidate
            className="rg-action rg-action--secondary disabled:opacity-60"
            disabled={pending || areas.length === 0}
          >
            Remove travel time
          </button>
        </div>
      </form>
    </section>
  );
}
