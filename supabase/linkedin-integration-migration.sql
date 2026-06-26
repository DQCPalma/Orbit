-- LinkedIn OAuth and contact profile support.
-- Safe to run more than once in the Supabase SQL Editor.

alter table public.orbit_users add column if not exists country text;
alter table public.orbit_users add column if not exists welcome_message text;
alter table public.customers add column if not exists linkedin_url text;

alter table public.integration_connections
  drop constraint if exists integration_connections_provider_check;

alter table public.integration_connections
  add constraint integration_connections_provider_check
  check (provider in ('zoom', 'teams', 'stripe', 'linkedin'));

update public.integrations
set
  name = 'LinkedIn',
  category = 'Sales & CRM',
  description = 'Connect professional identity and share booking links in prospecting and recruiting workflows.',
  updated_at = now()
where provider = 'linkedin';
