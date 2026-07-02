# Private Beta Launch Blockers

## Required before invite

- Verify Google OAuth login and calendar consent in the production domain.
- Verify two-way conflict detection against real Google Calendar events.
- Confirm Supabase migrations match every production query and table dependency.
- Send confirmation, cancellation, reschedule, and reminder emails through the production provider.
- Confirm secrets, refresh tokens, and service-role credentials never reach browser responses or logs.
- Configure error monitoring, uptime checks, and an owner for beta incidents.
- Confirm privacy, terms, support, and account-deletion contacts are monitored.
- Test database backup restoration and document the rollback procedure.

## Required before expansion

- Add Microsoft calendar support only after the Google scheduling loop is stable.
- Validate timezone behavior around daylight-saving transitions with real calendars.
- Establish support response targets and a recurring beta-feedback review.
- Define production retention rules for bookings, audit data, and deleted accounts.

## Status

The local product has no blocking UI or functional regression. These items require deployed-environment or operational evidence and cannot be proven by the JSON-provider E2E suite.
