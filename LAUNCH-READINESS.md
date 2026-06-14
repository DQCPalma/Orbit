# Orbit launch readiness

## Ready in the current foundation

- Multi-method authentication and workspace onboarding
- Public booking pages, event types, availability, and bookings
- Google Calendar and meeting-provider integration framework
- Payments foundation, team scheduling, settings, legal, and support pages
- Installable PWA with mobile and tablet navigation
- Public health endpoint at `/api/health`
- Self-service workspace data export and permanent account deletion
- Request throttling, security headers, and deployment-fresh asset loading
- Production readiness dashboard and idempotent scheduled booking reminders

## Required before accepting paying customers

- Run the Supabase security checklist and verify Row Level Security
- Use production OAuth applications and final-domain redirect URLs
- Configure Resend domain authentication and production email sender
- Complete Stripe webhook and live-mode payment testing
- Add error reporting, uptime alerts, database backups, and audit review
- Perform accessibility, security, and cross-browser QA
- Complete production monitoring, backup restore drills, and incident response

## Native release path

The PWA is the immediate mobile launch. Capacitor packages follow after the
production domain is final and native push, sharing, deep links, and passkeys
are integrated. See `mobile/README.md`.
