"use client";

import Link from "next/link";
import { Check, LockKeyhole } from "lucide-react";
import { PhoneOtpFlow } from "@/components/auth/phone-otp-flow";
import { EmailOtpFlow } from "@/components/auth/email-otp-flow";
import type { EmailAuthState } from "@/app/actions/email-auth";

const fieldClassName = "rg-field mt-2";

export function CustomerRegistrationForm({
  emailOtpEnabled = false,
}: {
  emailOtpEnabled?: boolean;
}) {
  const OtpFlow = emailOtpEnabled ? EmailOtpFlow : PhoneOtpFlow;
  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
      <section className="rg-surface p-6 sm:p-10">
        <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
          Your home, made easier
        </p>
        <h1 className="mt-4 max-w-xl font-serif text-4xl leading-tight text-balance sm:text-5xl">
          Let’s find what works for your home.
        </h1>
        <p className="text-muted-foreground mt-4 max-w-lg leading-relaxed">
          {emailOtpEnabled
            ? "Create an account with your email and mobile number. We'll send a one-time code to your email."
            : "Create an account with your mobile number. We'll send a one-time WhatsApp code to verify it."}
        </p>

        <OtpFlow role="customer" flow="register">
          {(state: EmailAuthState) => {
            const nameError = state.fieldErrors?.fullName?.[0];
            return (
              <div>
                <label htmlFor="fullName" className="text-sm font-bold">
                  Your name
                </label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                  defaultValue={state.formValues?.fullName?.[0] ?? ""}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? "fullName-error" : undefined}
                  className={fieldClassName}
                />
                {nameError && (
                  <p id="fullName-error" className="mt-1 text-sm text-red-800">
                    {nameError}
                  </p>
                )}
              </div>
            );
          }}
        </OtpFlow>

        <p className="text-muted-foreground mt-5 text-sm">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-primary font-bold underline underline-offset-4"
          >
            Sign in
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
            A simple first step toward home-cooked meals.
          </h2>
          <ul className="text-on-primary-soft mt-7 space-y-4 text-sm leading-relaxed">
            <li className="flex items-start gap-3">
              <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              {emailOtpEnabled
                ? "Sign in securely with a code sent to your email."
                : "Sign in securely with a code sent to your WhatsApp."}
            </li>
            <li className="flex items-start gap-3">
              <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              Your groceries stay yours.
            </li>
            <li className="flex items-start gap-3">
              <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              RasoiGo is starting in Pune.
            </li>
          </ul>
          <p className="text-on-primary-subtle border-background/20 mt-8 border-t pt-5 text-sm leading-relaxed">
            Payments aren&apos;t active yet. You can explore the menu after
            creating an account.
          </p>
        </div>
      </aside>
    </div>
  );
}
