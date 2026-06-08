# Orbit Supabase Security Checklist

Before inviting real customers, complete this pass:

1. Run `production-security-migration.sql` in the Supabase SQL Editor.
2. Enable Supabase Auth and populate `orbit_users.auth_user_id` when the current server-managed Google OAuth flow is migrated to Supabase Auth.
3. Verify the owner-scoped RLS policies with two separate test accounts before inviting customers.
4. Keep the service role key only on the server. Never expose it to browser code.
5. Set a stable `TOKEN_ENCRYPTION_KEY` in Vercel. Orbit encrypts Google tokens with AES-256-GCM; Supabase Vault remains the preferred later upgrade.
6. Configure and test Stripe webhook signature verification.
7. Review `audit_logs` for profile, settings, availability, event type, integration, and booking changes.
8. Configure backups, alerting, and a tested restore path in Supabase.
