"use client";

import { useActionState, useState } from "react";
import { LockKeyhole, LoaderCircle, Save, ShieldCheck } from "lucide-react";
import {
  updateCustomerProfile,
  type CustomerProfileState,
} from "@/app/actions/customer-profile";

const initialState: CustomerProfileState = {};

const fieldClassName = "rg-field mt-2";

export function CustomerProfileForm({
  initialFullName,
  email,
}: {
  initialFullName: string;
  email: string | null;
}) {
  const [fullName, setFullName] = useState(initialFullName);
  const [state, action, pending] = useActionState(
    updateCustomerProfile,
    initialState,
  );
  const fullNameError = state.fieldErrors?.fullName?.[0];

  return (
    <div className="mt-8 grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_0.7fr]">
      <form
        action={action}
        aria-busy={pending}
        className="rg-card space-y-5 p-5 sm:p-6"
      >
        <div>
          <h2 className="font-serif text-2xl">Account details</h2>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            Update the name shown in your bookings.
          </p>
        </div>
        {state.message && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${
              state.status === "error"
                ? "border-red-300 bg-red-50 text-red-900"
                : "border-primary/30 bg-card text-foreground"
            }`}
          >
            {state.message}
          </p>
        )}

        <div>
          <label htmlFor="fullName" className="text-sm font-bold">
            Your name
          </label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            required
            minLength={2}
            maxLength={100}
            aria-invalid={Boolean(fullNameError)}
            aria-describedby={fullNameError ? "fullName-error" : undefined}
            className={fieldClassName}
            onChange={(event) => setFullName(event.target.value)}
          />
          {fullNameError && (
            <p id="fullName-error" className="mt-1 text-sm text-red-800">
              {fullNameError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="sign-in-method" className="text-sm font-bold">
            {email ? "Email address" : "Sign-in method"}
          </label>
          <input
            id="sign-in-method"
            type={email ? "email" : "text"}
            value={email ?? "Mobile number"}
            readOnly
            aria-describedby="sign-in-method-note"
            className={`${fieldClassName} bg-muted text-muted-foreground`}
          />
          <p
            id="sign-in-method-note"
            className="text-muted-foreground mt-1 text-sm leading-relaxed"
          >
            {email
              ? "This email is used to sign in and can’t be changed here."
              : "You sign in with a one-time code sent to your WhatsApp."}
          </p>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="rg-action rg-action--primary"
        >
          {pending ? (
            <>
              Saving changes
              <LoaderCircle
                size={18}
                aria-hidden="true"
                className="animate-spin"
              />
            </>
          ) : (
            <>
              Save changes
              <Save size={18} aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <aside className="bg-muted h-fit rounded-2xl p-5 sm:p-6">
        <span className="bg-background text-primary grid size-11 place-items-center rounded-full">
          <ShieldCheck size={21} aria-hidden="true" />
        </span>
        <h2 className="mt-4 font-serif text-2xl">Your account is protected</h2>
        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
          Booking access uses your verified mobile number. Cook and support
          teams never receive your password.
        </p>
        <div className="border-border mt-5 flex gap-3 border-t pt-4">
          <LockKeyhole
            size={17}
            className="text-primary mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <p className="text-muted-foreground text-sm leading-relaxed">
            Sign-in contact details cannot be edited here. Contact support if
            your mobile number changes.
          </p>
        </div>
      </aside>
    </div>
  );
}
