"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  acceptCookOccurrence,
  transitionAdminOccurrence,
  transitionCookOccurrence,
  transitionCustomerOccurrence,
} from "@/app/actions/occurrence-execution";

type Status =
  | "arrived"
  | "verified"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "exception"
  | null;

export function occurrenceStatusLabel(
  status: Status,
  occurrenceStatus: string,
) {
  if (status === "arrived")
    return "Cook arrived · awaiting customer verification";
  if (status === "verified") return "Customer verified · waiting for service";
  if (status === "in_progress") return "Service in progress";
  if (status === "completed") return "Completed";
  if (status === "cancelled" || occurrenceStatus === "cancelled")
    return "Cancelled";
  if (status === "exception") return "Needs admin attention";
  return occurrenceStatus === "planned"
    ? "Awaiting cook assignment"
    : "Scheduled";
}

export function OccurrenceExecutionControls({
  role,
  occurrenceId,
  occurrenceStatus,
  executionStatus,
  canVerify = false,
  canArrive = false,
  canStart = false,
  needsReview = false,
  assignmentAccepted,
  offeredPolicyVersion,
  offeredCookBasisPoints,
}: {
  role: "cook" | "customer" | "admin";
  occurrenceId: string;
  occurrenceStatus: string;
  executionStatus: Status;
  canVerify?: boolean;
  canArrive?: boolean;
  canStart?: boolean;
  needsReview?: boolean;
  assignmentAccepted?: boolean;
  offeredPolicyVersion?: string | null;
  offeredCookBasisPoints?: number | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const [message, setMessage] = useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [action, setAction] = useState("");
  const active =
    !needsReview &&
    (occurrenceStatus === "planned" || occurrenceStatus === "scheduled");
  const choices: { value: string; label: string; reason?: boolean }[] = [];
  if (active && role === "cook") {
    if (
      occurrenceStatus === "scheduled" &&
      executionStatus === null && assignmentAccepted === false &&
      offeredPolicyVersion && offeredCookBasisPoints !== null &&
      offeredCookBasisPoints !== undefined
    )
      choices.push({ value: "accept", label: "Accept assignment" });
    if (
      occurrenceStatus === "scheduled" &&
      executionStatus === null && assignmentAccepted !== false && canArrive
    )
      choices.push({ value: "arrive", label: "Mark arrived" });
    if (executionStatus === "verified" && canStart)
      choices.push({ value: "start", label: "Start service" });
    if (executionStatus === "in_progress")
      choices.push({ value: "complete", label: "Complete service" });
  }
  if (
    active &&
    role === "customer" &&
    executionStatus === "arrived" &&
    canVerify
  )
    choices.push({ value: "verify", label: "Verify cook arrival" });
  if (
    active && role === "customer" &&
    executionStatus !== "exception" && executionStatus !== "completed" &&
    executionStatus !== "cancelled"
  )
    choices.push({ value: "cancel", label: "Request cancellation", reason: true });
  if (active && role === "admin") {
    if (executionStatus === "exception") {
      choices.push({ value: "resolve", label: "Resume visit", reason: true });
      choices.push({
        value: "resolve_cancel",
        label: "Cancel visit",
        reason: true,
      });
    } else if (
      executionStatus !== "completed" &&
      executionStatus !== "cancelled"
    ) {
      choices.push({
        value: "raise_exception",
        label: "Flag for review",
        reason: true,
      });
    }
  }
  const selected = choices.find((choice) => choice.value === action);
  function submit(value: string) {
    if (submitting.current) return;
    if (!navigator.onLine) {
      setMessage({
        status: "error",
        message: "You are offline. Reconnect and try again.",
      });
      return;
    }
    submitting.current = true;
    const form = new FormData();
    form.set("occurrenceId", occurrenceId);
    form.set("action", value);
    if (value === "accept" && offeredPolicyVersion)
      form.set("policyVersion", offeredPolicyVersion);
    if (reason) form.set("reason", reason);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await (role === "cook"
          ? value === "accept" ? acceptCookOccurrence(form) : transitionCookOccurrence(form)
          : role === "customer"
            ? transitionCustomerOccurrence(form)
            : transitionAdminOccurrence(form));
        setMessage(result);
        if (result.status === "success") {
          setAction("");
          setReason("");
        }
        router.refresh();
      } catch {
        setMessage({
          status: "error",
          message:
            "We could not update this visit. Refresh or sign in again and try again.",
        });
        router.refresh();
      } finally {
        submitting.current = false;
      }
    });
  }
  return (
    <div className="mt-3">
      <p className="text-sm font-semibold">
        {needsReview
          ? "Visit history needs admin review"
          : occurrenceStatusLabel(executionStatus, occurrenceStatus)}
      </p>
      {role === "cook" && active && executionStatus === null &&
        assignmentAccepted === false && (
          <p className="text-muted-foreground mt-1 text-sm">
            {offeredPolicyVersion && offeredCookBasisPoints != null
              ? `Accept policy ${offeredPolicyVersion}: cook share ${offeredCookBasisPoints / 100}% of eligible service value. Earnings depend on verified financial sources.`
              : "Compensation terms are unavailable. Contact support."}
          </p>
        )}
      {role === "cook" && executionStatus === "arrived" && (
        <p className="text-muted-foreground mt-1 text-sm">
          Ask the customer to verify arrival in their account.
        </p>
      )}
      {role === "cook" && executionStatus === "verified" && !canStart && (
        <p className="text-muted-foreground mt-1 text-sm">
          Service can start at its scheduled time.
        </p>
      )}
      {role === "admin" && active && executionStatus !== "exception" && (
        <p className="text-muted-foreground mt-1 text-sm">
          To cancel, first flag the visit for review, then select cancel. Each
          step is audited.
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            disabled={pending}
            className="rg-action rg-action--secondary"
            onClick={() =>
              choice.reason ? setAction(choice.value) : submit(choice.value)
            }
          >
            {pending ? "Updating…" : choice.label}
          </button>
        ))}
      </div>
      {selected?.reason && (
        <form
          className="mt-3 grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit(selected.value);
          }}
        >
          <label
            htmlFor={`reason-${occurrenceId}`}
            className="text-sm font-bold"
          >
            Reason for {selected.label.toLowerCase()}
          </label>
          <textarea
            id={`reason-${occurrenceId}`}
            className="rg-field"
            required
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <button
            className="rg-action rg-action--primary justify-self-start"
            disabled={pending || !reason.trim()}
          >
            {pending ? "Updating…" : `Confirm: ${selected.label}`}
          </button>
        </form>
      )}
      {message && (
        <p
          role={message.status === "error" ? "alert" : "status"}
          className="mt-2 text-sm font-semibold"
        >
          {message.message}
        </p>
      )}
      {message?.status === "error" && (
        <a
          className="text-primary mt-1 inline-flex min-h-11 items-center text-sm font-bold underline"
          href={
            role === "admin"
              ? "/admin/login"
              : role === "cook"
                ? "/cook/login"
                : "/login"
          }
        >
          Sign in again
        </a>
      )}
    </div>
  );
}
