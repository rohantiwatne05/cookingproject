"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import {
  verifyCookBookingVisitOtp,
  type CookVisitOtpState,
} from "@/app/actions/cook-visits";

const initialState: CookVisitOtpState = {};

export function CookVisitOtp({
  bookingId,
  serviceDate,
  startedAt,
  completedAt,
  visitExpired,
  visitNotStarted,
}: {
  bookingId: string;
  serviceDate: string;
  startedAt: string | null;
  completedAt: string | null;
  visitExpired: boolean;
  visitNotStarted: boolean;
}) {
  const [state, action, pending] = useActionState(
    verifyCookBookingVisitOtp,
    initialState,
  );

  if (completedAt) {
    return (
      <p className="border-primary/20 bg-sage-soft/40 mt-5 rounded-xl border p-4 text-sm font-semibold">
        Visit completed and saved.
      </p>
    );
  }

  if (visitExpired && !startedAt) {
    return (
      <p className="border-border bg-muted/50 text-muted-foreground mt-5 rounded-xl border p-4 text-sm leading-relaxed">
        This visit ended without a verified start. Contact RasoiGo support if
        service took place.
      </p>
    );
  }

  if (visitNotStarted && !startedAt) {
    return (
      <p className="border-border bg-muted/50 text-muted-foreground mt-5 rounded-xl border p-4 text-sm leading-relaxed">
        Start code entry opens at the scheduled visit time.
      </p>
    );
  }

  const phase = startedAt ? "end" : "start";
  const label = phase === "start" ? "Start code" : "Finish code";

  return (
    <form action={action} className="border-border mt-5 rounded-2xl border p-4">
      <h2 className="font-semibold">
        {phase === "start" ? "Start this visit" : "Finish this visit"}
      </h2>
      <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
        Ask the customer for their {label.toLowerCase()} and enter it here.
      </p>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-3 rounded-xl px-3 py-2 text-sm ${
            state.status === "error"
              ? "bg-red-50 text-red-900"
              : "bg-sage-soft/50 text-foreground"
          }`}
        >
          {state.message}
        </p>
      )}
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="serviceDate" value={serviceDate} />
      <input type="hidden" name="phase" value={phase} />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor={`visit-otp-${bookingId}-${serviceDate}`}
            className="text-sm font-bold"
          >
            {label}
          </label>
          <input
            id={`visit-otp-${bookingId}-${serviceDate}`}
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            minLength={6}
            required
            aria-describedby={`visit-otp-help-${bookingId}-${serviceDate}`}
            className="rg-field mt-1 min-h-11 w-36 font-mono tracking-[0.2em] tabular-nums"
          />
          <span
            id={`visit-otp-help-${bookingId}-${serviceDate}`}
            className="sr-only"
          >
            Enter six digits.
          </span>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rg-action rg-action--primary min-h-11 disabled:opacity-60"
        >
          {pending ? (
            <>
              <LoaderCircle
                size={16}
                className="animate-spin"
                aria-hidden="true"
              />
              Checking…
            </>
          ) : phase === "start" ? (
            "Verify start code"
          ) : (
            "Verify finish code"
          )}
        </button>
      </div>
    </form>
  );
}
