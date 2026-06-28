-- Orbit launch-readiness database migration
-- Safe to run repeatedly in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

alter table public.orbit_users
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null,
  add column if not exists country text,
  add column if not exists welcome_message text;

alter table public.customers
  add column if not exists linkedin_url text;

alter table public.event_types
  add column if not exists event_format text not null default 'one-on-one',
  add column if not exists capacity integer not null default 1;

alter table public.event_types drop constraint if exists event_types_event_format_check;
alter table public.event_types add constraint event_types_event_format_check
  check (event_format in ('one-on-one', 'group', 'collective', 'round-robin'));
alter table public.event_types drop constraint if exists event_types_capacity_check;
alter table public.event_types add constraint event_types_capacity_check check (capacity > 0);

alter table public.bookings
  add column if not exists meeting_url text,
  add column if not exists external_meeting_id text,
  add column if not exists external_meeting_provider text,
  add column if not exists assigned_member_id uuid references public.orbit_users(id) on delete set null,
  add column if not exists assigned_member_name text,
  add column if not exists assigned_member_email text,
  add column if not exists calendar_sync_status text,
  add column if not exists calendar_sync_error text;

create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  provider text not null,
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

alter table public.integration_connections drop constraint if exists integration_connections_provider_check;
alter table public.integration_connections add constraint integration_connections_provider_check
  check (provider in ('zoom', 'teams', 'stripe', 'linkedin'));

create table if not exists public.workspace_settings (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references public.orbit_users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  branding jsonb not null default '{}'::jsonb,
  billing jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.availability_overrides (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  override_date date not null,
  available boolean not null default false,
  ranges jsonb not null default '[]'::jsonb,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, override_date)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references public.orbit_users(id) on delete set null,
  actor_user_id uuid references public.orbit_users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  stripe_session_id text unique not null,
  checkout_url text,
  amount_cents integer not null default 0,
  currency text not null default 'usd',
  status text not null default 'created',
  payment_status text not null default 'unpaid',
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stripe_webhook_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text unique not null,
  event_type text not null,
  processed boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_owner_id uuid not null references public.orbit_users(id) on delete cascade,
  member_user_id uuid not null references public.orbit_users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_owner_id, member_user_id),
  check (workspace_owner_id <> member_user_id)
);

create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_owner_id uuid not null references public.orbit_users(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  token_hash text unique not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_passkeys (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  credential_id text unique not null,
  public_key text not null,
  counter bigint not null default 0,
  transports jsonb not null default '[]'::jsonb,
  device_type text,
  backed_up boolean not null default false,
  name text not null default 'Passkey',
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists orbit_users_auth_user_id_idx on public.orbit_users(auth_user_id) where auth_user_id is not null;
create index if not exists bookings_owner_status_date_idx on public.bookings(owner_user_id, status, booking_date);
create index if not exists bookings_event_date_time_idx on public.bookings(event_type_id, booking_date, booking_time);
create index if not exists event_types_owner_slug_idx on public.event_types(owner_user_id, slug);
create index if not exists integrations_owner_provider_idx on public.integrations(owner_user_id, provider);
create index if not exists integration_connections_owner_provider_idx on public.integration_connections(owner_user_id, provider);
create index if not exists audit_logs_owner_created_idx on public.audit_logs(owner_user_id, created_at desc);
create index if not exists stripe_checkout_booking_idx on public.stripe_checkout_sessions(booking_id);
create index if not exists workspace_members_member_idx on public.workspace_members(member_user_id, status);
create index if not exists workspace_invitations_email_idx on public.workspace_invitations(lower(email), accepted_at, revoked_at);
create index if not exists user_passkeys_owner_idx on public.user_passkeys(owner_user_id);
create unique index if not exists payments_provider_payment_idx on public.payments(provider, provider_payment_id) where provider_payment_id is not null;

insert into public.workspace_settings (owner_user_id, preferences, branding, billing)
select
  owner_user_id,
  coalesce(metadata->'preferences', '{}'::jsonb),
  coalesce(metadata->'branding', '{}'::jsonb),
  coalesce(metadata->'billing', '{}'::jsonb)
from public.integrations
where provider = 'settings'
on conflict (owner_user_id) do nothing;

create or replace function public.orbit_owns_workspace(workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orbit_users
    where id = workspace_id
      and auth_user_id = auth.uid()
  );
$$;

revoke all on function public.orbit_owns_workspace(uuid) from public;
grant execute on function public.orbit_owns_workspace(uuid) to authenticated;

alter table public.orbit_users enable row level security;
alter table public.customers enable row level security;
alter table public.event_types enable row level security;
alter table public.availability_rules enable row level security;
alter table public.integrations enable row level security;
alter table public.google_calendar_connections enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.integration_connections enable row level security;
alter table public.workspace_settings enable row level security;
alter table public.availability_overrides enable row level security;
alter table public.audit_logs enable row level security;
alter table public.stripe_checkout_sessions enable row level security;
alter table public.stripe_webhook_events enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.user_passkeys enable row level security;

drop policy if exists "users can manage own profile" on public.orbit_users;
create policy "users can manage own profile" on public.orbit_users
  for all to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'customers',
    'event_types',
    'availability_rules',
    'integrations',
    'bookings',
    'workspace_settings',
    'availability_overrides'
  ]
  loop
    execute format('drop policy if exists "workspace owners can manage rows" on public.%I', target_table);
    execute format(
      'create policy "workspace owners can manage rows" on public.%I for all to authenticated using (public.orbit_owns_workspace(owner_user_id)) with check (public.orbit_owns_workspace(owner_user_id))',
      target_table
    );
  end loop;
end $$;

drop policy if exists "workspace owners can manage rows" on public.payments;
drop policy if exists "workspace owners can read payments" on public.payments;
create policy "workspace owners can read payments" on public.payments
  for select to authenticated
  using (public.orbit_owns_workspace(owner_user_id));

drop policy if exists "workspace owners can manage rows" on public.audit_logs;
drop policy if exists "workspace owners can read audit logs" on public.audit_logs;
create policy "workspace owners can read audit logs" on public.audit_logs
  for select to authenticated
  using (public.orbit_owns_workspace(owner_user_id));

drop policy if exists "service can manage stripe sessions" on public.stripe_checkout_sessions;
drop policy if exists "workspace owners can manage stripe sessions" on public.stripe_checkout_sessions;
drop policy if exists "workspace owners can read stripe sessions" on public.stripe_checkout_sessions;
create policy "workspace owners can read stripe sessions" on public.stripe_checkout_sessions
  for select to authenticated
  using (public.orbit_owns_workspace(owner_user_id));

drop policy if exists "service can manage stripe webhook events" on public.stripe_webhook_events;

-- Provider credentials and webhook payloads are server-only. The service role bypasses RLS.
revoke all on public.integration_connections from anon, authenticated;
revoke all on public.google_calendar_connections from anon, authenticated;
revoke all on public.stripe_webhook_events from anon, authenticated;
revoke all on public.user_passkeys from anon, authenticated;

comment on table public.integration_connections is 'Server-only encrypted OAuth credentials for connected providers.';
comment on table public.stripe_webhook_events is 'Idempotency and audit records for Stripe event delivery.';
comment on column public.event_types.event_format is 'one-on-one, group, collective, or round-robin scheduling behavior.';
