# Prompt: Cook absence and missed visit codes

Implement RasoiGo's missed-start, cook-absence, and missing-finish-code workflow after the approved WhatsApp booking template and connectivity are available.

## Before starting

- Inspect the current code, migrations, tests, and uncommitted changes. Preserve existing data and do not reset the database.
- Confirm the approved template name, language, parameters, delivery setup, and customer consent for booking messages. Do not request or expose secrets in the conversation.
- Use Supabase Cron for scheduled checks, as previously selected. Verify the deployed project's capabilities and document setup.
- The cook earnings screen has a partial verified-visit calculation and a cutover migration. Review and integrate this work rather than duplicating it. The customer confirmation, admin closure, absence handling, and WhatsApp scheduling were not implemented when this prompt was written.

## Required behaviour

1. A visit must not be treated as started or earn money merely because its scheduled time has passed.
2. If the cook has not entered the start code 15 minutes after the scheduled start, ask the customer in the portal and via WhatsApp whether the service has started.
3. If the customer confirms the service started, record their confirmation separately from OTP verification. Allow the visit to proceed to finish confirmation. Do not invent an actual start time.
4. If the customer says the cook has not arrived or the service has not started, record the response and alert admin to contact the cook. A missed code or lack of response alone does not prove absence.
5. Support admin review of the outcome, including contacting the cook and discussing replacement or cancellation with the customer. Record the decision per visit. Before implementing automatic reassignment, cancellation, refunds, penalties, or no-response deadlines, clarify the business rules with the user.
6. If the finish code is missing, the cook can contact admin about the specific visit. After investigating, admin can close an eligible started visit with a required reason and an audit record. Distinguish admin closure from finish-code verification; do not invent an actual finish time.
7. New visit earnings should be calculated only after a valid start and finish or an eligible admin closure. An absent cook earns nothing for that visit. Keep earlier schedule-based estimates separate and clearly labelled; do not silently alter past payouts. Confirm replacement-cook earnings rules before implementing reassignment.
8. Show accurate visit status and history to the customer, cook, and admin. Handle recurring bookings per occurrence, not just per booking.

## Reliability and verification

- Use authoritative database time and Asia/Kolkata for scheduled visit boundaries. Handle the 15-minute boundary, late confirmations, concurrent OTP entry, repeated requests, and unprepared visits.
- Enforce ownership and admin authorization in the database and server actions. Preserve evidence of who confirmed or closed each visit and when, without storing OTPs in logs.
- Make scheduled notifications durable and idempotent, with explicit delivery failures, retries, and operational visibility. Respect messaging consent; do not claim delivery until confirmed by the provider.
- Use existing UI patterns and provide accessible loading, error, empty, and success states.
- Add focused database and application tests for authorization, recurring visits, the 15-minute threshold, customer responses, admin closure, race conditions, notification retries, and earnings separation. Mock messaging; do not send real WhatsApp messages in tests.
- Run the relevant tests, typecheck, lint, and build. Document deployment requirements and anything that could not be verified.
