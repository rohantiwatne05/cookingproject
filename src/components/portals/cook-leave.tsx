"use client";

import { useActionState, useState } from "react";
import { submitCookLeave } from "@/app/actions/cook-leave";
import { WorkforceOfflineNotice } from "@/components/portals/workforce-offline-notice";
import { leaveWhen } from "@/lib/leave";
import type { Database } from "@/types/database";

type Leave = Database["public"]["Tables"]["cook_leave_requests"]["Row"];

export function CookLeave({ requests }: { requests: Leave[] }) {
  const [state, action, pending] = useActionState(submitCookLeave, {});
  const [type, setType] = useState("full");
  return (
    <section className="rg-card mt-6 max-w-3xl space-y-5 p-5 sm:p-7">
      <h2 className="font-serif text-2xl">Request leave</h2>
      <p className="text-muted-foreground text-sm">
        Use India time. Only approved leave blocks new bookings; existing
        confirmed bookings stay in place for admin review.
      </p>
      <WorkforceOfflineNotice />
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="leave-date" className="font-bold">
            Date
          </label>
          <input
            id="leave-date"
            name="date"
            type="date"
            required
            className="rg-field mt-2"
          />
        </div>
        <div>
          <label htmlFor="leave-type" className="font-bold">
            Leave type
          </label>
          <select
            id="leave-type"
            name="type"
            className="rg-field mt-2"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="full">Full day</option>
            <option value="partial">Part of the day</option>
          </select>
        </div>
        {type === "partial" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="leave-start" className="font-bold">
                From
              </label>
              <input
                id="leave-start"
                name="start"
                type="time"
                required
                className="rg-field mt-2"
              />
            </div>
            <div>
              <label htmlFor="leave-end" className="font-bold">
                Until
              </label>
              <input
                id="leave-end"
                name="end"
                type="time"
                required
                className="rg-field mt-2"
              />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="leave-reason" className="font-bold">
            Reason
          </label>
          <textarea
            id="leave-reason"
            name="reason"
            maxLength={500}
            required
            className="rg-field mt-2"
          />
        </div>
        {state.message && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className="text-sm"
          >
            {state.message}
          </p>
        )}
        <button className="rg-action rg-action--primary" disabled={pending}>
          {pending ? "Submitting…" : "Submit leave request"}
        </button>
      </form>
      <h3 className="font-bold">Your leave requests</h3>
      {requests.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No requests yet. Use the form above to request leave.
        </p>
      ) : (
        <ul className="space-y-3">
          {requests.map((request) => (
            <li
              key={request.id}
              className="border-border rounded-xl border p-4 text-sm"
            >
              <p className="font-bold">{leaveWhen(request)}</p>
              <p>Status: {request.status}</p>
              {request.review_note && <p>Admin note: {request.review_note}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
