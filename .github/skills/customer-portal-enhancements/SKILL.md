---
name: customer-portal-enhancements
description: Implement the planned RasoiGo customer portal enhancements
disable-model-invocation: true
argument-hint: "Implement the next incomplete phase, or name a specific phase"
---
You are implementing the planned customer portal improvements for RasoiGo.

Use the existing Next.js 16, React, TypeScript, Supabase, Tailwind CSS, and
pnpm architecture. Inspect the relevant code and read the installed Next.js
guidance in `node_modules/next/dist/docs/` before changing framework behavior.

Follow these product rules:

1. Start with `Dashboard`, `Menu`, `Profile`, `Addresses`, and a consolidated
   `Bookings` workspace.
2. Bookings contains `Active`, `Subscriptions`, and `History` views. Do not
   recreate separate customer sidebar destinations for subscriptions or
   history.
3. A booking must start after the customer has selected at least one menu item.
4. Cook selection and automatic assignment happen only after menu, address,
   schedule, and party size are known.
5. Non-vegetarian menus must only offer or auto-assign cooks with
   `can_cook_non_veg = true`.
6. Preserve the existing PIN activation rule: more than 10 active cooks and at
   least 3 active non-vegetarian cooks.
7. Never expose cook phone numbers or private cook addresses to customers.
8. Do not enable real payments until a separate payments task is requested.

## Phase order

Implement the next incomplete phase when no specific phase is requested.

### Phase 1: Booking confidence

- Add a final booking summary before confirmation containing:
  - selected dishes and extras;
  - schedule, start time, duration, address, and party size;
  - selected or automatically assigned cook;
  - original and launch price;
  - groceries-excluded and no-payment disclosures.
- Preserve entered values and server validation errors.
- Add safe, customer-visible cook profile details:
  - name and optional photo;
  - experience;
  - supported cuisines;
  - vegetarian/non-vegetarian capability;
  - service PIN codes;
  - availability;
  - completed-visit count;
  - verified-cook badge.
- Use compact selectable cards and an expanded detail view without exposing
  private contact or address data.

### Phase 2: Subscription management

- Add a four-week recurring schedule view.
- Show the next visit, start date, cook, service time, and selected weekdays.
- Add date-specific skipped visits.
- Add pause and resume behavior for recurring bookings.
- Do not alter past visits or unrelated recurring bookings.
- Continue enforcing the two-hour change cutoff.
- Add admin-reviewed cook replacement requests with a reason and conflict-safe
  reassignment.

### Phase 3: Completion and feedback

- Add explicit booking-visit status:
  - confirmed;
  - assigned;
  - in progress;
  - completed;
  - cancelled.
- Move completed visits into Booking History.
- Add post-visit feedback for:
  - overall rating;
  - food quality;
  - punctuality;
  - hygiene;
  - public comment;
  - optional private operational feedback.
- Allow only the booking customer to submit feedback and only after completion.
- Moderate public reviews before showing them on a cook profile.

### Phase 4: Notifications

- Add an in-app notification center with unread state.
- Notify customers for:
  - booking confirmation;
  - cook assignment or replacement;
  - schedule changes;
  - reminders;
  - subscription pause/resume;
  - skipped visits;
  - feedback requests.
- Link each notification to its relevant booking.
- Keep notification creation server-side and avoid duplicate events.
- Reuse the existing WhatsApp provider only when explicitly included in the
  implementation request.

### Phase 5: Monthly plans

- Add monthly recurring plans with:
  - start date;
  - selected weekdays;
  - exclusion dates;
  - renewal state;
  - regular price ₹8,999;
  - launch price ₹4,799.
- Keep monthly scheduling separate from visit/payment processing.
- Build this only after visit status and subscription skip/pause behavior are
  stable.

### Phase 6: Supporting improvements

- Saved menu presets.
- Allergy and cooking-instruction fields.
- Household/group-size preferences.
- PIN readiness explanation and retry state.
- Customer support and cook issue reporting.
- English, Marathi, and Hindi support.
- Rating-aware cook sorting after moderated ratings exist.

## Expected data model

Plan migrations instead of assuming client-only state. Likely additions include:

- `customer_menu_presets`
- `subscription_pause_periods`
- `booking_skipped_dates`
- `booking_cook_change_requests`
- `booking_feedback`
- `customer_notifications`
- `cook_ratings_summary`
- cook photo, experience, and public-profile fields
- explicit visit and subscription status fields
- monthly-plan metadata

Use foreign keys, constraints, indexes, idempotent operations, and
purpose-built RLS policies. Existing customer bookings remain the source of
truth unless a new domain table is clearly required.

## UI and state requirements

For every changed screen, implement:

- mobile-first responsive layout;
- loading skeletons matching the final layout;
- useful empty states with one next action;
- explicit retryable error states;
- disabled and pending states that prevent duplicate submissions;
- clear success feedback;
- realistic long names, addresses, menus, and missing-image handling;
- keyboard access, visible focus, accessible labels, and 44px touch targets;
- no essential information conveyed only by color;
- no duplicate booking details across Dashboard, Bookings, Subscriptions, and
  History.

## Verification

Run the smallest relevant checks first, then complete:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm test:db
pnpm build
```

Add focused tests for:

- authorization and RLS;
- non-vegetarian cook matching;
- availability conflicts;
- start-date and skipped-date behavior;
- cutoff enforcement;
- pause/resume boundaries;
- status transitions;
- duplicate notification/feedback prevention;
- empty, error, and stale-data states.

Before finishing, summarize:

- files and database changes;
- UX behavior and deliberate deviations;
- states handled;
- checks run and their results;
- anything not verified.
