"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, RefreshCw } from "lucide-react";
import {
  resendEmailOtp,
  sendEmailOtp,
  verifyEmailOtp,
  type EmailAuthState,
} from "@/app/actions/email-auth";
import {
  getFormValues,
  IndianMobileInput,
  OtpCodeInput,
} from "@/components/auth/phone-otp-flow";

type EmailAuthRole = "customer" | "cook" | "admin";
type EmailAuthFlow = "login" | "register";

const initialState: EmailAuthState = {};

export function EmailOtpFlow({
  role,
  flow,
  children,
  includePhoneField = true,
  formClassName = "space-y-5",
}: {
  role: EmailAuthRole;
  flow: EmailAuthFlow;
  children?: ReactNode | ((state: EmailAuthState) => ReactNode);
  includePhoneField?: boolean;
  formClassName?: string;
}) {
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [now, setNow] = useState(0);
  const router = useRouter();
  const requestFormKey = useRef(0);
  const verifyFormKey = useRef(0);

  function startResendCooldown() {
    const sentAt = Date.now();
    setNow(sentAt);
    setResendAvailableAt(sentAt + 60_000);
  }

  const [requestState, requestAction, requestPending] = useActionState(
    async (previousState: EmailAuthState, formData: FormData) => {
      const state = await sendEmailOtp(role, flow, previousState, formData);
      if (state.status === "sent") {
        setIsEditingEmail(false);
        startResendCooldown();
      }
      return {
        ...state,
        formKey: ++requestFormKey.current,
        formValues: getFormValues(formData),
      };
    },
    initialState,
  );
  const [verifyState, verifyAction, verifyPending] = useActionState(
    async (previousState: EmailAuthState, formData: FormData) => ({
      ...(await verifyEmailOtp(role, flow, previousState, formData)),
      formKey: ++verifyFormKey.current,
      formValues: getFormValues(formData),
    }),
    initialState,
  );
  const [resendState, resendAction, resendPending] = useActionState(
    async (previousState: EmailAuthState, formData: FormData) => {
      const state = await resendEmailOtp(role, previousState, formData);
      if (state.status === "sent") startResendCooldown();
      return state;
    },
    initialState,
  );

  useEffect(() => {
    if (!resendAvailableAt) return;
    const intervalId = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(intervalId);
  }, [resendAvailableAt]);

  useEffect(() => {
    if (!verifyState.redirectTo) return;
    const redirectTo = verifyState.redirectTo;
    const timeoutId = setTimeout(() => router.replace(redirectTo), 900);
    return () => clearTimeout(timeoutId);
  }, [router, verifyState.redirectTo]);

  const showCodeForm = requestState.status === "sent" && !isEditingEmail;
  const resendSeconds = Math.max(
    0,
    Math.ceil((resendAvailableAt - now) / 1000),
  );
  const email = requestState.email ?? "";
  const emailError = requestState.fieldErrors?.email?.[0];
  const formContent =
    typeof children === "function" ? children(requestState) : children;

  return (
    <div className="mt-8 max-w-lg space-y-5">
      {!showCodeForm ? (
        <form
          key={requestState.formKey}
          action={requestAction}
          aria-busy={requestPending}
          className={formClassName}
        >
          {requestState.message && requestState.status === "error" && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-900"
            >
              {requestState.message}
            </p>
          )}
          {formContent}
          <div>
            <label htmlFor={`${role}-otp-email`} className="text-sm font-bold">
              Email address
            </label>
            <input
              id={`${role}-otp-email`}
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              defaultValue={requestState.formValues?.email?.[0] ?? ""}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? `${role}-email-error` : undefined}
              className="rg-field mt-2"
            />
            {emailError && (
              <p id={`${role}-email-error`} className="mt-1 text-sm text-red-800">
                {emailError}
              </p>
            )}
          </div>
          {flow === "register" && includePhoneField && (
            <IndianMobileInput
              id={`${role}-contact-phone`}
              defaultValue={requestState.formValues?.phone?.[0]}
              error={requestState.fieldErrors?.phone?.[0]}
            />
          )}
          {flow === "register" && (
            <p className="text-muted-foreground text-sm leading-relaxed">
              Your mobile number is for contact. We&apos;ll send your sign-in
              code by email.
            </p>
          )}
          <button
            type="submit"
            disabled={requestPending}
            className="rg-action rg-action--primary w-full"
          >
            {requestPending ? (
              <>
                Sending code
                <LoaderCircle
                  size={18}
                  aria-hidden="true"
                  className="animate-spin"
                />
              </>
            ) : (
              <>
                Send email code
                <ArrowRight size={18} aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      ) : (
        <div className="space-y-5">
          <p role="status" className="text-muted-foreground text-sm">
            {requestState.message}
          </p>
          {verifyState.status === "success" ? (
            <p
              role="status"
              className="border-primary/30 bg-card rounded-xl border px-4 py-3 text-sm leading-relaxed"
            >
              Email verified. Taking you to your RasoiGo account...
            </p>
          ) : (
            <>
              <form
                key={verifyState.formKey}
                action={verifyAction}
                aria-busy={verifyPending}
                className="space-y-5"
              >
                {verifyState.message && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-900"
                  >
                    {verifyState.message}
                  </p>
                )}
                <input type="hidden" name="email" value={email} />
                <OtpCodeInput
                  key={verifyState.formKey}
                  id={`${role}-email-otp`}
                  initialValue={verifyState.formValues?.token?.[0] ?? ""}
                  hintId={`${role}-email-otp-hint`}
                  hint="Enter the code sent to your email."
                  error={verifyState.fieldErrors?.token?.[0]}
                />
                <button
                  type="submit"
                  disabled={verifyPending || resendPending}
                  className="rg-action rg-action--primary w-full"
                >
                  {verifyPending ? (
                    <>
                      Verifying code
                      <LoaderCircle
                        size={18}
                        aria-hidden="true"
                        className="animate-spin"
                      />
                    </>
                  ) : (
                    <>
                      Verify and continue
                      <ArrowRight size={18} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <form action={resendAction}>
                  <input type="hidden" name="email" value={email} />
                  <button
                    type="submit"
                    disabled={resendPending || verifyPending || resendSeconds > 0}
                    aria-describedby={
                      resendSeconds > 0
                        ? `${role}-email-resend-countdown`
                        : undefined
                    }
                    className="text-primary inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4 disabled:opacity-60"
                  >
                    {resendPending ? (
                      <>
                        Sending code
                        <LoaderCircle
                          size={16}
                          aria-hidden="true"
                          className="animate-spin"
                        />
                      </>
                    ) : (
                      <>
                        Send code again
                        <RefreshCw size={15} aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
                <button
                  type="button"
                  disabled={verifyPending || resendPending}
                  onClick={() => setIsEditingEmail(true)}
                  className="text-primary min-h-11 font-bold underline underline-offset-4 disabled:opacity-60"
                >
                  Change email
                </button>
              </div>
              {resendSeconds > 0 && (
                <p
                  id={`${role}-email-resend-countdown`}
                  role="status"
                  className="text-muted-foreground text-sm"
                >
                  You can request another code in {resendSeconds} seconds.
                </p>
              )}
              {resendState.message && (
                <p
                  role={resendState.status === "error" ? "alert" : "status"}
                  className={`text-sm ${
                    resendState.status === "error"
                      ? "text-red-800"
                      : "text-muted-foreground"
                  }`}
                >
                  {resendState.message}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
