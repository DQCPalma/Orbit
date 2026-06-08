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

Before production launch, run `production-security-migration.sql` and follow
the deployment steps in `PRODUCTION-MIGRATION.md`.
