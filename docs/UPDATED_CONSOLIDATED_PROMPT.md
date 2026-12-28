# RasoiGo – Unified RISE 2.0 Intelligence & Workforce Management Platform

Act as a senior software architect and full-stack engineer working on the existing RasoiGo application.

## OBJECTIVE

Consolidate the existing RISE 2.0 (RasoiGo Intelligent Scheduling Engine) and Workforce Management & Intelligent Hiring Dashboard into one unified intelligence platform.

Additionally, integrate Cook Leave & Day-Off Management into the same workforce engine.

This is an integration and enhancement task, NOT a complete rebuild.

The objective is to create one centralized intelligence system that manages:

1. Customer bookings and scheduling.
2. Intelligent cook allocation.
3. Cook availability and workforce management.
4. Cook leave and day-off management.
5. Workforce capacity planning.
6. Demand forecasting.
7. Intelligent hiring recommendations.
8. Location-based workforce optimization.
9. Operational analytics.

## 1. MANDATORY: INSPECT BEFORE IMPLEMENTING

Before modifying any code:

- Inspect the complete existing project structure.
- Identify the current RISE 2.0 implementation.
- Identify existing workforce management and hiring functionality.
- Review existing database schemas, APIs, services, components, scheduling logic and admin dashboard.
- Identify overlapping features, duplicate calculations and conflicting business rules.
- Review existing customer, cook and admin workflows.
- Identify existing Google Maps and travel-time integrations.

Preserve all working functionality, integrations, UI components and existing database records.

Reuse existing implementations wherever possible.

Do not create a second scheduling engine, duplicate workforce dashboard, parallel database structure or separate leave-management application.

If a feature already exists and works correctly, integrate it instead of rebuilding it.

## 2. UNIFIED RISE 2.0 ARCHITECTURE

RISE 2.0 must become the central intelligence engine responsible for:

- Booking management.
- Intelligent cook allocation.
- Availability management.
- Workforce capacity management.
- Leave management.
- Demand forecasting.
- Hiring recommendations.
- Location-based optimization.
- Operational analytics.

All modules must use consistent and shared booking, cook, availability, leave and scheduling data.

## 3. BOOKING AND INTELLIGENT COOK ALLOCATION

The system must consider:

- Booking date and requested start time.
- Actual cooking duration.
- Selected dishes and estimated preparation time.
- Customer household size.
- Cook working hours and existing assignments.
- Travel time between locations.
- Breaks, weekly offs and approved leaves.
- Geographic service coverage.

Example:

A customer requests a cook at 9:00 AM for 90–120 minutes.

RISE must calculate the complete assignment window, including travel time and necessary buffer, before allocating a cook.

Prevent overlapping bookings and unrealistic assignments.

Ensure that cooks who are on approved leave cannot be allocated.

Do not introduce customer-facing accept/decline functionality if it is not part of the existing business flow.

## 4. WORKFORCE MANAGEMENT

Provide real-time workforce visibility through the existing admin dashboard.

Include:

- Total registered cooks.
- Active and inactive cooks.
- Available and assigned cooks.
- Hourly availability.
- Shift-wise availability.
- Location-wise availability.
- Cook utilization.
- Attendance and weekly offs.
- Approved leave and absences.
- Overloaded and underutilized workforce.

The admin must understand exactly how many cooks are available and how many are required for every time window.

Distinguish between registered cooks, active cooks, scheduled cooks and genuinely available cooks.

## 5. COOK LEAVE & DAY-OFF MANAGEMENT

Integrate a complete Cook Leave Management module into the existing RISE 2.0 Workforce Management system.

### A. Cook Day-Off Requests

Cooks must be able to:

- Apply for a day off through their existing cook portal.
- Select the requested date.
- Select full-day leave.
- Provide an optional reason.
- View leave request status.
- View previous leave history.
- Cancel pending leave requests.

Request statuses:

- Pending.
- Approved.
- Rejected.
- Cancelled.

Start with full-day leave. Keep the architecture extensible for future half-day leave and multiple leave types.

### B. Admin Leave Management

Admin must be able to:

- View all leave requests.
- Approve or reject requests.
- Filter requests by date, cook and locality.
- View how many cooks have requested leave on a particular date.
- View upcoming approved leaves.
- See workforce capacity impact before approving a request.
- Override a capacity warning when operationally necessary, with a recorded reason.

### C. Automatic Workforce Availability Updates

When leave is approved:

- Mark the cook unavailable for the approved date.
- Exclude the cook from RISE scheduling and allocation for that date.
- Recalculate hourly and locality-wise workforce capacity.
- Recalculate demand versus available workforce.
- Update hiring and capacity recommendations when necessary.
- Ensure existing confirmed bookings are not silently cancelled or reassigned.

When leave is rejected or cancelled, update the relevant availability information correctly.

### D. Leave Conflict Detection

Before approving leave, check:

- Existing confirmed bookings.
- Scheduled assignments.
- Other approved leaves.
- Locality-wise workforce availability.
- Expected demand for that date.
- The configured 20% reserve buffer.

If approving leave creates a workforce shortage, clearly show:

- Affected date.
- Affected locality.
- Affected time windows.
- Available cooks.
- Required cooks.
- Expected shortage.
- Potential impact on bookings.

Do not silently approve leave that creates critical shortages. Require an explicit admin override.

### E. Leave Dashboard

Integrate these elements into the existing Workforce Management dashboard:

- Today's absent cooks.
- Pending leave requests.
- Upcoming approved leaves.
- Leave calendar.
- Locality-wise leave overview.
- Leave-related workforce shortages.
- Impact on upcoming bookings.

Maintain leave history and audit logs.

Pending leave requests must not automatically make cooks unavailable. Only approved leave should block scheduling.

## 6. INTELLIGENT HIRING ENGINE

Use the following approved business rule:

**Initial workforce reserve buffer = 20%.**

Formula:

Required Workforce = Forecasted Peak Concurrent Cook Demand × 1.20

Always round up to the next whole cook.

Calculate demand using actual overlapping service windows, not total daily bookings.

Example:

- Forecasted concurrent demand: 20 cooks.
- Reserve buffer: 20%.
- Required workforce: 24 cooks.
- Currently available workforce: 18 cooks.
- Recommended additional hiring: 6 cooks.

The engine must generate hiring recommendations based on:

- Locality.
- Time window.
- Day of the week.
- Expected booking volume.
- Existing workforce availability.
- Recurring bookings.
- Approved leaves.
- Travel constraints.
- Workforce utilization.

Generate 7-day, 15-day and 30-day hiring forecasts.

The 20% reserve must be configurable in the admin system, with 20% as the initial default.

Do not recommend hiring merely because of temporary booking fluctuations. Consider sustained capacity shortages and forecast confidence.

Approved leaves must be considered in workforce capacity and future hiring calculations.

Avoid double-counting cooks who are already unavailable due to leave, weekly offs or other assignments.

## 7. LOCATION INTELLIGENCE

Support RasoiGo's existing launch locations:

- Kharadi.
- Keshav Nagar.
- Magarpatta.

Provide locality-wise:

- Customer demand.
- Workforce availability.
- Hourly capacity.
- Approved leave impact.
- Capacity shortages.
- Hiring recommendations.
- Cook utilization.

Reuse the existing Google Maps integration and travel-time calculation functionality.

Do not introduce another Maps integration.

## 8. UNIFIED ADMIN DASHBOARD

Consolidate all features into the existing admin interface.

Organize the platform into these sections:

1. Operations Overview.
2. Live Booking & Scheduling.
3. Workforce Management.
4. Cook Leave Management.
5. Hourly Capacity Planning.
6. Demand Forecasting.
7. Intelligent Hiring Recommendations.
8. Location-wise Analytics.
9. Workforce Performance.

The dashboard should clearly communicate:

- How many bookings are expected.
- How many cooks are required.
- How many cooks are available.
- How many cooks are on approved leave.
- Which time slots have shortages.
- Which localities need additional cooks.
- How many cooks should be hired.
- Whether the current workforce can support additional customers.

Avoid unnecessary dashboard duplication and excessive visual complexity.

## 9. TECHNICAL AND DATA REQUIREMENTS

- Reuse the existing technology stack and coding conventions.
- Reuse existing database tables and API endpoints wherever possible.
- Introduce new schema changes only when genuinely necessary.
- Maintain existing authentication and role-based permissions.
- Keep scheduling, leave, workforce and capacity calculations in reusable backend services.
- Ensure calculations are consistent between backend APIs and dashboard displays.
- Handle timezone correctly using existing application conventions.
- Add appropriate validation and error handling.
- Prevent duplicate leave requests for the same cook and date.
- Prevent leave approval and booking allocation race conditions.
- Ensure all leave approvals and administrative overrides are auditable.
- Avoid hardcoded workforce counts, booking volumes and hiring recommendations.
- Do not break existing customer or cook workflows.
- Ensure scalability for future expansion to additional Pune localities.

## 10. CONFLICT RESOLUTION RULES

If existing implementations or previous requirements conflict:

1. Preserve working production functionality.
2. Prefer existing implemented business logic over creating parallel implementations.
3. Use the 20% reserve buffer as the approved workforce hiring rule.
4. Consolidate duplicate features into one implementation.
5. Integrate leave management with existing cook availability rather than maintaining a separate availability system.
6. Preserve existing customer and cook experiences unless changes are essential.
7. Do not delete existing data, APIs or components without confirming they are redundant and safely replaceable.

Do not assume missing functionality exists. Inspect and verify it.

## 11. TESTING AND VALIDATION

After implementation, test:

- Normal booking allocation.
- Overlapping booking prevention.
- Travel-time-aware scheduling.
- Hourly workforce calculations.
- The 20% reserve calculation.
- Location-wise hiring recommendations.
- Recurring booking demand.
- Cook leave application.
- Leave approval and rejection.
- Pending leave not blocking availability.
- Approved leave blocking scheduling.
- Leave cancellation.
- Leave conflicts with confirmed bookings.
- Capacity recalculation after leave approval.
- Hiring recommendations incorporating approved leave.
- Dashboard data consistency.
- Existing customer and cook workflows for regressions.

## 12. FINAL IMPLEMENTATION REPORT

After completing the work, provide:

1. Existing components reused.
2. Components consolidated.
3. New components introduced.
4. Database changes.
5. APIs modified or added.
6. Booking and scheduling changes.
7. Workforce and hiring logic implemented.
8. Leave management functionality implemented.
9. Tests performed and results.
10. Remaining limitations or pending work.

## MOST IMPORTANT INSTRUCTIONS

This is an existing RasoiGo application.

Do not rebuild the application or replace the existing RISE 2.0 implementation.

First understand the existing codebase, then consolidate all functionality into one cohesive intelligence platform.

Avoid unnecessary refactoring, duplicate code, duplicate APIs, duplicate database structures and unnecessary dependencies.

Prioritize minimum code changes, maximum reuse, data consistency and production stability.

Implement incrementally and keep the existing application functional throughout the integration.