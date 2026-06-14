# Orbit operations runbook

## Daily signals

- `GET /api/health` must return HTTP 200.
- Vercel function error rate should remain near zero.
- Supabase database and Auth status must be operational.
- Stripe webhook failures and Resend delivery failures must be investigated.

## Scheduled reminders

Vercel calls `GET /api/cron/reminders` every day at 08:00 UTC. Set
`CRON_SECRET` in Vercel. The endpoint requires:

```text
Authorization: Bearer <CRON_SECRET>
```

Each booking receives at most one reminder. Delivery state is stored in the
booking answers metadata under `_email.reminder`.

## Backup and recovery

1. Enable Supabase backups appropriate for the selected plan.
2. Before database migrations, create a Supabase backup or database dump.
3. Test restore into a separate Supabase project before the public launch.
4. Keep Vercel environment variables in a secure password manager.
5. Never store service-role, Stripe, OAuth, Resend, or encryption secrets in Git.

Workspace owners can also download a portable JSON export from Orbit Settings.
This is not a replacement for database backups.

## Incident response

1. Pause marketing and paid onboarding when authentication, booking, or payment
   integrity is affected.
2. Record the first detected time, affected routes, request IDs, and deployment.
3. Roll back the Vercel deployment if the incident follows a release.
4. Rotate a credential only when compromise is suspected; token-encryption key
   rotation forces users to reconnect integrations.
5. Communicate status and resolution to affected customers.
