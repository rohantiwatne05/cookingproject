# RasoiGo – Workforce Management & Intelligent Hiring Dashboard

Build a complete Workforce Management module inside the existing RasoiGo Admin Portal.

## IMPORTANT DEVELOPMENT INSTRUCTIONS

1. First inspect the existing codebase, architecture, framework, database, authentication, cook management, booking engine and admin dashboard.
2. Reuse existing components, APIs, database tables and business logic wherever possible.
3. Do not rebuild existing functionality.
4. Avoid unnecessary dependencies, duplicate APIs and database migrations.
5. Follow the existing UI design system.
6. Optimize implementation to minimize GitHub Copilot credits.
7. Implement production-ready functionality, not static mockups.
8. Do not modify unrelated modules.

# 1. BUSINESS RULES

Customer operating hours:
- Opening: 06:00 AM
- Closing: 09:00 PM

Cook working rules:
- Maximum 8 working hours per day.
- Each cook can configure two availability windows.
- Windows can be flexible.
- Windows cannot overlap.
- Combined daily availability cannot exceed 8 hours.
- Availability can differ by weekday.
- Cooks must be able to update future availability.
- Existing confirmed bookings must be respected.

Example:

Cook A:
- Window 1: 06:00 AM – 10:00 AM
- Window 2: 05:00 PM – 09:00 PM
- Total availability: 8 hours.

Do not enforce fixed shifts on cooks.

# 2. OPERATIONAL REPORTING WINDOWS

Divide customer operating hours into five reporting windows:

W1: 06:00 AM – 09:00 AM
W2: 09:00 AM – 12:00 PM
W3: 12:00 PM – 03:00 PM
W4: 03:00 PM – 06:00 PM
W5: 06:00 PM – 09:00 PM

IMPORTANT:
These are reporting intervals, NOT mandatory cook shifts.

A cook's availability can cross multiple reporting windows.

Count a cook in each relevant window based on actual bookable capacity.

# 3. WORKFORCE RESERVE BUFFER – 20%

Configure the initial workforce reserve buffer as 20%.

This must be configurable by authorized administrators.

Formula:

Target Workforce = CEILING(Expected Required Cooks × 1.20)

Hiring Gap = MAX(0, Target Workforce - Currently Bookable Cooks)

Example:

Expected Required Cooks = 20
Reserve Buffer = 20%
Target Workforce = 24
Currently Bookable Cooks = 16
Additional Cooks Required = 8

Apply this calculation independently to:
- Each operational window.
- Each locality.
- Each operating date.

Do not add the reserve buffer twice.

# 4. ADMIN WORKFORCE DASHBOARD

Create a new admin navigation item:

Workforce Management

Dashboard KPI cards:

- Total Active Cooks.
- Scheduled Cooks.
- Bookable Cooks.
- Cooks Currently Working.
- Expected Customer Demand.
- Required Workforce.
- Available Capacity.
- Additional Cooks Required.
- Workforce Coverage Percentage.

Add filters:
- Date.
- Locality.
- Operational Window.
- Cook Status.

# 5. TIME-WINDOW CAPACITY ANALYSIS

Create a table with:

- Operational Window.
- Total Registered Cooks.
- Scheduled Cooks.
- Currently Bookable Cooks.
- Expected Required Cooks.
- 20% Reserve Capacity.
- Target Workforce.
- Hiring Gap.
- Coverage Percentage.
- Status.

Status indicators:

GREEN: Workforce meets target.
YELLOW: Workforce covers expected demand but not reserve target.
RED: Workforce is insufficient for expected demand.

Display visual charts showing workforce availability versus expected demand.

# 6. BOOKING-DURATION-BASED AVAILABILITY ENGINE

This is a critical requirement.

Never count cooks as available merely because their shift overlaps a reporting window.

The entire requested booking duration must fit inside the cook's availability.

Example:

Cook availability: 06:00 AM – 10:00 AM.

Customer requests:
- 09:00 AM for 90 minutes: Not available.
- 09:00 AM for 120 minutes: Not available.
- 08:00 AM for 90 minutes: Available, subject to other constraints.

Search all eligible cooks before declaring a slot unavailable.

Consider:
- Cook availability windows.
- Existing confirmed bookings.
- Cooking duration.
- Travel time between customer locations.
- Cook service eligibility.
- Locality and service area.
- Cook status.
- Breaks and schedule exceptions.

Use 30-minute intervals for internal capacity calculations.

The booking engine must prevent double bookings and validate capacity transactionally.

# 7. LOCATION-WISE WORKFORCE ANALYSIS

Support the initial RasoiGo launch localities:

- Kharadi.
- Keshav Nagar.
- Magarpatta.

Display a location-wise comparison:

Locality | Window | Bookable Cooks | Expected Demand | Target Workforce | Hiring Gap

Example:

Kharadi | Lunch | 10 | 12 | 15 | 5
Keshav Nagar | Lunch | 5 | 8 | 10 | 5
Magarpatta | Dinner | 4 | 5 | 6 | 2

The values above are illustrative.

Allow administrators to drill down into each locality and inspect individual cook availability.

# 8. INTELLIGENT HIRING RECOMMENDATIONS

Generate automated recommendations.

Examples:

"Urgent: Hire 5 cooks for Kharadi during lunch."

"High Priority: Hire 4 cooks for Keshav Nagar during dinner."

Recommendations must be based on:
- Expected bookings.
- Historical booking demand, where available.
- Average service duration.
- Available cook capacity.
- Travel time.
- 20% reserve buffer.

Do not calculate hiring requirements using registered cook counts alone.

Provide a recruitment priority:
- Critical.
- High.
- Medium.
- Sufficient.

Allow administrators to see the reason behind every recommendation.

# 9. WORKFORCE VISUALIZATIONS

Build:

1. Hourly workforce coverage chart.
2. Expected demand versus bookable capacity.
3. Locality-wise staffing comparison.
4. Daily workforce availability.
5. Weekly staffing trends.
6. Hiring priority list.

Ensure the charts use real backend data.

# 10. COOK AVAILABILITY MANAGEMENT

Create an admin view to inspect each cook:

- Cook name and ID.
- Locality.
- Account status.
- Weekly availability.
- First availability window.
- Second availability window.
- Total scheduled hours.
- Confirmed bookings.
- Remaining bookable capacity.

Allow authorized admins to inspect and manage availability using existing permission rules.

# 11. AUTOMATIC CAPACITY RECALCULATION

Recalculate workforce capacity after:

- New booking confirmation.
- Booking cancellation.
- Booking rescheduling.
- Cook availability update.
- Cook activation/deactivation.
- Cook suspension.
- Schedule exception.

Ensure cancellations release the corresponding capacity.

Avoid stale availability calculations.

# 12. BACKEND AND DATABASE

Before implementing, inspect the existing schema.

Reuse existing cook, booking, locality and availability entities.

Add only the minimum required fields or tables.

Ensure:
- Efficient queries.
- Appropriate indexes.
- Transactional booking validation.
- No duplicate availability records.
- Correct timezone handling (Asia/Kolkata).
- Secure admin-only workforce endpoints.
- No exposure of internal workforce data to customers.

# 13. TESTING REQUIREMENTS

Test the following scenarios:

1. Cook with two windows totaling exactly 8 hours.
2. Cook attempting to configure more than 8 hours.
3. Overlapping availability windows.
4. Customer booking at 09:00 AM for 90 minutes.
5. Customer booking at 09:00 AM for 120 minutes.
6. Existing booking conflicts.
7. Travel time conflicts.
8. Booking cancellation releasing capacity.
9. Multiple cooks with overlapping availability.
10. 20% reserve buffer calculation.
11. Hiring gaps by locality.
12. Booking capacity across two reporting windows.
13. Cook availability changes after booking confirmation.

# 14. IMPLEMENTATION STRATEGY

Implement in these phases:

Phase 1: Inspect existing application architecture.

Phase 2: Implement workforce capacity calculation services.

Phase 3: Integrate the calculation engine with the existing booking system.

Phase 4: Develop admin workforce dashboard.

Phase 5: Implement locality-wise workforce analysis.

Phase 6: Implement 20% reserve-based hiring recommendations.

Phase 7: Add visualizations and filters.

Phase 8: Implement automated recalculation and testing.

After implementation:
- Run existing tests.
- Add relevant unit and integration tests.
- Check for regressions in customer booking and cook availability.
- Verify responsive admin UI.
- Provide a summary of modified files, database changes, APIs and completed functionality.

FINAL OBJECTIVE:

RasoiGo must maintain customer booking availability between 06:00 AM and 09:00 PM by intelligently managing cook availability, booking durations, travel time, workforce capacity and hiring requirements.

The admin must always know WHERE, WHEN and HOW MANY additional cooks need to be hired.

Build this as an integrated, production-ready module.