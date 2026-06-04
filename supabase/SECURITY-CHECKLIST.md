# Orbit Supabase Security Checklist

Before inviting real customers, complete this pass:

1. Enable Supabase Auth for Orbit users and connect records to `auth.uid()`.
2. Replace broad demo RLS policies with owner-scoped policies for users, customers, event types, availability, integrations, bookings, and payments.
3. Keep the service role key only on the server. Never expose it to browser code.
4. Move Google refresh tokens into an encrypted store or Supabase Vault.
5. Add database migrations for workspace settings, date overrides, Stripe checkout sessions, and webhook events.
6. Add indexes for public slugs, booking manage lookups, event type slugs, and upcoming bookings.
7. Add operational logs for OAuth, calendar sync, email delivery, and payment webhooks.
8. Configure backups, alerting, and a tested restore path in Supabase.
