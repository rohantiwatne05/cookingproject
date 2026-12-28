# Prompt: Cook leave for scheduled visits

Implement a leave-request workflow for RasoiGo cooks. Do not implement WhatsApp notifications in this phase.

## Before starting

- Inspect the current code, migrations, tests, and uncommitted changes. Preserve existing data; do not reset the database.
- Review the existing cook booking-support flow, admin support flow, recurring schedules, visit records, and earnings calculation. Reuse existing patterns where appropriate.
- The system currently assigns a cook to the entire booking rather than to individual occurrences. Do not change an entire recurring series when handling leave for specific dates.
- Confirm with the user whether leave affects all assigned visits, including one-time bookings, or recurring visits only.
- Confirm whether admin should arrange replacements or cancellations outside the app and record outcomes, or actually reassign or cancel individual visits in the app. Clarify replacement earnings and customer consent before implementing reassignment.

## Desired workflow

1. Add an **Apply for leave** area in the cook portal. Let a cook request one date or a date range and optionally give a general reason. Do not require medical details.
2. Show the cook the request status and admin's response. For urgent same-day leave, clearly advise the cook to contact admin directly.
3. Give admin a review queue with the affected scheduled visits and dates. Admin can approve or decline requests and record the reason or response.
4. On approval, show affected customers the status and the outcome for their visits in the portal. Do not imply a replacement or cancellation is confirmed until admin records the appropriate outcome.
5. Handle each affected occurrence separately. Other dates in a recurring series must continue unchanged.
6. Prevent an absent cook from earning for a visit they did not perform. Base earnings on the established confirmed-visit rules, keep historical schedule-based estimates separate, and do not silently alter past payouts.
7. Record leave requests, decisions, reviewers, timestamps, and visit outcomes. Distinguish approved leave from an unexpected absence and from a completed visit.

## Reliability and verification

- Enforce cook ownership and admin authorization in the database and server actions. Customers must see only information relevant to their own visits; do not expose the cook's private reason.
- Define and validate date boundaries in Asia/Kolkata, overlapping requests, same-day requests, requests with no affected visits, schedule changes, and requests that overlap started or completed visits. Ask the user about any unresolved business rules rather than assuming.
- Handle concurrent reviews and duplicate submissions safely. Preserve the audit trail without inventing visit start or finish times.
- Use existing responsive, accessible portal components and provide loading, empty, pending, error, and success states.
- Add focused database and application tests for authorization, leave dates, approval and rejection, recurring occurrences, customer visibility, earnings, and concurrency.
- Run relevant tests, typecheck, lint, and build. Document deployment requirements and anything that could not be verified.
