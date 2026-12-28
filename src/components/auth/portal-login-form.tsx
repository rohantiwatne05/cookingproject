"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { signInCook, type PortalLoginState } from "@/app/actions/cook-login";
import { signInAdmin } from "@/app/actions/admin-login";
import { PhoneOtpFlow } from "@/components/auth/phone-otp-flow";
import { EmailOtpFlow } from "@/components/auth/email-otp-flow";

const initialState: PortalLoginState = {};
const inputClassName = "rg-field mt-2";

export function PortalLoginForm({
  portal,
  emailOtpEnabled = false,
  legacyPhoneOtpEnabled = false,
}: {
  portal: "cook" | "admin";
  emailOtpEnabled?: boolean;
  legacyPhoneOtpEnabled?: boolean;
}) {
  const actionHandler = portal === "cook" ? signInCook : signInAdmin;
  const [state, action, pending] = useActionState(actionHandler, initialState);
  const [useLegacyLogin, setUseLegacyLogin] = useState(false);
  const [usePhoneLogin, setUsePhoneLogin] = useState(false);
  const useEmailOtp = emailOtpEnabled && !usePhoneLogin;
  const title = portal === "cook" ? "Cook sign in" : "Admin sign in";

  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
      <section className="rg-surface p-6 sm:p-10">
        <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
          RasoiGo {portal} portal
        </p>
        <h1 className="mt-4 max-w-xl font-serif text-4xl leading-tight text-balance sm:text-5xl">
          {title}
        </h1>
        <p className="text-muted-foreground mt-4 max-w-lg leading-relaxed">
          {useLegacyLogin
            ? "Use your email and password to access an older RasoiGo account."
            : useEmailOtp
              ? "Enter your email address and we’ll send you a one-time sign-in code."
              : portal === "cook"
                ? "Enter the mobile number used for your cook application. We’ll send you a WhatsApp sign-in code."
                : "Sign in with a verified mobile number on the server-side admin allowlist."}
        </p>

        {useLegacyLogin ? (
          <form
            action={action}
            aria-busy={pending}
            className="mt-8 max-w-lg space-y-5"
          >
            {state.message && (
              <p
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-900"
              >
                {state.message}
              </p>
            )}
            <div>
              <label htmlFor={`${portal}-email`} className="text-sm font-bold">
                Email address
              </label>
              <input
                id={`${portal}-email`}
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                aria-invalid={Boolean(state.fieldErrors?.email?.[0])}
                className={inputClassName}
              />
              {state.fieldErrors?.email?.[0] && (
                <p className="mt-1 text-sm text-red-800">
                  {state.fieldErrors.email[0]}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor={`${portal}-password`}
                className="text-sm font-bold"
              >
                Password
              </label>
              <input
                id={`${portal}-password`}
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
                aria-invalid={Boolean(state.fieldErrors?.password?.[0])}
                className={inputClassName}
              />
              {state.fieldErrors?.password?.[0] && (
                <p className="mt-1 text-sm text-red-800">
                  {state.fieldErrors.password[0]}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={pending}
              className="rg-action rg-action--primary w-full"
            >
              {pending ? (
                <>
                  Signing you in
                  <LoaderCircle
                    size={18}
                    aria-hidden="true"
                    className="animate-spin"
                  />
                </>
              ) : (
                <>
                  Sign in with email
                  <ArrowRight size={18} aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        ) : useEmailOtp ? (
          <EmailOtpFlow role={portal} flow="login" />
        ) : (
          <PhoneOtpFlow role={portal} flow="login" />
        )}

        {emailOtpEnabled && legacyPhoneOtpEnabled && !useLegacyLogin && (
          <button
            type="button"
            onClick={() => setUsePhoneLogin((current) => !current)}
            className="text-primary mt-5 min-h-11 font-bold underline underline-offset-4"
          >
            {usePhoneLogin
              ? "Use an email code instead"
              : "Existing account? Use a WhatsApp code"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setUseLegacyLogin((current) => !current)}
          className="text-primary mt-5 min-h-11 font-bold underline underline-offset-4"
        >
          {useLegacyLogin
            ? "Use a one-time code instead"
            : "Existing account? Use email and password"}
        </button>

        {portal === "cook" && (
          <p className="text-muted-foreground mt-5 text-sm">
            Not a cook yet?{" "}
            <Link
              href="/cook/register"
              className="text-primary font-bold underline underline-offset-4"
            >
              Apply to join
            </Link>
          </p>
        )}
      </section>

      <aside className="bg-primary text-on-primary relative isolate overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,var(--primary-deep)_0%,var(--primary)_100%)] p-7 shadow-[0_24px_70px_rgba(87,58,82,0.18)] sm:p-10 lg:p-12">
        <span
          className="pointer-events-none absolute -top-20 -right-20 size-56 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div className="relative z-10">
          <h2 className="max-w-md font-serif text-3xl leading-tight sm:text-4xl">
            {portal === "cook"
              ? "Your application and your visits, in one place."
              : "Review new cook applications."}
          </h2>
          <p className="text-on-primary-soft mt-5 leading-relaxed">
            {portal === "cook"
              ? "New cook accounts remain pending until the RasoiGo team completes its review."
              : emailOtpEnabled
                ? legacyPhoneOtpEnabled
                  ? "Admin access is limited to verified, allowlisted email addresses or mobile numbers."
                  : "Admin access is limited to verified, allowlisted email addresses."
                : "OTP sign-in is limited to numbers in ADMIN_PHONES. Existing admins can use the temporary email/password option."}
          </p>
        </div>
      </aside>
    </div>
  );
}
