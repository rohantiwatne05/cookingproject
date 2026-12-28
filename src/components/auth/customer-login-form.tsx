"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";
import {
  signInCustomer,
  type CustomerLoginState,
} from "@/app/actions/customer-login";
import { PhoneOtpFlow } from "@/components/auth/phone-otp-flow";
import { EmailOtpFlow } from "@/components/auth/email-otp-flow";

const initialState: CustomerLoginState = {};
const inputClassName = "rg-field mt-2";

function LegacyCustomerLogin() {
  const [state, action, pending] = useActionState(signInCustomer, initialState);

  return (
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
        <label htmlFor="legacy-customer-email" className="text-sm font-bold">
          Email address
        </label>
        <input
          id="legacy-customer-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          className={inputClassName}
        />
      </div>
      <div>
        <label htmlFor="legacy-customer-password" className="text-sm font-bold">
          Password
        </label>
        <input
          id="legacy-customer-password"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
          className={inputClassName}
        />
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
  );
}

export function CustomerLoginForm({
  emailOtpEnabled = false,
  legacyPhoneOtpEnabled = false,
}: {
  emailOtpEnabled?: boolean;
  legacyPhoneOtpEnabled?: boolean;
}) {
  const [useLegacyLogin, setUseLegacyLogin] = useState(false);
  const [usePhoneLogin, setUsePhoneLogin] = useState(false);
  const useEmailOtp = emailOtpEnabled && !usePhoneLogin;

  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
      <section className="rg-surface p-6 sm:p-10">
        <h1 className="max-w-xl font-serif text-4xl leading-tight text-balance sm:text-5xl">
          Welcome back to RasoiGo.
        </h1>
        <p className="text-muted-foreground mt-4 max-w-lg leading-relaxed">
          {useLegacyLogin
            ? "Use your email and password to access an older RasoiGo account."
            : useEmailOtp
              ? "Enter your email address and we’ll send you a one-time sign-in code."
              : "Enter your mobile number and we’ll send you a one-time WhatsApp sign-in code."}
        </p>

        {useLegacyLogin ? (
          <LegacyCustomerLogin />
        ) : useEmailOtp ? (
          <EmailOtpFlow role="customer" flow="login" />
        ) : (
          <PhoneOtpFlow role="customer" flow="login" />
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
            : "Existing account? Sign in with email and password"}
        </button>
        <p className="text-muted-foreground mt-5 text-sm">
          New to RasoiGo?{" "}
          <Link
            href="/register"
            className="text-primary font-bold underline underline-offset-4"
          >
            Create an account
          </Link>
        </p>
      </section>

      <aside className="bg-primary text-on-primary relative isolate overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,var(--primary-deep)_0%,var(--primary)_100%)] p-7 shadow-[0_24px_70px_rgba(87,58,82,0.18)] sm:p-10 lg:p-12">
        <span
          className="pointer-events-none absolute -top-20 -right-20 size-56 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div className="relative z-10">
          <span className="bg-background/15 grid size-12 place-items-center rounded-2xl">
            <LockKeyhole size={22} aria-hidden="true" />
          </span>
          <h2 className="mt-7 max-w-md font-serif text-3xl leading-tight sm:text-4xl">
            Your home. Your kitchen. Your cook.
          </h2>
          <p className="text-on-primary-soft mt-5 leading-relaxed">
            Browse familiar dishes, choose one-time or weekly cooking, then
            select an available cook or ask RasoiGo to assign one.
          </p>
        </div>
      </aside>
    </div>
  );
}
