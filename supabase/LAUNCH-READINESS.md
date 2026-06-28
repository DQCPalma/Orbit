# Orbit Launch Readiness

Use this checklist against the production Vercel deployment. Orbit also exposes
the same checks under **Settings > Readiness** without exposing secret values.

## 1. Apply the current database migration

In Supabase **SQL Editor**, run the complete contents of:

```text
supabase/launch-readiness-migration.sql
```

The script is idempotent. It adds the latest event-format, video-call, team,
authentication, Stripe, settings, audit, and integration fields and tables.
Run it before deploying code that writes these fields.

## 2. Configure a verified email sender

1. In Resend, add a dedicated sending subdomain such as
   `notifications.your-domain.com`.
2. Add the SPF and DKIM records shown by Resend to your DNS provider.
3. Wait until the domain status is **Verified**.
4. Add these Vercel variables to Production and Preview:

```text
RESEND_API_KEY=re_...
EMAIL_FROM=Orbit <bookings@notifications.your-domain.com>
RESEND_VERIFIED_DOMAIN=notifications.your-domain.com
SUPPORT_EMAIL=support@your-domain.com
```

After redeploying, use **Settings > Readiness > Send test email**.

## 3. Enable Stripe Checkout and its webhook

Add the following Vercel variables:

```text
STRIPE_SECRET_KEY=sk_test_...        # use sk_live_ only for launch
STRIPE_WEBHOOK_SECRET=whsec_...
```

In Stripe **Workbench > Webhooks**, add this production event destination:

```text
https://YOUR-DOMAIN/api/payments/stripe/webhook
```

Subscribe to:

```text
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
```

Use Stripe test mode first. Create a paid event, complete Checkout with a Stripe
test card, then confirm that the booking changes to `paid` and that
`stripe_webhook_events` contains a processed event.

## 4. Protect sessions, OAuth tokens, and reminders

Generate three different random values in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

Store them only in Vercel:

```text
ORBIT_SESSION_SECRET=<random value 1>
TOKEN_ENCRYPTION_KEY=<random value 2>
CRON_SECRET=<random value 3>
REMINDER_CRON_SCHEDULE=0 8 * * *
```

Never rotate `TOKEN_ENCRYPTION_KEY` without a token migration plan. Existing
Google, Zoom, Teams, Stripe Connect, and LinkedIn connections otherwise need to
be reconnected.

The daily schedule is intentional for Vercel Hobby, whose cron jobs can run at
most once per day. Upgrade to Vercel Pro before changing to an hourly schedule.

## 5. Open Google sign-up to customers

1. In Google Cloud, configure the OAuth consent screen for production and add
   the final Orbit domain under authorized domains.
2. Add the production authorization callbacks to the web OAuth client:

```text
https://YOUR-DOMAIN/api/auth/google/callback
https://YOUR-DOMAIN/api/integrations/google-calendar/callback
```

3. Configure these Vercel variables:

```text
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_AUTH_REDIRECT_URI=https://YOUR-DOMAIN/api/auth/google/callback
GOOGLE_CALENDAR_REDIRECT_URI=https://YOUR-DOMAIN/api/integrations/google-calendar/callback
GOOGLE_OAUTH_MODE=real
PUBLIC_APP_URL=https://YOUR-DOMAIN
DATABASE_PROVIDER=supabase
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_ANON_KEY=...
```

4. In Vercel, ensure **Production Deployment Protection** does not require a
   Vercel account. Preview deployments may remain protected.
5. Test in an incognito window with a Google address never used by Orbit. Use
   **Sign up**, complete onboarding, create an event, open its public booking
   page, and make a booking.

Each new Google customer receives a separate seeded workspace, current event
types, availability, settings, and the latest integration catalogue.

## 6. Verify browser security headers

Orbit sets its Content Security Policy and Permissions Policy in `server.js`
so the LiveKit host can be derived from `LIVEKIT_URL`. Do not add a second,
static CSP in Vercel: it can silently block Orbit Video, camera, microphone,
and speech input. After deployment, confirm Orbit Video can request camera and
microphone permission from a normal customer account.

## 7. Final release gate

- Use a custom production domain and force HTTPS.
- Test a free booking and a paid booking from an incognito window.
- Confirm confirmation, reschedule, cancellation, and reminder emails.
- Confirm Google Calendar conflict protection and real meeting links.
- Review Supabase RLS and ensure service-role credentials never reach browser
  code.
- Review Vercel function logs after each external integration test.
- Enable database backups and define a token/key rotation procedure.
- Publish Terms, Privacy, cookie, refund, and support policies for the countries
  where Orbit will be offered.
