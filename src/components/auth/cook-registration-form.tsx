"use client";

import Link from "next/link";
import {
  IndianMobileInput,
  PhoneOtpFlow,
} from "@/components/auth/phone-otp-flow";
import { EmailOtpFlow } from "@/components/auth/email-otp-flow";
import type { EmailAuthState } from "@/app/actions/email-auth";
import { cookCuisines, cookWeekdays } from "@/lib/validation/cook-application";

const inputClassName = "rg-field mt-2";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="mt-1 text-sm text-red-800">
      {message}
    </p>
  ) : null;
}

export function CookRegistrationForm({
  emailOtpEnabled = false,
}: {
  emailOtpEnabled?: boolean;
}) {
  const OtpFlow = emailOtpEnabled ? EmailOtpFlow : PhoneOtpFlow;
  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start lg:gap-16">
      <section className="lg:sticky lg:top-8">
        <p className="text-accent text-xs font-bold tracking-[0.18em] uppercase">
          For cooks
        </p>
        <h1 className="mt-4 max-w-xl font-serif text-4xl leading-tight text-balance sm:text-5xl">
          Apply to cook with RasoiGo.
        </h1>
        <p className="text-muted-foreground mt-4 max-w-lg leading-relaxed">
          Tell us about your experience, the cuisines you prepare, your service
          areas, and when you are available. Your profile will only be active
          after admin review.
        </p>
        <p className="text-muted-foreground mt-6 text-sm leading-relaxed">
          Already applied?{" "}
          <Link
            href="/cook/login"
            className="text-primary font-bold underline underline-offset-4"
          >
            Sign in to check your application
          </Link>
        </p>
      </section>

      <OtpFlow
        role="cook"
        flow="register"
        includePhoneField={false}
        formClassName="rg-surface space-y-7 p-5 sm:p-8"
      >
        {(state: EmailAuthState) => {
          const errors = state.fieldErrors ?? {};
          const values = state.formValues ?? {};
          const value = (name: string) => values[name]?.[0] ?? "";
          const isChecked = (name: string, option: string) =>
            values[name]?.includes(option) ?? false;
          return (
            <>
              <fieldset className="space-y-5">
                <legend className="font-serif text-2xl">Your details</legend>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="fullName" className="text-sm font-bold">
                      Full name
                    </label>
                    <input
                      id="fullName"
                      name="fullName"
                      autoComplete="name"
                      maxLength={100}
                      required
                      defaultValue={value("fullName")}
                      aria-invalid={Boolean(errors.fullName?.[0])}
                      aria-describedby={
                        errors.fullName?.[0] ? "fullName-error" : undefined
                      }
                      className={inputClassName}
                    />
                    <FieldError
                      id="fullName-error"
                      message={errors.fullName?.[0]}
                    />
                  </div>
                  <IndianMobileInput
                    id="phone"
                    defaultValue={value("phone")}
                    error={errors.phone?.[0]}
                  />
                </div>
              </fieldset>

              <fieldset
                aria-describedby={
                  errors.supportedCuisines?.[0] ? "cuisines-error" : undefined
                }
                className="space-y-3"
              >
                <legend className="font-serif text-2xl">
                  Cooking experience
                </legend>
                <p className="text-muted-foreground text-sm">
                  Choose the cuisines you are comfortable preparing.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {cookCuisines.map((cuisine) => (
                    <label
                      key={cuisine}
                      className="border-border bg-background flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium"
                    >
                      <input
                        type="checkbox"
                        name="supportedCuisines"
                        value={cuisine}
                        defaultChecked={isChecked("supportedCuisines", cuisine)}
                        className="accent-primary size-4"
                      />
                      {cuisine}
                    </label>
                  ))}
                </div>
                <FieldError
                  id="cuisines-error"
                  message={errors.supportedCuisines?.[0]}
                />
                <label className="border-border bg-background flex items-start gap-3 rounded-xl border px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    name="canCookNonVeg"
                    defaultChecked={value("canCookNonVeg") === "on"}
                    className="accent-primary mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    <span className="font-semibold">
                      I can safely prepare non-vegetarian dishes
                    </span>
                    <span className="text-muted-foreground mt-1 block">
                      This helps RasoiGo enable a PIN code only when enough
                      cooks can cover vegetarian and non-vegetarian menus.
                    </span>
                  </span>
                </label>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="experienceYears"
                      className="text-sm font-bold"
                    >
                      Years of experience{" "}
                      <span className="font-normal">(optional)</span>
                    </label>
                    <input
                      id="experienceYears"
                      name="experienceYears"
                      type="number"
                      min={0}
                      max={60}
                      inputMode="numeric"
                      defaultValue={value("experienceYears")}
                      aria-invalid={Boolean(errors.experienceYears?.[0])}
                      aria-describedby={
                        errors.experienceYears?.[0]
                          ? "experienceYears-error"
                          : undefined
                      }
                      className={inputClassName}
                    />
                    <FieldError
                      id="experienceYears-error"
                      message={errors.experienceYears?.[0]}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="servicePostalCodes"
                      className="text-sm font-bold"
                    >
                      Service PIN codes
                    </label>
                    <input
                      id="servicePostalCodes"
                      name="servicePostalCodes"
                      autoComplete="postal-code"
                      placeholder="411001, 411002"
                      required
                      defaultValue={value("servicePostalCodes")}
                      aria-invalid={Boolean(errors.servicePostalCodes?.[0])}
                      aria-describedby={
                        errors.servicePostalCodes?.[0]
                          ? "servicePostalCodes-error"
                          : undefined
                      }
                      className={inputClassName}
                    />
                    <FieldError
                      id="servicePostalCodes-error"
                      message={errors.servicePostalCodes?.[0]}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="bio" className="text-sm font-bold">
                    Short introduction{" "}
                    <span className="font-normal">(optional)</span>
                  </label>
                  <textarea
                    id="bio"
                    name="bio"
                    rows={4}
                    maxLength={1000}
                    placeholder="Share a little about your cooking experience."
                    defaultValue={value("bio")}
                    aria-invalid={Boolean(errors.bio?.[0])}
                    aria-describedby={errors.bio?.[0] ? "bio-error" : undefined}
                    className={inputClassName}
                  />
                  <FieldError id="bio-error" message={errors.bio?.[0]} />
                </div>
              </fieldset>

              <fieldset
                aria-describedby={
                  errors.availableWeekdays?.[0] ? "weekdays-error" : undefined
                }
                className="space-y-3"
              >
                <legend className="font-serif text-2xl">
                  Weekly availability
                </legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {cookWeekdays.map(({ value, label }) => (
                    <label
                      key={value}
                      className="border-border bg-background flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium"
                    >
                      <input
                        type="checkbox"
                        name="availableWeekdays"
                        value={value}
                        defaultChecked={isChecked(
                          "availableWeekdays",
                          String(value),
                        )}
                        className="accent-primary size-4"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <FieldError
                  id="weekdays-error"
                  message={errors.availableWeekdays?.[0]}
                />
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="availableFrom"
                      className="text-sm font-bold"
                    >
                      Available from
                    </label>
                    <input
                      id="availableFrom"
                      name="availableFrom"
                      type="time"
                      required
                      defaultValue={value("availableFrom")}
                      aria-invalid={Boolean(errors.availableFrom?.[0])}
                      aria-describedby={
                        errors.availableFrom?.[0]
                          ? "availableFrom-error"
                          : undefined
                      }
                      className={inputClassName}
                    />
                    <FieldError
                      id="availableFrom-error"
                      message={errors.availableFrom?.[0]}
                    />
                  </div>
                  <div>
                    <label htmlFor="availableTo" className="text-sm font-bold">
                      Available until
                    </label>
                    <input
                      id="availableTo"
                      name="availableTo"
                      type="time"
                      required
                      defaultValue={value("availableTo")}
                      aria-invalid={Boolean(errors.availableTo?.[0])}
                      aria-describedby={
                        errors.availableTo?.[0]
                          ? "availableTo-error"
                          : undefined
                      }
                      className={inputClassName}
                    />
                    <FieldError
                      id="availableTo-error"
                      message={errors.availableTo?.[0]}
                    />
                  </div>
                </div>
                <p className="text-muted-foreground text-sm">
                  Availability times use India Standard Time. Once approved, set
                  your morning and evening windows in the cook portal before
                  receiving new bookings.
                </p>
              </fieldset>

              <p className="text-muted-foreground text-sm leading-relaxed">
                {emailOtpEnabled
                  ? "We'll verify your email. Your mobile number is for contact and is not verified."
                  : "We'll verify your phone before creating your application."}{" "}
                New profiles stay private and inactive while being reviewed.
              </p>
            </>
          );
        }}
      </OtpFlow>
    </div>
  );
}
