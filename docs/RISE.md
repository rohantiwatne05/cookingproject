# GitHub Copilot — Implement RasoiGo Intelligent Scheduling Engine (RISE)

You are working on the existing RasoiGo release 1.0.1 codebase.

Your task is to implement a production-ready Cook Scheduling and Intelligent Allocation Engine.

## 1. Mandatory first step: Inspect the existing codebase

Before making any changes:

- Inspect the complete project structure.
- Identify frontend and backend architecture.
- Identify existing database, ORM and migrations.
- Inspect customer, cook, booking, authentication and payment modules.
- Identify existing API conventions and shared components.
- Identify existing notification and background-job systems.
- Reuse existing architecture and dependencies wherever possible.

Do not rewrite working modules.
Do not introduce duplicate booking systems.
Do not change existing UI or business functionality unnecessarily.

Provide an implementation plan and identify files that need modification before coding.

## 2. Business rules

Implement the following fixed decisions:

- Average cooking visit: 60 minutes.
- Maximum daily cook working time: 420 minutes.
- RasoiGo operates seven days a week.
- Cooks can serve breakfast, lunch, high tea and dinner.
- Meal coverage is flexible based on cook availability and demand.
- Customers can select their preferred cook.
- Preferred cook continuity is strict.
- Automatic backup allocation is allowed only when necessary and according to customer-approved policy.
- Travel time between customer visits counts as working time.
- Confirmed recurring bookings have priority over new bookings.

Keep daily and weekly working limits configurable.

## 3. Preferred Cook Commitment

Implement a permanent distinction between:

- preferred_cook_id
- assigned_cook_id

Never overwrite the preferred cook when allocating a backup.

For recurring bookings:

- Generate individual service visits.
- Reserve the preferred cook's capacity for each date.
- Preserve preferred cook assignments.
- Allow backup allocation only for affected visits.
- Restore the preferred cook when available again.
- Maintain complete assignment history.

## 4. Capacity engine

Implement:

total_work_minutes =
cooking_minutes +
travel_minutes +
buffer_minutes

Enforce:

total_work_minutes <= 420

Support:
- Configurable visit duration.
- Travel estimation.
- Operational buffers.
- Date-specific availability.
- Time overlap checks.
- Weekly duty safeguards.
- Meal-window availability.

Do not use a simple booking-count limit as the capacity calculation.

## 5. Database

Create or extend the appropriate models and migrations for:

- cooks
- cook_availability
- cook_availability_exceptions
- customers
- recurring_bookings
- service_visits
- cook_daily_capacity
- cook_schedule_reservations
- cook_assignment_history
- service_zones
- cook_skills
- travel_estimates
- schedule_events

Follow existing project naming conventions and avoid duplicate tables.

Add proper indexes, foreign keys, unique constraints and database-level protection against overlapping reservations.

## 6. Allocation engine

Implement this allocation priority:

1. Existing confirmed recurring commitment.
2. Customer-selected preferred cook.
3. Alternative timing within customer-approved window.
4. Eligible backup cook.
5. Customer notification and resolution.

Backup ranking:

- Geographical proximity: 30%.
- Remaining capacity: 25%.
- Customer preferences and cook skills: 20%.
- Travel time: 15%.
- Customer rating: 10%.

Apply hard eligibility constraints before scoring.

## 7. Booking transaction safety

Implement:

- PostgreSQL transactions.
- Row-level locking.
- Atomic capacity reservations.
- Overlap prevention.
- Idempotency keys.
- Temporary booking holds.
- Hold expiration.
- Safe rollback on failure.

Never confirm a booking before successful capacity reservation.

## 8. APIs

Implement using existing API conventions:

- POST /api/scheduling/availability
- POST /api/scheduling/preview
- POST /api/bookings/recurring
- POST /api/bookings/one-time
- GET /api/cooks/{id}/schedule
- GET /api/cooks/{id}/capacity
- POST /api/scheduling/reassign
- PATCH /api/bookings/{id}/preferences
- POST /api/scheduling/recalculate
- GET /api/admin/scheduling/overview

Validate all inputs and implement appropriate authorization.

## 9. Admin functionality

Create or extend the operations dashboard to show:

- Cook daily schedules.
- Meal-wise allocations.
- Total cooking minutes.
- Travel minutes.
- Buffer minutes.
- Remaining capacity.
- Preferred cook fulfilment.
- Backup allocations.
- Scheduling conflicts.
- Cook availability exceptions.

Allow authorised admins to perform manual reassignment with audit history.

## 10. Testing

Write automated unit, integration and concurrency tests.

Cover:

- 420-minute daily limit.
- Overlapping bookings.
- Recurring booking consistency.
- Backup allocation.
- Customer time restrictions.
- Cook leave.
- Simultaneous booking requests.
- Reservation expiry.
- Cancellation and capacity release.
- Travel-time calculations.
- Assignment history.

## 11. Development constraints

- Preserve existing release 1.0.1 functionality.
- Do not break authentication or payment integration.
- Do not hardcode service areas, cook availability or meal windows.
- Do not use mock data in production logic.
- Do not silently change customer-selected cooks.
- Do not silently change confirmed booking times.
- Do not introduce AI-based allocation where deterministic rules are sufficient.
- Add appropriate logging and error handling.

## 12. Development sequence

Implement in separate, reviewable stages:

A. Architecture inspection and implementation plan.

B. Database models and migrations.

C. Capacity calculation engine.

D. Cook availability and recurring booking reservation.

E. Preferred cook continuity and backup allocation.

F. Travel-time and route integration.

G. Admin scheduling dashboard.

H. Automated tests and documentation.

After each stage:

- Run relevant tests.
- Report changed files.
- Report completed functionality.
- Report remaining work.
- Fix regressions before proceeding.

Do not claim a feature is complete until its implementation and tests are verified.

The final result must be a reliable, transaction-safe RasoiGo scheduling engine that protects customer cook selection while optimising cook utilisation and daily working hours.