# Feature: Google Maps In-Portal Cook Navigation – RasoiGo

Implement Google Maps integration and an in-portal navigation feature in the existing RasoiGo application.

## 1. Development Rules – Important
- First inspect only the relevant existing files: Cook Portal, booking details, customer address, database schema and authentication.
- Reuse existing architecture, dependencies, components, styling and booking assignment logic.
- Do not redesign existing pages.
- Do not modify unrelated modules.
- Avoid unnecessary dependencies and additional API calls.
- Do not create duplicate components, database tables or services.
- Do not generate lengthy documentation or repeat code analysis.
- Make implementation decisions independently using existing project conventions.
- Implement the complete feature in one focused development pass.
- Ask questions only if a critical requirement cannot be resolved from the codebase.

## 2. Feature Objective

Allow automatically assigned cooks to view customer locations and navigate to customer homes directly inside the RasoiGo Cook Portal.

Navigation must remain inside the application.

Do not redirect cooks to Google Maps.

## 3. Customer Location

Reuse the existing customer address functionality.

If location coordinates are missing:
- Integrate Google Places Autocomplete (New).
- Allow customers to select their residential address.
- Save latitude, longitude and Google Place ID.
- Allow customers to adjust their map pin.
- Validate coordinates before confirming a booking.

Do not duplicate existing address functionality.

## 4. Automatic Booking Assignment

IMPORTANT:
- Bookings are automatically allocated using the existing RasoiGo cook assignment algorithm.
- Do not introduce Accept or Decline buttons.
- Do not change booking allocation or scheduling rules.
- Display customer location once a booking is assigned to a cook.
- Only authorized assigned cooks can access booking location details.

## 5. Cook Portal Map

Add an interactive Google Map inside the existing booking details page.

Display:
- Customer destination marker.
- Cook's current GPS position.
- Route between cook and customer.
- Estimated road distance.
- Estimated travel duration.
- Remaining distance.
- Estimated arrival time.

Use the existing RasoiGo UI design system and responsive layout.

Before assignment, do not expose customer location to unassigned cooks.

## 6. In-Portal Navigation

Implement navigation using:
- Google Maps JavaScript API.
- Google Maps Routes Library / Routes API.
- Browser Geolocation API.

Add a Start Navigation button.

When activated:
1. Request cook location permission.
2. Obtain current GPS coordinates.
3. Calculate the route to the customer.
4. Display the route on the embedded map.
5. Continuously update the cook's position.
6. Display upcoming navigation instructions.
7. Display remaining distance and ETA.
8. Recalculate the route when the cook deviates significantly.
9. Allow the cook to stop navigation.

Navigation must remain inside the RasoiGo portal.

Provide clear location permission, loading and error states.

IMPORTANT: Do not use simulated GPS coordinates or fake navigation data.

## 7. Arrival Management

Add an Arrived button.

- Allow the cook to manually mark arrival.
- Implement proximity-based arrival detection as a supporting feature.
- Update the existing booking status through the existing backend workflow.
- Prevent unauthorized status changes.

Reuse existing booking status conventions wherever possible.

## 8. Database and Backend

Extend existing schemas only where necessary.

Persist:
- Customer destination coordinates snapshot per booking.
- Cook GPS position only when needed for active navigation.
- Navigation status.
- Arrival timestamp.
- Relevant travel estimates.

Avoid storing continuous GPS history unless an existing business requirement needs it.

Validate authorization on the backend.

## 9. Google Cloud Configuration

Use environment variables for API keys.

Required Google services:
- Maps JavaScript API.
- Places API (New), if address autocomplete is not already implemented.
- Routes API.

Security:
- Restrict frontend API keys by HTTP referrer.
- Restrict server API keys by enabled APIs.
- Never expose server-side secrets in frontend code.
- Reuse existing configuration conventions.

## 10. Performance and Credit Optimization

- Reuse existing libraries and services.
- Avoid repeated Google API calls.
- Update GPS position at sensible intervals.
- Recalculate routes only when necessary.
- Avoid unnecessary React re-renders.
- Lazy-load map functionality where appropriate.
- Keep implementation modular and minimal.

## 11. Testing

Verify:
- Assigned booking displays correctly.
- Correct customer location appears.
- GPS permission works.
- Route is calculated correctly.
- Cook position updates on the map.
- Navigation instructions update.
- ETA and remaining distance display correctly.
- Route recalculation works.
- Arrival updates booking status.
- Unauthorized cooks cannot access locations.
- Mobile browser responsiveness works.

## 12. Final Deliverable

Implement the feature, then provide a concise summary containing:
1. Files created or modified.
2. Google APIs required.
3. Environment variables required.
4. Database changes.
5. Testing results.
6. Any manual configuration remaining.

Do not modify unrelated functionality. Preserve existing RasoiGo features and architecture.