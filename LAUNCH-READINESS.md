# Orbit launch readiness

## Ready in the current foundation

- Multi-method authentication and workspace onboarding
- Public booking pages, event types, availability, and bookings
- Google Calendar and meeting-provider integration framework
- Payments foundation, team scheduling, settings, legal, and support pages
- Installable PWA with mobile and tablet navigation
- Public health endpoint at `/api/health`

## Required before accepting paying customers

- Run the Supabase security checklist and verify Row Level Security
- Use production OAuth applications and final-domain redirect URLs
- Configure Resend domain authentication and production email sender
- Complete Stripe webhook and live-mode payment testing
- Add error reporting, uptime alerts, database backups, and audit review
- Perform accessibility, security, and cross-browser QA
- Add account data export and deletion verification

## Native release path

The PWA is the immediate mobile launch. Capacitor packages follow after the
production domain is final and native push, sharing, deep links, and passkeys
are integrated. See `mobile/README.md`.
