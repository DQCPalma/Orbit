# Orbit Production Security Migration (legacy reference)

For a current production deployment, use `launch-readiness-migration.sql` and
`LAUNCH-READINESS.md`. They consolidate this security work with the latest
Stripe, integrations, event-format, video-call, team, and passkey schema.

## 1. Apply the database migration

1. Open the Orbit project in Supabase.
2. Go to **SQL Editor**.
3. Create a new query.
4. Paste the complete contents of `launch-readiness-migration.sql`.
5. Click **Run**.

The migration is idempotent. It creates dedicated workspace settings, date
overrides, audit logs, Stripe tracking tables, indexes, and owner-scoped RLS
policies. Existing settings and date overrides are copied from the legacy
`integrations` metadata.

## 2. Add Vercel environment variables

Add these values for Production and Preview:

```text
ORBIT_SESSION_SECRET=<at least 32 random bytes>
TOKEN_ENCRYPTION_KEY=<a different value with at least 32 random bytes>
STRIPE_WEBHOOK_SECRET=<Stripe webhook signing secret>
```

Keep each value stable after launch. Changing `TOKEN_ENCRYPTION_KEY` makes
previously encrypted Google tokens unreadable and requires users to reconnect.

Generate secure values in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

## 3. Configure the Stripe webhook

In Stripe Workbench, create a webhook endpoint:

```text
https://YOUR_ORBIT_DOMAIN/api/payments/stripe/webhook
```

Subscribe to:

```text
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
```

Copy the endpoint signing secret (`whsec_...`) into
`STRIPE_WEBHOOK_SECRET` in Vercel.

## 4. Redeploy and verify

After changing Vercel variables, redeploy the latest `main` deployment.

Verify:

1. Opening `/#home` in an incognito window shows the Google sign-in gate.
2. A public booking URL remains accessible without signing in.
3. Google login opens the correct workspace.
4. Settings and availability save normally.
5. A Stripe test payment changes the booking to `paid`.
6. Supabase `audit_logs` receives entries for workspace changes.

## 5. Supabase Auth follow-up

The migration adds `orbit_users.auth_user_id` and RLS policies based on
`auth.uid()`. Orbit currently uses a signed server session after Google OAuth,
so browser requests still go through the Orbit server and the service role.

When Google login is migrated to Supabase Auth, populate `auth_user_id` for
each workspace. Until then, direct browser access through Supabase's anon or
authenticated keys remains denied while the server continues to function.
