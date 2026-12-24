# RISE v2.1 — RasoiGo Intelligent Scheduling Engine
## Updated Scheduling & Dynamic Visit Duration Specification

**Version:** 2.1  
**Status:** Updated  
**Core capacity:** 480 minutes per cook per working day  
**Working pattern:** 6 working days per week, with 1 weekly off

---

## 1. Purpose

RISE (RasoiGo Intelligent Scheduling Engine) manages cook allocation, visit scheduling, recurring bookings, daily capacity, cook continuity and replacement handling.

It supports three booking types:

1. One-time booking
2. Weekly booking
3. Monthly booking

All booking types must use the same core scheduling and capacity-validation rules.

## 2. Booking types

### 2.1 One-time booking

- Customer selects a date and preferred time.
- Customer selects one or more meals:
  - Breakfast
  - Lunch
  - Evening snacks / High tea
  - Dinner
- Customer selects individual dishes.
- Each selected meal is a separate visit at its own time.
- System calculates visit duration using household size and dish count.
- System checks cook availability, travel feasibility and daily capacity.
- No recurring schedule is generated.

### 2.2 Weekly booking

Customers choose:

**Once per day**
- 6 visits per week.
- Lunch OR Dinner.

**Twice per day**
- 12 visits per week.
- Lunch AND Dinner.
- Two separate visits per day.

Rules:
- Six working days per week.
- Each weekly subscription period lasts 7 days from its start date.
- RasoiGo assigns the cook's weekly off based on operational availability.
- The weekly off is communicated before confirmation.
- Strict primary cook continuity.
- Replacement cooks are permitted only for affected visits when necessary.
- Validate the complete recurring schedule before confirmation.

### 2.3 Monthly booking

Monthly bookings use the same scheduling rules and visit-generation engine as weekly bookings.

**Once per day:** 6 visits per week, Lunch OR Dinner.

**Twice per day:** 12 visits per week, Lunch AND Dinner.

Rules:
- Six working days per week.
- One RasoiGo-assigned weekly off.
- Strict primary cook continuity.
- Subscription dates determine the actual visits generated.
- Each monthly subscription period runs for one calendar month from the chosen
  start date. Renewals remain anchored to that date; shorter months use their
  last day when necessary.
- Renewal, cancellation and billing cycles must be configurable.

The billing cycle must not be assumed to be a fixed 30-day cycle without a separate business decision.

---

## 3. Dynamic visit duration — Updated rules

Visit duration is determined by:
- Household size.
- Number of selected dishes.

The system must use a configurable duration matrix rather than a fixed 60-minute assumption.

| Household size | Number of dishes | Allocated duration |
|---|---:|---:|
| 1–2 people | 2 | 60 minutes |
| 3–4 people | 2 | 90 minutes |
| 4–5 people | 3 | 120 minutes |
| 5–6 people | 3 | 150 minutes |
| 6–7 people | 4 | 210 minutes |
| 7–8 people | 5 | 240 minutes |

### 3.1 Explicit boundary rule

**Exactly 5 people with 3 dishes = 120 minutes.**

This is an explicit exception to the overlapping 5–6 people rule.

The matching priority must be:

1. Check for an exact household-size and dish-count exception.
2. If an exception exists, use its duration.
3. Otherwise, find one valid matching duration rule.
4. If no unique matching rule exists, do not invent a duration. Send the booking for operational review.

### 3.2 Unsupported combinations

If a household/dish combination is not covered by a valid rule, the system must:
- Avoid automatic duration estimation.
- Avoid automatic cook allocation.
- Return a clear operational-review status.
- Allow an authorised administrator to configure or approve a duration.

For example, exactly 5 people with 2 dishes currently has no defined duration rule and must not be assigned an assumed duration.

### 3.3 Visit-specific duration

Duration is calculated independently for every meal visit.

For example:
- Lunch: 3 dishes, 4 people = 120 minutes.
- Dinner: 2 dishes, 3 people = 90 minutes.

The system must not assume lunch and dinner have identical durations.

---

## 4. Cook daily capacity

Each cook has a maximum working capacity of:

**8 hours = 480 minutes per working day.**

The capacity calculation must include:

- Allocated cooking duration.
- Travel time between customer locations.
- Transition and operational buffer time.

Until an actual travel-time solution is implemented, use an estimated
20 minutes per trip between customer visits. Replace this estimate when the
travel-time solution is available.
Add a 6-minute transition buffer for each scheduled visit.

Formula:

`Total Daily Workload = Cooking Minutes + Travel Minutes + Buffer Minutes`

`Remaining Capacity = 480 - Total Daily Workload`

A cook cannot receive another visit if the resulting workload exceeds 480 minutes.

Example:

| Visit | Cooking duration |
|---|---:|
| Customer A | 60 min |
| Customer B | 90 min |
| Customer C | 120 min |
| Customer D | 90 min |
| Total cooking | 360 min |
| Remaining for travel and buffers | 120 min |

The cook can accept this schedule only if all travel and transition time fits within the remaining 120 minutes.

Do not assume that a cook can serve a fixed number of customers per day.

---

## 5. Scheduling workflow

The booking workflow must follow this order:

1. Customer selects booking type.
2. Customer provides household size.
3. Customer selects individual dishes.
4. System counts selected dishes.
5. System identifies the applicable duration rule.
6. System calculates allocated visit duration.
7. System calculates booking price.
8. System finds eligible cooks.
9. System checks meal windows and preferred time.
10. System validates daily capacity.
11. System validates travel feasibility.
12. System validates recurring availability, where applicable.
13. System reserves the schedule.
14. System confirms booking after successful validation and payment flow.

The frontend must display the calculated duration and price before final confirmation.
Admins can update prices from the dashboard. Price changes apply to new bookings
and renewals, not to an already confirmed booking period.
For each plan, admin sets an hourly cooking rate. Calculate the total from the
sum of scheduled cooking durations and round the final total to a whole rupee.
Travel and buffer minutes count toward cook capacity, not the customer price.

---

## 6. Weekly off allocation

RISE must assign one weekly off per cook.

The allocation engine should consider:
- Customer demand by weekday.
- Existing cook workload.
- Backup cook availability.
- Geographic demand.
- Recurring booking commitments.

Choose the feasible off day with the lowest operational impact.

A cook's weekly off must be treated as an unavailable day during schedule generation.

---

## 7. Cook continuity and replacement

For weekly and monthly bookings:

- Assign one primary cook for the recurring schedule.
- Preserve strict cook continuity.
- Do not change the primary cook unnecessarily.
- If the primary cook is unavailable, allocate an approved replacement only for affected visits.
- Validate replacement skills, availability, travel and capacity.
- Record every replacement in assignment history.
- Notify the customer about the affected visit.

---

## 8. Database structure

Inspect the existing Release 1.0.1 database before changing anything. Extend existing tables and reuse existing entities wherever possible.

### Duration rules

Suggested `duration_rules` fields:

- id
- min_people
- max_people
- dish_count
- duration_minutes
- priority
- is_exact_match
- active
- version
- created_at
- updated_at

Support explicit exceptions for boundary cases.

### Booking fields

Ensure the booking data can store:

- household_size
- selected_dish_count
- allocated_visit_duration_minutes
- duration_rule_id
- duration_rule_version

### Visit fields

Each generated visit should retain:

- booking_id
- customer_id
- cook_id
- visit_date
- meal_type
- start_time
- end_time
- estimated_duration
- travel_duration
- buffer_duration
- status
- is_replacement

### Cook schedule fields

Maintain:

- cook_id
- schedule_date
- is_working_day
- weekly_off
- daily_capacity_minutes
- booked_minutes
- available_minutes
- status

These are conceptual fields; follow existing database naming conventions and avoid duplicate tables.

---

## 9. Core scheduling services

Implement or extend the existing equivalent services:

- `calculateVisitDuration()`
- `matchDurationRule()`
- `generateIndividualVisits()`
- `generateRecurringSchedule()`
- `allocateWeeklyOff()`
- `findEligibleCooks()`
- `validateCookCapacity()`
- `validateTravelFeasibility()`
- `allocatePrimaryCook()`
- `allocateReplacementCook()`
- `calculateBookingPrice()`

Duration calculation must be independent of cook allocation and pricing.

---

## 10. API responsibilities

Reuse existing API conventions and endpoints where available.

Logical operations:

- `POST /bookings/validate`
- `POST /bookings/availability`
- `POST /bookings/price`
- `POST /bookings`
- `GET /bookings/{id}`
- `GET /bookings/{id}/visits`
- `POST /bookings/{id}/reschedule`
- `POST /bookings/{id}/cancel`
- `POST /subscriptions/{id}/renew`
- `GET /cooks/{id}/availability`

The backend is the source of truth for duration, pricing, capacity and availability.

---

## 11. Concurrency and booking protection

Before confirming any booking:

- Revalidate cook availability.
- Revalidate daily capacity.
- Prevent overlapping visits.
- Check travel feasibility.
- Lock or reserve relevant schedule slots transactionally.
- Prevent duplicate visit generation.
- Use idempotency for booking creation.
- Expire temporary reservations when payment is not completed within the configured period.

Frontend availability checks alone are not sufficient.

---

## 12. Required test cases

| Test | Expected result |
|---|---|
| 1–2 people, 2 dishes | 60 minutes |
| 3–4 people, 2 dishes | 90 minutes |
| 4 people, 3 dishes | 120 minutes |
| Exactly 5 people, 3 dishes | **120 minutes** |
| 6 people, 3 dishes | 150 minutes |
| 6–7 people, 4 dishes | 210 minutes |
| 7–8 people, 5 dishes | 240 minutes |
| 5 people, 2 dishes | Operational review |
| Unlisted combination | Operational review |
| 360 cooking minutes + 60 travel/buffer minutes | Accept if all other constraints pass |
| 360 cooking minutes + 120 travel/buffer minutes | Accept if all other constraints pass |
| More than 480 total minutes | Reject cook allocation |
| Primary cook unavailable for one visit | Allocate approved replacement for that visit only |

Also test weekly and monthly recurring bookings across weekly-off days, holidays, unavailable cooks and schedule conflicts.

---

## 13. Implementation requirements

Before coding:

1. Inspect the complete Release 1.0.1 repository.
2. Identify existing booking, pricing, authentication, payment and scheduling implementations.
3. Map the existing schema and API contracts.
4. Identify which components can be extended.
5. Prepare a migration plan.

During implementation:

- Preserve existing functionality.
- Do not rebuild the application from scratch.
- Do not hardcode duration rules in frontend components.
- Store duration rules in configurable backend/database records.
- Version duration rules so existing bookings retain their original allocated durations.
- Keep pricing separate from scheduling.
- Generate recurring visits using the same scheduling engine for weekly and monthly bookings.

Do not claim implementation is complete until relevant automated tests pass.

---

**RISE v2.1 governing principle:** Every visit must have a validated duration, every cook must remain within 480 minutes of total daily workload, and every recurring booking must be feasible before confirmation.