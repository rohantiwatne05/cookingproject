"use client";

import { useActionState, useState } from "react";
import {
  findOccurrenceCooks,
  reassignOccurrence,
} from "@/app/actions/admin-occurrence";
import type {
  AdminOccurrenceExecution,
  AdminExecutionEvent,
  AdminAssignmentEvent,
} from "@/lib/database/admin-bookings";
import { OccurrenceExecutionControls } from "@/components/portals/occurrence-execution-controls";

type Occurrence = {
  id: string;
  booking_id: string;
  service_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  status: "planned" | "scheduled" | "completed" | "cancelled";
  assigned_cook_id: string | null;
};

function ExecutionDetails({
  occurrence,
  execution,
  now,
}: {
  occurrence: Occurrence;
  execution: AdminOccurrenceExecution | null;
  now: number;
}) {
  const arrived = execution?.arrived_at ?? null;
  const verified = execution?.verified_at ?? null;
  const started = execution?.started_at ?? null;
  const completed = execution?.completed_at ?? null;
  const start = Date.parse(
    `${occurrence.service_date}T${occurrence.start_time}+05:30`,
  );
  const end = Date.parse(
    `${occurrence.service_date}T${occurrence.end_time}+05:30`,
  );
  const warnings: string[] = [];
  if (execution && !occurrence.assigned_cook_id) {
    warnings.push(
      verified
        ? "Unassigned verified execution: admin review is required."
        : "Unassigned execution: review the cook and verification.",
    );
  }
  if (
    occurrence.status === "scheduled" &&
    !arrived &&
    Number.isFinite(start) &&
    now > start
  ) {
    warnings.push("Arrival has not been recorded after the scheduled start.");
  }
  if (started && !completed && Number.isFinite(end) && now > end) {
    warnings.push("Service has started but completion has not been recorded.");
  }
  if (
    (started && !arrived) ||
    (started && !verified) ||
    (completed && !started) ||
    (arrived && started && Date.parse(started) < Date.parse(arrived)) ||
    (started && completed && Date.parse(completed) <= Date.parse(started)) ||
    (occurrence.status === "completed" && !completed) ||
    (completed && occurrence.status !== "completed")
  ) {
    warnings.push("Execution timestamps or visit status are inconsistent.");
  }
  const timestamp = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kolkata",
        }).format(new Date(value))
      : "Not recorded";

  return (
    <div className="border-border mt-4 border-t pt-3 text-sm">
      <p className="font-semibold">Execution details</p>
      <p className="text-muted-foreground mt-1">
        {execution?.execution_status === "exception"
          ? "Admin attention required"
          : completed
            ? "Completion recorded"
            : started
              ? "Service started"
              : arrived
                ? "Arrival recorded"
                : "No execution recorded"}
        {" · "}
        {verified
          ? "Customer verification recorded."
          : "Customer verification not recorded."}
      </p>
      <dl className="mt-2 grid gap-1">
        <div>
          <dt className="inline font-semibold">Verification: </dt>
          <dd className="inline">{timestamp(verified)}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Arrival: </dt>
          <dd className="inline">{timestamp(arrived)}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Service start: </dt>
          <dd className="inline">{timestamp(started)}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Service finish: </dt>
          <dd className="inline">{timestamp(completed)}</dd>
        </div>
      </dl>
      {warnings.length > 0 && (
        <ul
          className="mt-2 list-inside list-disc font-semibold"
          aria-label="Execution issues needing review"
        >
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminOccurrenceAssignment({
  occurrence,
  assignedCook,
  bookingConfirmed,
  execution,
  now,
  executionHistory = [],
  assignmentHistory = [],
}: {
  occurrence: Occurrence;
  assignedCook: string | null;
  bookingConfirmed: boolean;
  execution: AdminOccurrenceExecution | null;
  now: number;
  executionHistory?: AdminExecutionEvent[];
  assignmentHistory?: AdminAssignmentEvent[];
}) {
  const [matches, matchAction, matching] = useActionState(
    findOccurrenceCooks,
    {},
  );
  const [assignment, assignAction, assigning] = useActionState(
    reassignOccurrence,
    {},
  );
  const [matchRevision, setMatchRevision] = useState(0);
  const [assignmentRevision, setAssignmentRevision] = useState<number | null>(
    null,
  );
  const [selectedCook, setSelectedCook] = useState("");
  const [reason, setReason] = useState("");
  const needsRecheck =
    assignment.status === "error" && assignmentRevision === matchRevision;
  const canAssign =
    bookingConfirmed &&
    ((occurrence.status === "planned" &&
      occurrence.assigned_cook_id === null) ||
      (occurrence.status === "scheduled" &&
        occurrence.assigned_cook_id !== null &&
        execution === null)) &&
    Date.parse(`${occurrence.service_date}T${occurrence.start_time}+05:30`) >
      now &&
    assignment.status !== "success";
  const id = `visit-${occurrence.id}`;
  const date = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${occurrence.service_date}T00:00:00+05:30`));

  return (
    <article className="border-border rounded-xl border p-4">
      <h4 className="font-semibold">{date}</h4>
      <p className="text-muted-foreground mt-1 text-sm">
        {occurrence.start_time.slice(0, 5)}–{occurrence.end_time.slice(0, 5)}{" "}
        IST
        {" · "}
        {occurrence.duration_minutes} minutes
      </p>
      <p className="mt-2 text-sm">
        Status: {occurrence.status} · Cook:{" "}
        {assignedCook ??
          (occurrence.assigned_cook_id
            ? "Cook details unavailable"
            : "Not assigned")}
      </p>
      <ExecutionDetails
        occurrence={occurrence}
        execution={execution}
        now={now}
      />
      {bookingConfirmed && (
        <OccurrenceExecutionControls
          role="admin"
          occurrenceId={occurrence.id}
          occurrenceStatus={occurrence.status}
          executionStatus={execution?.execution_status ?? null}
          needsReview={
            execution !== null && execution.execution_status === null
          }
        />
      )}
      <details className="border-border mt-4 border-t pt-3 text-sm">
        <summary className="text-primary cursor-pointer font-semibold">
          Execution and assignment history
        </summary>
        {executionHistory.length === 0 && assignmentHistory.length === 0 ? (
          <p className="text-muted-foreground mt-2">
            No individual visit history recorded.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {executionHistory.map((event) => (
              <li
                key={`execution-${event.id}`}
                className="bg-muted rounded-xl p-3 break-words"
              >
                Execution: {event.previous_status ?? "scheduled"} →{" "}
                {event.new_status} · {event.reason}
                <br />
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(event.created_at))}{" "}
                · Actor {event.actor_id}
              </li>
            ))}
            {assignmentHistory.map((event) => (
              <li
                key={`assignment-${event.id}`}
                className="bg-muted rounded-xl p-3 break-words"
              >
                Assignment: {event.previous_cook_id ?? "unassigned"} →{" "}
                {event.assigned_cook_id ?? "unassigned"} · {event.reason}
                <br />
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(event.created_at))}{" "}
                · Actor {event.actor_id}
              </li>
            ))}
          </ul>
        )}
      </details>
      {assignment.message &&
        (assignment.status === "success" || needsRecheck) && (
          <p
            id={`${id}-result`}
            role={assignment.status === "error" ? "alert" : "status"}
            className="mt-3 text-sm font-semibold"
          >
            {assignment.message}
          </p>
        )}
      {!bookingConfirmed && (
        <p className="text-muted-foreground mt-3 text-sm">
          Assignment is unavailable because this booking is not confirmed.
        </p>
      )}
      {bookingConfirmed &&
        occurrence.status === "planned" &&
        occurrence.assigned_cook_id !== null && (
          <p className="text-muted-foreground mt-3 text-sm">
            This visit already has a cook. Contact support to change it.
          </p>
        )}
      {canAssign && (
        <div className="mt-4 space-y-3">
          <form
            action={matchAction}
            onSubmit={() => {
              setMatchRevision((revision) => revision + 1);
              setSelectedCook("");
            }}
          >
            <input
              type="hidden"
              name="bookingId"
              value={occurrence.booking_id}
            />
            <input type="hidden" name="occurrenceId" value={occurrence.id} />
            <button
              type="submit"
              disabled={matching || assigning}
              className="rg-action rg-action--secondary"
            >
              {matching ? "Checking availability…" : "Check eligible cooks"}
            </button>
          </form>
          {matches.message && (
            <p
              role={matches.status === "error" ? "alert" : "status"}
              className="text-sm"
            >
              {matches.message}
            </p>
          )}
          {matches.status === "success" &&
            !!matches.cooks?.length &&
            !needsRecheck && (
              <form
                action={assignAction}
                onSubmit={() => setAssignmentRevision(matchRevision)}
                className="grid gap-3"
              >
                <input
                  type="hidden"
                  name="bookingId"
                  value={occurrence.booking_id}
                />
                <input
                  type="hidden"
                  name="occurrenceId"
                  value={occurrence.id}
                />
                <input
                  type="hidden"
                  name="serviceDate"
                  value={occurrence.service_date}
                />
                {occurrence.assigned_cook_id && (
                  <input
                    type="hidden"
                    name="expectedCookId"
                    value={occurrence.assigned_cook_id}
                  />
                )}
                <div>
                  <label htmlFor={`${id}-cook`} className="text-sm font-bold">
                    Eligible cook
                  </label>
                  <select
                    id={`${id}-cook`}
                    name="cookId"
                    required
                    value={selectedCook}
                    onChange={(event) => setSelectedCook(event.target.value)}
                    className="rg-field mt-2"
                  >
                    <option value="">Choose a cook</option>
                    {matches.cooks.map((cook) => (
                      <option key={cook.id} value={cook.id}>
                        {cook.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`${id}-reason`} className="text-sm font-bold">
                    Assignment reason
                  </label>
                  <textarea
                    id={`${id}-reason`}
                    name="reason"
                    required
                    maxLength={500}
                    rows={2}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="rg-field mt-2"
                  />
                </div>
                <button
                  type="submit"
                  disabled={
                    assigning ||
                    matching ||
                    !matches.cooks.some((cook) => cook.id === selectedCook)
                  }
                  className="rg-action rg-action--primary justify-self-start"
                >
                  {assigning
                    ? "Saving…"
                    : occurrence.assigned_cook_id
                      ? "Reassign cook"
                      : "Assign cook"}
                </button>
                <p className="text-muted-foreground text-sm">
                  Availability is checked again when you assign.
                </p>
              </form>
            )}
        </div>
      )}
    </article>
  );
}
