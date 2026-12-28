# IMPLEMENTATION STRATEGY – MANDATORY PHASE-WISE EXECUTION

Implement the unified RasoiGo RISE 2.0 Intelligence Platform in the following seven phases.

IMPORTANT: Do not implement all seven phases simultaneously. Work sequentially, complete each phase, validate it and then proceed to the next phase.

## PHASE 1 – EXISTING CODEBASE AUDIT & CONSOLIDATION

Objective: Understand and stabilize the existing implementation.

Tasks:
- Inspect existing RISE 2.0.
- Inspect Workforce Management and Intelligent Hiring.
- Identify duplicate services, APIs, database tables and business logic.
- Identify existing cook, booking and admin workflows.
- Identify conflicts between existing implementations.
- Define the unified architecture.
- Reuse existing components and services.
- Identify only the essential changes required.

Deliverables:
- Codebase audit report.
- Existing versus proposed architecture.
- List of reusable components.
- List of required modifications.
- Database migration plan, if required.

Do not perform destructive changes during the audit.

Acceptance criteria:
Existing functionality is understood, conflicts are documented and a safe implementation plan is established.

## PHASE 2 – UNIFIED WORKFORCE MANAGEMENT

Objective: Establish one reliable workforce availability system.

Tasks:
- Centralize cook availability.
- Manage cook working hours and shifts.
- Manage weekly offs.
- Track active, inactive, available and assigned cooks.
- Calculate hourly availability.
- Calculate locality-wise availability.
- Track cook utilization.
- Integrate existing workforce functionality with RISE 2.0.

Deliverables:
- Unified workforce services.
- Updated availability calculations.
- Admin workforce overview.
- Reliable workforce data for subsequent phases.

Acceptance criteria:
The system can accurately identify available cooks by date, time and locality.

## PHASE 3 – COOK LEAVE & DAY-OFF MANAGEMENT

Objective: Allow cooks to request leave while maintaining operational capacity.

Tasks:
- Add full-day leave application to the cook portal.
- Add optional leave reason.
- Implement Pending, Approved, Rejected and Cancelled statuses.
- Add admin approval and rejection.
- Add leave history.
- Add leave calendar.
- Prevent duplicate leave requests.
- Check existing bookings before approval.
- Show staffing shortages before approving leave.
- Support admin override with audit logging.
- Automatically update availability after approval.
- Recalculate workforce capacity.
- Ensure confirmed bookings are not silently cancelled.

Deliverables:
- Cook leave interface.
- Admin leave management interface.
- Leave approval APIs and backend logic.
- Integrated leave-aware workforce availability.

Acceptance criteria:
Pending leave does not block availability. Approved leave blocks scheduling for the selected date and updates workforce calculations correctly.

## PHASE 4 – RISE 2.0 INTELLIGENT SCHEDULING & COOK ALLOCATION

Objective: Make booking allocation fully aware of workforce availability.

Tasks:
- Integrate existing booking data.
- Calculate actual cooking duration.
- Consider requested start time.
- Consider travel time.
- Consider cook working hours.
- Consider existing bookings.
- Consider approved leave and weekly offs.
- Prevent overlapping assignments.
- Allocate suitable cooks.
- Handle booking rescheduling and cancellations.
- Recalculate availability after every relevant booking change.

Deliverables:
- Unified scheduling engine.
- Travel-aware allocation.
- Conflict prevention.
- Updated booking allocation workflows.

Acceptance criteria:
A cook cannot receive overlapping bookings or assignments during approved leave. Allocation must consider the complete service and travel window.

## PHASE 5 – CAPACITY PLANNING & INTELLIGENT HIRING

Objective: Predict workforce demand and identify hiring requirements.

Tasks:
- Calculate hourly demand.
- Calculate peak concurrent demand.
- Calculate locality-wise demand.
- Incorporate recurring bookings.
- Incorporate approved leaves and weekly offs.
- Calculate workforce utilization.
- Implement the 20% workforce reserve buffer.
- Generate 7-day, 15-day and 30-day forecasts.
- Identify staffing shortages.
- Recommend additional hiring by locality and time window.
- Display forecast confidence and explain recommendations.

Business rule:

Required Workforce = Forecasted Peak Concurrent Cook Demand × 1.20

Round up to the next whole cook.

Additional Hiring = Maximum of zero and (Required Workforce - Available Workforce)

Ensure that existing assignments, leave and other unavailable periods are not double-counted.

Deliverables:
- Capacity calculation service.
- Demand forecasting service.
- Hiring recommendation engine.
- Location-wise workforce shortage reports.

Acceptance criteria:
Hiring recommendations accurately reflect demand, available capacity and the approved 20% reserve buffer.

## PHASE 6 – UNIFIED ADMIN COMMAND CENTER

Objective: Bring all operational intelligence into one admin experience.

Tasks:
Consolidate the existing admin dashboard with:

- Operations Overview.
- Live Booking & Scheduling.
- Workforce Management.
- Cook Leave Management.
- Hourly Capacity Planning.
- Demand Forecasting.
- Intelligent Hiring.
- Location-wise Analytics.
- Workforce Performance.

Display:
- Total expected bookings.
- Required cooks.
- Available cooks.
- Assigned cooks.
- Cooks on approved leave.
- Hourly staffing shortages.
- Locality-wise capacity.
- Recommended hiring.
- Workforce utilization.
- Upcoming leave impact.

Deliverables:
- Unified admin command center.
- Integrated dashboards.
- Filters for date, locality and time window.
- Clear operational alerts and recommendations.

Acceptance criteria:
Admin can understand the complete operational and workforce situation from one centralized interface.

## PHASE 7 – END-TO-END TESTING & PRODUCTION READINESS

Objective: Ensure the entire platform works reliably.

Tasks:
- Test booking allocation.
- Test travel-time calculations.
- Test overlapping booking prevention.
- Test workforce availability.
- Test weekly offs.
- Test leave application and approvals.
- Test leave conflicts with bookings.
- Test leave cancellation.
- Test capacity recalculation.
- Test 20% reserve calculations.
- Test hiring forecasts.
- Test locality-wise demand.
- Test all admin dashboard metrics.
- Test customer and cook workflows for regressions.
- Test authentication and authorization.
- Test API validation and error handling.
- Review performance and database queries.
- Verify existing integrations.

Deliverables:
- End-to-end test report.
- Regression test report.
- Known issues and limitations.
- Production readiness assessment.
- Deployment and rollback plan.

Acceptance criteria:
All critical workflows pass testing, existing functionality remains operational and the implementation is ready for controlled deployment.

---

# EXECUTION CONTROL RULES

1. Start with Phase 1 only.
2. Do not automatically start the next phase.
3. After completing a phase, provide its implementation report.
4. Clearly list completed work, modified files, database changes and test results.
5. Identify blockers and unresolved issues.
6. Wait for explicit approval before proceeding to the next phase.
7. Never mark a phase complete if its acceptance criteria are not satisfied.
8. Preserve existing application functionality throughout development.
9. Avoid unnecessary dependencies, duplicate code and excessive refactoring.
10. Maintain compatibility with the existing technology stack.

If a phase reveals a dependency or architectural issue, resolve and document it before proceeding.

The objective is a stable, maintainable and scalable RasoiGo intelligence platform, not merely a collection of newly created dashboard screens.