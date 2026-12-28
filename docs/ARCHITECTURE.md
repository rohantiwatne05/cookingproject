# Architecture

RasoiGo is a website-only Next.js App Router application. Local development is the default: the Next.js app uses Supabase CLI services on the developer machine, and no production cloud credentials are required.

## Layers and boundaries

- `src/app/`: routes, layouts, metadata, and thin Route Handlers.
- `src/components/`: shared site chrome and accessible presentation components.
- `src/features/`: reserved for feature-specific UI and orchestration as workflows are introduced.
- `src/lib/validation/`: Zod schemas for environment and domain input.
- `src/lib/database/`: persistence-facing repositories; SQL and Supabase query details stay here.
- `src/lib/services/`: reserved for business rules that compose repositories. Route Handlers must call this layer rather than embedding business logic.
- `src/lib/supabase/`: server/browser Supabase clients using injected environment configuration.
- `src/types/`: shared and database-facing TypeScript types.
- `supabase/migrations/`: versioned PostgreSQL changes, including RLS and storage policy definitions.

The initial service-area Route Handler is intentionally thin: it delegates to the database repository. Customer and cook registration/sign-in use Supabase phone OTP by default, or email OTP when `EMAIL_OTP_ENABLED=true`. Email registration retains the phone number as unverified contact information. `LEGACY_PHONE_OTP_ENABLED=true` retains the phone sign-in option alongside email OTP. Registration creates a customer profile or private pending cook application through database triggers. Cook approval requires a confirmed email or verified phone. Admin OTP sign-in is restricted by server-side `ADMIN_PHONES` or `ADMIN_EMAILS` allowlists. Review actions use a server-only service-role client. Legacy email/password login remains available temporarily while existing accounts transition. The cook portal reads only that cook's confirmed bookings and the addresses attached to those bookings under row-level security; it shows selected menu items, service timing, and a live countdown. Customers can create, edit, remove, and choose a default saved address. The booking flow collects a service address, start time, and either a one-time date or recurring weekdays; party size determines service duration. Database functions recheck availability and reserve cooks atomically. Customers can cancel bookings while retaining their history or reschedule them until two hours before the next visit; changes to recurring bookings apply to the whole series, and the current cook is kept when available. Payments and booking notifications remain out of scope.

Supabase Auth owns OTP generation, expiry, verification, and sessions. Its signed Send SMS HTTP Hook calls the server-side `supabase/functions/send_sms` Edge Function, which validates the hook payload and delivers only Supabase's OTP through a Fast2SMS WhatsApp authentication template. The function verifies Standard Webhooks signatures and never logs phone numbers, OTPs, or provider credentials. No separate OTP table or verification flow is used. Local development uses a fixed Auth test number; real WhatsApp delivery requires the Edge Function server plus an active Fast2SMS WhatsApp Business phone number and approved template.

The public food catalogue at `/menu` reads active catalogue data through the typed database layer and offers meal tabs, dietary and subcategory filters, and independent dish/optional-extra selections. Its normalized schema and idempotent seed are derived from the committed Pune catalogue JSON. A security-definer sync function is executable only by `service_role`; RLS exposes active catalogue rows for read-only browsing. No pricing, packages, ingredient, allergen, serving-size, or cooking-time claims are included.

## Local services

Supabase CLI runs PostgreSQL, Auth, Storage, Studio, and local email capture in Docker containers. The app talks to the local API endpoint using `NEXT_PUBLIC_SUPABASE_URL` and the local anon key. Never expose the service-role key to browser code. Keep `.env.local` untracked.

Supabase Auth is enabled locally with six-digit email and phone OTPs and a 60-second resend interval. Local email is captured rather than sent externally. A local Send SMS Hook points to the Supabase Edge Function runtime. The Fast2SMS API key, WhatsApp Business phone-number ID, approved template name/language, and hook signing secret are server-only env values and must not be committed. Supabase Auth rate limits are enabled; production deployment must also configure CAPTCHA and WhatsApp user opt-in. The profile photo bucket is private, limited to common image formats and 5 MiB, with object policies restricting paths to the authenticated user's ID.

## Portability

Business logic uses framework-neutral TypeScript and PostgreSQL. Next.js Route Handlers can be hosted on any Node-compatible platform. Supabase Auth/Storage have local, self-hosted, and hosted deployment options; storage access is behind Supabase's API rather than Vercel Blob. Keep provider URLs and public keys in environment variables. See [CLOUD_MIGRATION.md](./CLOUD_MIGRATION.md) before choosing a production provider.
