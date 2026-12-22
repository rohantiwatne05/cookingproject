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

The first migration creates `public.service_areas` with public read access limited to active rows; anonymous/authenticated clients cannot write service-area configuration. Customer registration creates a row in `public.customer_profiles` through an Auth user trigger. Row-level security lets authenticated customers read and update only their own profile name; profile creation is restricted to the trigger. Account email remains in Supabase Auth. The customer address book stores multiple addresses per user, with at most one optional default address and row-level policies restricting each customer to their own rows. PIN codes are validated for six-digit format; they are not checked against the separate `service_areas` table.

The booking migration adds `public.cook_profiles` and `public.customer_bookings`. Cook profiles are inactive by default, and the migration/seed data inserts no cook records. The cook-onboarding migration adds private `cook_applications`: phone OTP registration creates a pending application from validated form metadata, and applicants can read only their own status. Legacy applications retain optional email and email-verification data; new applications are approved only after the Auth phone is confirmed. Admin approval/rejection runs through a service-role-only database function and atomically creates the active cook profile. Admin pages and actions additionally enforce the server-side `ADMIN_PHONES` allowlist for OTP sessions, with a temporary email allowlist fallback for existing accounts. Cook RLS permits an approved cook to read only confirmed bookings assigned to their Auth user ID and the addresses referenced by those bookings. Customers can read active profiles but cannot write either table directly. `find_available_cooks` exposes profiles matching the signed-in customer's address and requested time across all supported cuisines; it also excludes overlapping confirmed bookings. `find_available_cooks_for_reschedule` excludes the booking being moved while checking the remaining schedule. New bookings do not record a cuisine preference, while existing bookings retain their stored cuisine. Customers choose a party size from one to eight; the database stores it and derives a 60-, 90-, 120-, or 150-minute booking duration for availability checks. `create_customer_booking_with_menu_and_party_size` revalidates active dish/extra IDs and stores a name-and-dietary snapshot in `customer_bookings.selected_items`. Auto-assignment orders eligible cooks by their count of confirmed bookings and stable profile ID. Customer cancellation retains the booking row with `status = 'cancelled'`; cancellation and rescheduling are restricted to at least two hours before the next scheduled visit in Asia/Kolkata. Rescheduling applies to the whole recurring series, rechecks cook availability atomically, and keeps the existing cook when available. Payment processing is not implemented.

The food catalogue uses `catalogue_meals`, `catalogue_subcategories`, canonical `catalogue_dishes`, the `catalogue_meal_dishes` join table, and a separate `catalogue_extras` table. Canonical dish identity is case-insensitive trimmed name; uniqueness constraints prevent duplicate dish and meal-mapping rows. The dietary check allows only `vegetarian`, `egg`, and `non_vegetarian`. Accompaniments and beverages stay separate from dishes because the source groups optional extras without assigning a finer subtype. `sync_food_catalogue(jsonb)` validates and idempotently syncs the JSON source; its execute privilege and table write grants are restricted to `service_role`. Anonymous and authenticated clients can read only active meals, categories, dishes, mappings, and extras. The catalogue contains no price, serving-size, ingredient, allergen, or preparation-time data.

The committed source is `docs/rasoigo-food-catalogue-pune.json`. Regenerate the SQL seed after editing it with `pnpm catalogue:seed:generate`; `supabase/config.toml` loads that generated seed after the general local seed. Database tests are under `supabase/tests/` and run with `pnpm test:db`.

A subsequent migration creates a private `profile-photos` Storage bucket. Authenticated Storage policies require the first object path segment to match `auth.uid()`, so a user's files must be stored under `<user-id>/<filename>`.

Migrations are the source of truth. Add changes as new timestamped SQL files rather than editing an already-applied migration. Review grants, RLS policies, defaults, and destructive operations before applying schema changes to any hosted database.
Cook earnings use a per-database cutover stored in `cook_earnings_policy`. Visits scheduled to start from that point are included in estimated earnings only when both the start and finish are recorded. Earlier schedule-based estimates remain separate; like the previous calculation, they use current booking schedules and prices rather than immutable payout records. The cutover does not change `cook_payouts`.

