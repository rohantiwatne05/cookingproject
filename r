Enhance the RasoiGo admin portal based on the recent usability audit.

First inspect the existing admin routes, shared portal layout, data-access functions, database schema, and tests. Reuse the current design tokens, components, and patterns. Keep the warm RasoiGo visual style, and do not change authentication, authorization, or database schema unless you explain why it is necessary and get approval.

Priorities:

1. Fix Overview navigation
- Make the Overview link open the actual admin dashboard.
- Ensure the correct navigation item is highlighted both at `/admin` and any supported overview URL.
- Avoid rendering a generic placeholder for the Overview page.

2. Improve the admin dashboard
- Show useful operational information, such as pending cook applications, confirmed bookings, active cooks, and open support requests, when supported by existing data.
- Include recent activity and clear links to the relevant admin sections.
- Calculate counts from real data; never use mock or invented values.

3. Resolve placeholder and misleading sections
- Replace the generic placeholder screens for Customers, Subscriptions, and Service areas with useful screens backed by existing data and capabilities.
- If a section cannot be implemented with the current schema or behavior, clearly mark it as unavailable or coming soon rather than presenting it as a working workspace.
- Rename Reports to Support requests if that is what the page actually contains, and update its navigation label and active state consistently.

4. Make bookings easier to manage
- Add practical search and filters using existing booking data, such as status, date, customer, cook, and service PIN code where feasible.
- Add server-side pagination so the page does not load every booking at once.
- Keep booking details readable on mobile and desktop. Do not expose internal IDs as the primary way to identify people or bookings.
- Preserve existing booking and recurrence behavior.

5. Polish shared admin navigation
- Use distinct, meaningful icons for admin sections.
- Make the mobile navigation easy to discover and use without hiding links or relying on unexplained horizontal scrolling.
- Preserve keyboard accessibility, visible focus, and touch targets of at least 44px.

6. Handle loading, empty, and error states
- Add an admin-appropriate loading layout and clear retryable error states.
- Preserve the existing useful empty states.
- Do not display secrets or sensitive error details to users.

Keep changes focused. Reuse existing server-side data access and validation patterns. Do not add dependencies or make unrelated changes. Add focused tests for the navigation fix, filters/pagination, and relevant loading, empty, and error states.

Verify the result at mobile (~390px), tablet (~768px), and desktop (~1280px). Run the relevant tests, lint, typecheck, and production build. Report what changed, test results, and any sections that remain unavailable because the existing data model does not support them.