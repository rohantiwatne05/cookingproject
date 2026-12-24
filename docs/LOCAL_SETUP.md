# Local setup

RasoiGo runs locally with Node.js, pnpm, Docker Desktop, and Supabase CLI. No Vercel account, production database, AWS account, or production credential is required.

## One-command setup on macOS or Linux

The repository includes a Bash bootstrap script that detects macOS, Linux, or
WSL, installs missing prerequisites where supported, prepares local environment
files, starts Supabase, applies migrations, and launches Next.js:

```bash
chmod +x scripts/start-app.sh
./scripts/start-app.sh
```

Each startup also idempotently ensures the local test accounts (admin, two
cooks, and two customers) and nine demo cook profiles for PIN 411001. The demo
profiles make booking readiness tests possible; three can prepare non-veg
dishes. Their fixed local OTP is `123456`. This seed runs only against the
local Supabase endpoint, does not reset the database, and leaves unrelated
records intact.

On macOS it uses Homebrew and Docker Desktop. On supported Linux distributions it
uses `apt`, `dnf`, or `yum` and Docker Engine. Installation may request `sudo`
access. WSL requires Docker Desktop with WSL integration enabled.

## Prerequisites

- Windows 10/11 with WSL 2 enabled (recommended for Docker Desktop).
- Docker Desktop installed, running, and using Linux containers.
- Node.js 20.9 or later (Node 22 LTS recommended).
- Git for Windows.
- Corepack (included with current Node.js releases) to activate the project's pinned pnpm version.

## Install

Open PowerShell in the cloned repository:

```powershell
corepack enable
corepack prepare pnpm@10.34.3 --activate
pnpm --version
pnpm deps:install
Copy-Item .env.example .env.local
Copy-Item supabase/functions/.env.example supabase/functions/.env
```

Supabase Auth generates, expires, verifies, and persists sessions for OTPs. Its signed Send SMS HTTP Hook calls the `send_sms` Edge Function, which forwards only Auth's 6-digit OTP to a Fast2SMS WhatsApp authentication template. The function verifies the [Standard Webhooks](https://www.standardwebhooks.com/) signature before reading the event. It does not generate codes, store OTPs, or log phone numbers, OTPs, or credentials.

The local Supabase config expects `SEND_SMS_HOOK_SECRET` in the environment used to start the CLI. Generate a local signing secret once, store it in the function env file, and set it in the current PowerShell session without printing it:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$hookSecret = "v1,whsec_" + [Convert]::ToBase64String($bytes)
$envPath = "supabase/functions/.env"
$envLines = Get-Content $envPath
$envLines = $envLines -replace "^SEND_SMS_HOOK_SECRET=.*$", ("SEND_SMS_HOOK_SECRET=" + $hookSecret)
Set-Content -Path $envPath -Value $envLines -Encoding Ascii
$env:SEND_SMS_HOOK_SECRET = $hookSecret
```

In later PowerShell sessions, reload the saved secret before running Supabase commands:

```powershell
$functionEnv = Get-Content supabase/functions/.env | ConvertFrom-StringData
$env:SEND_SMS_HOOK_SECRET = $functionEnv.SEND_SMS_HOOK_SECRET
```

Real WhatsApp delivery requires an activated Fast2SMS WhatsApp Business integration, a WhatsApp Business phone number, and an approved authentication template configured to accept the OTP in both its message body and URL button. Set these server-only values in `supabase/functions/.env`: `FAST2SMS_API_KEY`, `FAST2SMS_WHATSAPP_PHONE_NUMBER_ID`, `FAST2SMS_WHATSAPP_TEMPLATE_NAME`, and `FAST2SMS_WHATSAPP_TEMPLATE_LANGUAGE`. The template name and language must exactly match the approved Fast2SMS/Meta template. The Edge Function calls Fast2SMS's documented [WhatsApp authentication-template API](https://docs.fast2sms.com/reference/sendauthenticationtemplate); it does not use Fast2SMS to generate or verify codes. Users must opt in to receive WhatsApp authentication messages. See [Supabase Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook). Never commit the `.env` file or paste secrets into logs.

The local config contains fixed test numbers `+919876500001` and `+919876500002`, both using code `123456`. Auth does not send a WhatsApp message for these numbers, so they can be used without Fast2SMS or WABA configuration. Never use these fixed codes or numbers in production.

Supabase local Auth requires an enabled SMS provider even for fixed test numbers. The local config enables its Twilio provider with placeholder values only to turn on phone Auth; the Send SMS Hook is the configured delivery path, and these placeholder values are not used to send messages. Remove the local `[auth.sms.twilio]` placeholder block before pushing Auth config to production.

Start the local Supabase stack:

```powershell
pnpm supabase:start
pnpm db:status
```

To deliver real SMS locally, run the function in a separate PowerShell window and keep it open:

```powershell
pnpm exec supabase functions serve send_sms --no-verify-jwt
```

Supabase Auth reaches the local function at `http://host.docker.internal:54321/functions/v1/send_sms`. Local function serving requires Docker. Restart Supabase after changing `supabase/config.toml`.

Copy the local `API_URL` and `ANON_KEY` shown by `pnpm db:status` into `.env.local` using these names:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<local anon key shown by Supabase CLI>
```

For admin application review, also copy the local `SERVICE_ROLE_KEY` from `pnpm db:status` to `SUPABASE_SERVICE_ROLE_KEY`. Set `ADMIN_PHONES` in `.env.local` to a comma-separated list of administrator phone numbers in E.164 format (for example `+919876543210`). OTP requests are sent only to these numbers. The corresponding admin Auth users must have those phone numbers added to their Supabase accounts. For a fixed local OTP, add the number under `[auth.sms.test_otp]` in `supabase/config.toml` as well, then restart local Supabase and the Next.js dev server. `ADMIN_EMAILS` remains a temporary fallback for existing email/password admin accounts. Leave both allowlists empty to deny admin access. The service-role key is server-only: never use a `NEXT_PUBLIC_` name or commit it. Do not copy a production key here, and do not commit `.env.local`.

By default, new customer and cook accounts use phone OTP. Cook approval accepts
either a confirmed email or a verified phone. Existing email/password accounts
can continue using the temporary fallback; existing records and IDs are not
replaced.

### Email OTP

Set `EMAIL_OTP_ENABLED=true` in `.env.local` and restart the website to use
email OTP for customer and cook registration and for customer, cook, and admin
sign-in. Registration collects a mobile number for contact, but does not
verify that number. Admin email sign-in still requires `ADMIN_EMAILS`. Set
`LEGACY_PHONE_OTP_ENABLED=true` as well if existing phone users need the phone
sign-in option. Both flags default to `false`; existing users are not migrated
automatically.

Local Auth enables email confirmation and uses six-digit codes in both the
confirmation and magic-link templates. Restart local Supabase after changing
`supabase/config.toml` or the template; restarting does not require a database
reset. Open the local email capture service at http://127.0.0.1:54324 to read
codes. For an automated local test with an isolated temporary account, start
Supabase and run the following in PowerShell:

```powershell
$env:EMAIL_OTP_ENABLED = "true"
$env:RUN_LOCAL_EMAIL_OTP_E2E = "1"
pnpm exec playwright test tests/e2e/email-auth.spec.ts
```

The test needs a website server using the same flag, local Docker and Supabase;
it removes only its own test accounts and messages. The test includes a
60-second resend cooldown. See [CLOUD_MIGRATION.md](./CLOUD_MIGRATION.md) for
staging SES restrictions and activation prerequisites.

Apply migrations and development seed data:

```powershell
pnpm db:reset
```

This is destructive to the local Supabase database: it recreates the local schema, reapplies migrations, and reloads the seed. It does not affect a hosted database.

The food catalogue is seeded from `docs/rasoigo-food-catalogue-pune.json`. When updating that source, run `pnpm catalogue:seed:generate` before `pnpm db:reset`. The seed upserts canonical dishes and meal mappings, so it can also be safely run more than once.

Start the website in another PowerShell window:

```powershell
pnpm dev
```

## Local URLs

- Website: http://localhost:3000
- Supabase Studio: http://127.0.0.1:54323
- Supabase API: http://127.0.0.1:54321
- PostgreSQL: `127.0.0.1:54322`
- Inbucket local email capture: http://127.0.0.1:54324

## Daily use and checks

```powershell
pnpm supabase:start
pnpm db:migrate
pnpm dev
```

Stop Supabase when finished:

```powershell
pnpm supabase:stop
```

Validation commands:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm test:db
pnpm test:e2e
pnpm build
```

Install Playwright's browser once before E2E tests:

```powershell
pnpm exec playwright install chromium
```

## Troubleshooting

- **Docker is not running:** open Docker Desktop, wait for its engine to become ready, then retry `pnpm supabase:start`.
- **Port is already allocated:** stop the process using ports 3000, 54320–54324, then restart the affected service. Check Supabase CLI output for the exact conflicting port.
- **Website reports missing Supabase configuration:** verify `.env.local` exists in the repository root and has the local URL and anon key. Restart `pnpm dev` after editing it.
- **`pnpm` is not recognized:** rerun `corepack enable`, open a new terminal, and verify `pnpm --version`.
- **Database schema looks stale:** run `pnpm db:migrate`; if local test data can be discarded, `pnpm db:reset` reapplies migrations and seed data.
- **Catalogue changes are missing:** regenerate `supabase/catalogue/seed.sql` with `pnpm catalogue:seed:generate`, then run `pnpm db:reset` if local data may be discarded.
- **Auth emails are not delivered:** local emails are captured by Inbucket at http://127.0.0.1:54324; no external SMTP service is used.
- **The local test OTP does not work:** enter `123456` for `+919876500001` or `+919876500002`; test numbers are configured in `supabase/config.toml`.
- **Real phone codes are not delivered locally:** confirm the hook secret matches in the Supabase CLI environment and `supabase/functions/.env`, keep `supabase functions serve send_sms --no-verify-jwt` running, and check Fast2SMS WhatsApp activation, phone-number ID, and approved template configuration. The API key must be available to the Edge Function, not the browser.
- **Admin cannot open cook verification:** confirm `ADMIN_PHONES` includes the signed-in phone or that the legacy account email is in `ADMIN_EMAILS`, and `.env.local` contains the local `SUPABASE_SERVICE_ROLE_KEY`; then restart `pnpm dev`.
- **Playwright cannot find Chromium:** run `pnpm exec playwright install chromium` once, then rerun `pnpm test:e2e`.

## Production WhatsApp OTP checklist

1. Deploy the Edge Function with JWT verification disabled for the webhook endpoint: `pnpm exec supabase functions deploy send_sms --no-verify-jwt`.
2. Set `FAST2SMS_API_KEY`, `FAST2SMS_WHATSAPP_PHONE_NUMBER_ID`, `FAST2SMS_WHATSAPP_TEMPLATE_NAME`, `FAST2SMS_WHATSAPP_TEMPLATE_LANGUAGE`, and a separate production `SEND_SMS_HOOK_SECRET` in the Supabase project secrets manager. Configure the matching `https://<project-ref>.supabase.co/functions/v1/send_sms` URL and the exact same production hook secret in Supabase Auth. Do not reuse the local signing secret.
3. Confirm the WhatsApp Business phone number is active and the authentication template is approved with a body OTP variable and URL button OTP parameter. Match the template name and language exactly; collect and retain appropriate user opt-in.
4. Configure production Auth rate limits and CAPTCHA. Test provider errors and review logs to ensure no OTPs, phone numbers, or credentials are recorded.
5. Remove `[auth.sms.test_otp]` and the local `[auth.sms.twilio]` placeholder block before pushing configuration. A known fixed OTP can authenticate as its test number; the production phone provider should be enabled in the hosted Auth settings with the Send SMS Hook configured.

The hook integration follows Supabase's [Auth Hooks guide](https://supabase.com/docs/guides/auth/auth-hooks) and [local Edge Function guide](https://supabase.com/docs/guides/functions/quickstart). Keep the existing email/password fallback available for legacy accounts that do not yet have a verified phone identity.
