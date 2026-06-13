-- OAuth connections for Zoom, Microsoft Teams, and Stripe Connect.
-- Run once in Supabase SQL Editor before enabling these integrations.

create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  provider text not null check (provider in ('zoom', 'teams', 'stripe')),
  account_id text,
  account_email text,
  access_token text,
  refresh_token text,
  expires_at bigint,
  scope text,
  metadata jsonb not null default '{}'::jsonb,
  last_tested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, provider)
);

alter table public.integration_connections enable row level security;
revoke all on public.integration_connections from anon, authenticated;

alter table public.bookings add column if not exists meeting_url text;
alter table public.bookings add column if not exists external_meeting_id text;
alter table public.bookings add column if not exists external_meeting_provider text;

update public.integrations
set connected = false, updated_at = now()
where provider in ('zoom', 'teams', 'stripe', 'google-meet');
