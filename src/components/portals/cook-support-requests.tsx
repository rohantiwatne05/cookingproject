"use client";

import { useActionState } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { createCookSupportRequest } from "@/app/actions/cook-support";

type BookingOption = {
  id: string;
  service_date: string | null;
  start_time: string;
  schedule_type: string;
  recurrence_frequency: string | null;
};

export function CookSupportForm({ bookings }: { bookings: BookingOption[] }) {
  const [state, action, pending] = useActionState(createCookSupportRequest, {});

  return (
    <form action={action} className="rg-card mt-8 space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="font-serif text-2xl">Request booking support</h2>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          For urgent safety concerns, contact emergency services first. This
          queue is for timing, address, replacement, and payout questions.
        </p>
      </div>

      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            state.status === "error"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-primary/20 bg-sage-soft/35"
          }`}
        >
          {state.message}
        </p>
      )}

      <div>
        <label htmlFor="support-booking" className="text-sm font-bold">
          Related booking{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </label>
        <select id="support-booking" name="bookingId" className="rg-field mt-2">
          <option value="">General support request</option>
          {bookings.map((booking) => (
            <option key={booking.id} value={booking.id}>
              {booking.schedule_type === "recurring"
                ? booking.recurrence_frequency === "monthly"
                  ? "Monthly visit"
                  : "Weekly visit"
                : booking.service_date}{" "}
              · {booking.start_time.slice(0, 5)} IST
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="support-category" className="text-sm font-bold">
          Topic
        </label>
        <select
          id="support-category"
          name="category"
          required
          className="rg-field mt-2"
        >
          <option value="schedule">Schedule or timing</option>
          <option value="address">Address or directions</option>
          <option value="payment">Earnings or payout</option>
          <option value="replacement">Cook replacement request</option>
          <option value="safety">Safety concern</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div>
        <label htmlFor="support-message" className="text-sm font-bold">
          Tell us what happened
        </label>
        <textarea
          id="support-message"
          name="message"
          rows={5}
          minLength={10}
          maxLength={1000}
          required
          className="rg-field mt-2 resize-y"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rg-action rg-action--primary disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
        ) : (
          <Send size={17} aria-hidden="true" />
        )}
        {pending ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
