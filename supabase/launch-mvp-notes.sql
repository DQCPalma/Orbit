-- Orbit launch MVP notes
-- Current build stores workspace settings in public.integrations metadata
-- with provider = 'settings'. This avoids a breaking schema migration while
-- the product is still moving quickly.

-- Optional visibility query:
select
  owner_user_id,
  provider,
  metadata->'preferences' as preferences,
  metadata->'dateOverrides' as date_overrides
from public.integrations
where provider = 'settings';

-- Recommended before broad public launch:
-- 1. Move settings into a dedicated public.workspace_settings table.
-- 2. Encrypt OAuth refresh tokens or move them to Supabase Vault.
-- 3. Replace permissive service-role app access with Supabase Auth + RLS.
-- 4. Add audit logs for profile, event type, payment, and booking changes.
-- 5. Add Stripe checkout_sessions and webhook_events tables.
