"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { LoaderCircle, MapPin } from "lucide-react";
import { updateCookServiceAreas } from "@/app/actions/cook-portal";
import { updateAdminCookLocalities } from "@/app/actions/admin-cook-localities";
import { WorkforceOfflineNotice } from "@/components/portals/workforce-offline-notice";

export function CookServiceAreaSettings({
  areas,
  selectedIds,
  primaryId,
  cookId,
}: {
  areas: { id: string; name: string; city: string }[];
  selectedIds: string[];
  primaryId: string | null;
  cookId?: string;
}) {
  const [state, action, pending] = useActionState(
    cookId ? updateAdminCookLocalities : updateCookServiceAreas,
    {},
  );
  const primaryInputId = useId();
  const [selected, setSelected] = useState(
    selectedIds.filter((id) => areas.some((area) => area.id === id)),
  );
  const [primary, setPrimary] = useState(
    primaryId && areas.some((area) => area.id === primaryId) ? primaryId : "",
  );
  const unavailableSelections = selectedIds.some(
    (id) => !areas.some((area) => area.id === id),
  );

  return (
    <section className="rg-card mt-6 max-w-3xl p-5 sm:p-7">
      <div className="flex items-start gap-4">
        <span className="bg-sage-soft text-primary grid size-11 shrink-0 place-items-center rounded-full">
          <MapPin size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-serif text-2xl">
            {cookId ? "Cook localities" : "Localities you cover"}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            Choose the localities covered. PIN codes and confirmed bookings do
            not change.
          </p>
        </div>
      </div>
      <WorkforceOfflineNotice />
      {areas.length === 0 ? (
        <p className="border-border text-muted-foreground mt-5 rounded-xl border border-dashed p-4">
          No localities are available to select yet.{" "}
          {!cookId && <Link
            className="text-primary underline"
            href="/cook/booking-requests"
          >
            Contact support
          </Link>}
        </p>
      ) : (
        <form action={action} className="mt-5 space-y-4">
          {cookId && <input type="hidden" name="cookId" value={cookId} />}
          {state.message && (
            <p
              role={state.status === "error" ? "alert" : "status"}
              className="border-border bg-muted rounded-xl border px-4 py-3 text-sm"
            >
              {state.message}
            </p>
          )}
          {unavailableSelections && (
            <p role="status" className="bg-sun-soft rounded-xl p-4 text-sm">
              Some earlier selections are no longer active. Saving will remove
              those selections.
            </p>
          )}
          {!primary && (
            <p role="status" className="bg-sun-soft rounded-xl p-4 text-sm">
              Choose a primary locality to complete your locality settings.
            </p>
          )}
          <fieldset>
            <legend className="font-bold">Choose all that apply</legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {areas.map((area) => (
                <label
                  key={area.id}
                  className="border-border bg-background flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3"
                >
                  <input
                    className="accent-primary size-4"
                    type="checkbox"
                    name="serviceAreaIds"
                    value={area.id}
                    checked={selected.includes(area.id)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((current) =>
                        checked
                          ? [...current, area.id]
                          : current.filter((id) => id !== area.id),
                      );
                      if (!checked && primary === area.id) {
                        setPrimary("");
                      }
                    }}
                  />
                  <span>
                    {area.name}{" "}
                    <span className="text-muted-foreground">· {area.city}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={primaryInputId} className="font-bold">
              Primary locality
            </label>
            <select
              id={primaryInputId}
              name="primaryId"
              className="rg-field mt-2"
              value={primary}
              onChange={(event) => setPrimary(event.target.value)}
              required
            >
              <option value="">Choose your primary locality</option>
              {areas.filter((area) => selected.includes(area.id)).map((area) => (
                <option key={area.id} value={area.id}>{area.name}</option>
              ))}
            </select>
            <p className="text-muted-foreground mt-1 text-sm">
              Your other selected localities are secondary.
            </p>
          </div>
          <button
            type="submit"
            disabled={pending}
            className="rg-action rg-action--primary disabled:opacity-60"
          >
            {pending && (
              <LoaderCircle
                className="animate-spin"
                size={17}
                aria-hidden="true"
              />
            )}
            {pending ? "Saving…" : "Save localities"}
          </button>
        </form>
      )}
    </section>
  );
}
