# Orbit Supabase Setup

1. In Supabase, open **SQL Editor**.
2. Run `supabase/schema.sql`.
3. In **Project Settings -> API**, copy:
   - Project URL
   - `service_role` key
4. Add these to `.env`:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
DATABASE_PROVIDER=supabase
```

Use the `service_role` key only on the server. Never expose it in browser code.

Before production launch, run `launch-readiness-migration.sql` and follow the
single current checklist in `LAUNCH-READINESS.md`. The consolidated migration
is idempotent and supersedes the older, incremental launch migrations.

## Shared workspaces

Run `team-workspaces-migration.sql` once to enable real team access.

- Invitations are stored as hashed, seven-day tokens.
- A user who signs up or logs in with the invited email is added automatically.
- Owners and admins can manage workspace configuration.
- Members can view the shared schedule and manage bookings, but cannot change
  workspace configuration or the owner's account security.
- Users with more than one workspace can switch between them from the Orbit
  sidebar.
