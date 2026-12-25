# Database and local Supabase

## Local services

Start Docker Desktop, then run `pnpm supabase:start` from the repository root. Supabase CLI starts local PostgreSQL and its Auth, Storage, Studio, and email-capture services. The database listens at `127.0.0.1:54322`; the API listens at `127.0.0.1:54321`; Studio is at `http://127.0.0.1:54323`.

Use `pnpm db:status` to see local connection values. Copy only the local API URL and anon key into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. These are machine-local values. Never commit `.env.local` or place a service-role key in a `NEXT_PUBLIC_` variable.

## Migrations and development seed

- `pnpm db:migrate` applies pending migrations to the running local database.
- `pnpm db:reset` drops/recreates the local database, applies every migration, and loads `supabase/seed.sql`.
- `pnpm db:seed` is an alias for the same full reset-and-seed operation; it is not a non-destructive seed-only command.
- `pnpm supabase:stop` stops local services without deleting the database volume.

Seeded Pune service-area rows are inactive examples for development. They do not claim RasoiGo currently serves those areas. Activate or replace them only when real service coverage has been confirmed.

## Schema notes

Admin pages use a server-only service-role client. Explicit `SELECT` grants
allow it to read customer profiles, addresses, bookings, cook profiles, and
service areas; these grants do not change anonymous or authenticated access.

The first migration creates `public.service_areas` with public read access limited to active rows; anonymous/authenticated clients cannot write service-area configuration. Customer registration creates a row in `public.customer_profiles` through an Auth user trigger. Row-level security lets authenticated customers read and update only their own profile name; profile creation is restricted to the trigger. Account email remains in Supabase Auth. The customer address book stores multiple addresses per user, with at most one optional default address and row-level policies restricting each customer to their own rows. PIN codes are validated for six-digit format; they are not checked against the separate `service_areas` table.

The booking migration adds `public.cook_profiles` and `public.customer_bookings`. Cook profiles are inactive by default, and the migration/seed data inserts no cook records. The cook-onboarding migration adds private `cook_applications`: phone OTP registration creates a pending application from validated form metadata, and applicants can read only their own status. Legacy applications retain optional email and email-verification data; new applications are approved only after the Auth phone is confirmed. Admin approval/rejection runs through a service-role-only database function and atomically creates the active cook profile. Admin pages and actions additionally enforce the server-side `ADMIN_PHONES` allowlist for OTP sessions, with a temporary email allowlist fallback for existing accounts. Cook RLS permits an approved cook to read only confirmed bookings assigned to their Auth user ID and the addresses referenced by those bookings. Customers can read active profiles but cannot write either table directly. `find_available_cooks` exposes profiles matching the signed-in customer's address and requested time across all supported cuisines; it also excludes overlapping confirmed bookings. `find_available_cooks_for_reschedule` excludes the booking being moved while checking the remaining schedule. New bookings do not record a cuisine preference, while existing bookings retain their stored cuisine. Customers choose a party size from one to eight; the database stores it and derives a 60-, 90-, 120-, or 150-minute booking duration for availability checks. `create_customer_booking_with_menu_and_party_size` revalidates active dish/extra IDs and stores a name-and-dietary snapshot in `customer_bookings.selected_items`. Auto-assignment orders eligible cooks by their count of confirmed bookings and stable profile ID. Customer cancellation retains the booking row with `status = 'cancelled'`; cancellation and rescheduling are restricted to at least two hours before the next scheduled visit in Asia/Kolkata. Rescheduling applies to the whole recurring series, rechecks cook availability atomically, and keeps the existing cook when available. Payment processing is not implemented.

Approved cooks must confirm two daily availability windows in the cook portal
before receiving new bookings. Morning is between 6 am and 4 pm, evening is
between 4 pm and 9 pm, and their combined duration is at most eight hours.
The same windows apply on each selected working day, and a visit must fit
entirely within one window. Existing profiles remain unconfigured until the
cook saves both; existing confirmed bookings remain unchanged even when
outside the new windows. Apply the split-availability migration before
deploying its application code. Plan for existing cooks to confirm their
windows: until they do, they cannot receive new bookings.

The RISE foundation adds versioned `visit_duration_rules` and `calculate_visit_duration`, which returns a rule, duration, and version or `operational_review` when a combination is unsupported or ambiguous. Only `service_role` can publish a complete new version through `publish_visit_duration_rules`; existing versions remain unchanged. `calculate_cook_daily_workload` totals explicitly supplied cooking, travel, and buffer minutes against 480 minutes; missing values are rejected. Settings record the temporary 20-minute estimate per trip between customer visits and the 6-minute buffer per visit. `calculate_rise_subscription_period` returns start-inclusive, end-exclusive seven-day or monthly periods, with monthly renewals anchored to the original start date and clamped to shorter months. Admins can set a separate RISE hourly cooking rate for each plan; unset rates are reported as `rate_not_configured` rather than assigned a price. `calculate_rise_cooking_price` calculates from supplied cooking minutes and rounds the total once to a whole rupee. These functions and settings are **not yet connected to booking, operational review screens, authoritative travel estimation, or cook allocation**, and confirmed-price snapshots are not yet implemented. The existing booking and earnings rules remain in effect until that integration is implemented.

`calculate_rise_subscription_visit_dates` generates the working dates in one RISE subscription period, excluding an explicitly supplied ISO weekday off (Monday = 1, Sunday = 7). It only calculates dates: it does not choose the weekly off, create visits, check cook availability or capacity, or confirm bookings. Existing recurring bookings are unchanged.

`generate_rise_subscription_meal_visits` expands those dates into lunch, dinner, or both for the chosen period. Its returned rows are candidates only: they have no times or durations and are not persisted, allocated, priced, or checked for feasibility. One-time meals and existing bookings are unaffected.

`preview_rise_subscription_visit_durations` applies the configured duration rules to each recurring visit candidate separately. Its JSON array must contain exactly one entry per generated date and meal, with `service_date` (ISO date), `meal_type`, and a positive integer `dish_count`; counts may differ for each visit and the input order does not matter. The result includes the rule version and returns `operational_review` without a duration for unsupported combinations. It does not choose meals, persist visits, check availability or capacity, price a booking, or confirm one.

`calculate_rise_daily_workload` totals explicit cooking durations, one travel duration between each pair of visits, and a supplied per-visit buffer using the existing 480-minute calculation. Missing durations are rejected; callers must supply the configured estimate or an actual travel duration for every leg. This is a workload calculation only: it does not check visit overlap, travel timing, cook availability, or reserve capacity.

`preview_rise_daily_schedule` checks a supplied single-day list of visit start times (`HH:MM` in local service time), cooking durations, and saved address IDs. It uses the configured transition buffer after each visit, zero travel between consecutive visits at the same saved address, and the configured temporary estimate otherwise. It flags overlap, insufficient gaps, work beyond midnight, and workload over 480 minutes. The caller must supply all relevant visits; this preview does not load or authorize addresses, include existing bookings automatically, establish cook availability, or reserve a schedule.

`rise_duration_reviews` stores customer-owned review requests for unsupported visit durations, including a snapshot of validated active dishes and the current rule version. A customer's idempotency key is tied to the exact date, meal, household size, and dish IDs. The request action uses the authenticated customer client; the decision action verifies the admin session before invoking the service-role-only decision function and records that admin's identity. Notes are visible to the requesting customer. An approval applies only to its recorded visit details; it does not publish a global duration rule, validate availability, take payment, or create a booking. The actions are not yet connected to customer or admin screens.

The food catalogue uses `catalogue_meals`, `catalogue_subcategories`, canonical `catalogue_dishes`, the `catalogue_meal_dishes` join table, and a separate `catalogue_extras` table. Canonical dish identity is case-insensitive trimmed name; uniqueness constraints prevent duplicate dish and meal-mapping rows. The dietary check allows only `vegetarian`, `egg`, and `non_vegetarian`. Accompaniments and beverages stay separate from dishes because the source groups optional extras without assigning a finer subtype. `sync_food_catalogue(jsonb)` validates and idempotently syncs the JSON source; its execute privilege and table write grants are restricted to `service_role`. Anonymous and authenticated clients can read only active meals, categories, dishes, mappings, and extras. The catalogue contains no price, serving-size, ingredient, allergen, or preparation-time data.

The committed source is `docs/rasoigo-food-catalogue-pune.json`. Regenerate the SQL seed after editing it with `pnpm catalogue:seed:generate`; `supabase/config.toml` loads that generated seed after the general local seed. Database tests are under `supabase/tests/` and run with `pnpm test:db`.

A subsequent migration creates a private `profile-photos` Storage bucket. Authenticated Storage policies require the first object path segment to match `auth.uid()`, so a user's files must be stored under `<user-id>/<filename>`.

Migrations are the source of truth. Add changes as new timestamped SQL files rather than editing an already-applied migration. Review grants, RLS policies, defaults, and destructive operations before applying schema changes to any hosted database.
Cook earnings use a per-database cutover stored in `cook_earnings_policy`. Visits scheduled to start from that point are included in estimated earnings only when both the start and finish are recorded. Earlier schedule-based estimates remain separate; like the previous calculation, they use current booking schedules and prices rather than immutable payout records. The cutover does not change `cook_payouts`.

Assigned active cooks can record arrival in `booking_visits.arrived_at` for a confirmed, scheduled visit on its India-local date before the visit ends. Arrival is idempotent and does not change booking status or replace start and finish verification.

`booking_destinations` stores a customer-confirmed Google Place ID and confirmation time for each booking, not coordinates or route content. Only the customer and the assigned active cook can read it; the cook's access expires after 30 days until the customer reconfirms. Editing the saved address removes its active booking confirmations. This is a place-level destination, not a saved adjusted entrance pin; bookings remain active if a location is missing or expired.

The route preview obtains a one-time browser GPS position after the cook requests it; GPS coordinates, Google-derived coordinates, route details, and estimates are not saved by this feature. Google receives the selected place and cook's position for the preview. No continuous GPS tracking is performed.

