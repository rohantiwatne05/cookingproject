"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, RefreshCw } from "lucide-react";
import {
  resendPhoneOtp,
  sendPhoneOtp,
  verifyPhoneOtp,
  type PhoneAuthState,
} from "@/app/actions/phone-auth";

type PhoneAuthRole = "customer" | "cook" | "admin";
type PhoneAuthFlow = "login" | "register";

const initialState: PhoneAuthState = {};
const otpLength = 6;

export function IndianMobileInput({
  id,
  defaultValue = "",
  error,
}: {
  id: string;
  defaultValue?: string;
  error?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold">
        Mobile number
      </label>
      <div
        className={`rg-field mt-2 flex items-center px-4 ${
          error ? "border-red-700" : ""
        }`}
      >
        <span className="text-foreground border-border mr-3 border-r pr-3 font-semibold">
          +91
        </span>
        <input
          id={id}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="9876543210"
          minLength={10}
          maxLength={10}
          pattern="[6-9][0-9]{9}"
          required
          defaultValue={defaultValue.replace(/^\+91/, "")}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none"
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

export function OtpCodeInput({
  id,
  initialValue,
  hintId,
  error,
  hint = "Enter the code sent to your WhatsApp.",
}: {
  id: string;
  initialValue: string;
  hintId: string;
  error?: string;
  hint?: string;
}) {
  const [digits, setDigits] = useState(() =>
    Array.from({ length: otpLength }, (_, index) => initialValue[index] ?? ""),
  );
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  function updateDigits(index: number, value: string) {
    const enteredDigits = value.replace(/\D/g, "").slice(0, otpLength - index);
    setDigits((current) => {
      const next = [...current];
      if (!enteredDigits) {
        next[index] = "";
      } else {
        for (let offset = 0; offset < enteredDigits.length; offset += 1) {
          next[index + offset] = enteredDigits[offset];
        }
      }
      return next;
    });

    if (enteredDigits) {
      inputRefs.current[
        Math.min(index + enteredDigits.length, otpLength - 1)
      ]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    const pastedDigits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, otpLength - index);
    if (!pastedDigits) return;

    event.preventDefault();
    updateDigits(index, pastedDigits);
  }

  return (
    <fieldset>
      <legend className="text-sm font-bold">6-digit code</legend>
      <input type="hidden" name="token" value={digits.join("")} />
      <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1.5 sm:flex sm:gap-2">
        {digits.map((digit, index) => (
          <input
            key={`${id}-${index}`}
            ref={(element) => {
              inputRefs.current[index] = element;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            maxLength={otpLength}
            value={digit}
            aria-label={`OTP digit ${index + 1} of ${otpLength}`}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${hintId} ${id}-error` : hintId}
            onChange={(event) => updateDigits(index, event.target.value)}
            onPaste={(event) => handlePaste(event, index)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" && index > 0) {
                event.preventDefault();
                inputRefs.current[index - 1]?.focus();
              } else if (event.key === "ArrowRight" && index < otpLength - 1) {
                event.preventDefault();
                inputRefs.current[index + 1]?.focus();
              } else if (event.key === "Backspace") {
                event.preventDefault();
                if (digit) {
                  updateDigits(index, "");
                } else if (index > 0) {
                  updateDigits(index - 1, "");
                  inputRefs.current[index - 1]?.focus();
                }
              }
            }}
            className="rg-field min-h-11 w-full p-0 text-center text-lg font-bold tracking-wider sm:size-12 sm:min-h-12"
          />
        ))}
      </div>
      <p id={hintId} className="text-muted-foreground mt-2 text-sm">
        {hint}
      </p>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-800">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function getFormValues(formData: FormData) {
  const values: Record<string, string[]> = {};
  formData.forEach((value, name) => {
    if (typeof value !== "string") return;
    values[name] ??= [];
    values[name].push(value);
  });
  return values;
}

export function PhoneOtpFlow({
  role,
  flow,
  children,
  includePhoneField = true,
  formClassName = "space-y-5",
}: {
  role: PhoneAuthRole;
  flow: PhoneAuthFlow;
  children?: ReactNode | ((state: PhoneAuthState) => ReactNode);
  includePhoneField?: boolean;
  formClassName?: string;
}) {
  const [isEditingNumber, setIsEditingNumber] = useState(false);
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [now, setNow] = useState(0);
  const router = useRouter();
  const requestFormKey = useRef(0);
  const verifyFormKey = useRef(0);
  const startResendCooldown = () => {
    const sentAt = Date.now();
    setNow(sentAt);
    setResendAvailableAt(sentAt + 60_000);
  };
  const [requestState, requestAction, requestPending] = useActionState(
    async (previousState: PhoneAuthState, formData: FormData) => {
      const state = await sendPhoneOtp(role, flow, previousState, formData);
      if (state.status === "sent") {
        setIsEditingNumber(false);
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
    async (previousState: PhoneAuthState, formData: FormData) => ({
      ...(await verifyPhoneOtp(role, flow, previousState, formData)),
      formKey: ++verifyFormKey.current,
      formValues: getFormValues(formData),
    }),
    initialState,
  );
  const [resendState, resendAction, resendPending] = useActionState(
    async (previousState: PhoneAuthState, formData: FormData) => {
      const state = await resendPhoneOtp(role, previousState, formData);
      if (state.status === "sent") {
        startResendCooldown();
      }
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
    const redirectTo = verifyState.redirectTo;
    if (!redirectTo) return;
    const timeoutId = setTimeout(() => router.replace(redirectTo), 900);
    return () => clearTimeout(timeoutId);
  }, [router, verifyState.redirectTo]);
  const showCodeForm = requestState.status === "sent" && !isEditingNumber;
  const resendSeconds = Math.max(
    0,
    Math.ceil((resendAvailableAt - now) / 1000),
  );
  const phone = requestState.phone ?? "";
  const phoneError = requestState.fieldErrors?.phone?.[0];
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
          <p className="text-muted-foreground text-sm leading-relaxed">
            By continuing, you agree to receive a one-time WhatsApp message from
            RasoiGo for account verification.
          </p>
          {includePhoneField && (
            <IndianMobileInput
              id={`${role}-phone`}
              defaultValue={requestState.formValues?.phone?.[0]}
              error={phoneError}
            />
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
                {flow === "register"
                  ? "Continue with WhatsApp"
                  : "Send WhatsApp code"}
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
            <div
              role="status"
              className="border-primary/30 bg-card rounded-xl border px-4 py-3 text-sm leading-relaxed"
            >
              <p className="font-semibold">{verifyState.message}</p>
              <p className="text-muted-foreground mt-1">
                Taking you to your RasoiGo account…
              </p>
            </div>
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
                <input type="hidden" name="phone" value={phone} />
                <OtpCodeInput
                  key={verifyState.formKey}
                  id={`${role}-otp`}
                  initialValue={verifyState.formValues?.token?.[0] ?? ""}
                  hintId={`${role}-otp-hint`}
                  error={verifyState.fieldErrors?.token?.[0]}
                />
                <button
                  type="submit"
                  disabled={verifyPending}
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
                  <input type="hidden" name="phone" value={phone} />
                  <button
                    type="submit"
                    disabled={resendPending || resendSeconds > 0}
                    aria-describedby={
                      resendSeconds > 0 ? `${role}-resend-countdown` : undefined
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
                  onClick={() => setIsEditingNumber(true)}
                  className="text-primary min-h-11 font-bold underline underline-offset-4"
                >
                  Change number
                </button>
              </div>
              {resendSeconds > 0 && (
                <p
                  id={`${role}-resend-countdown`}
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
