-- Orbit production security and data model migration
-- Safe to run more than once in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

alter table public.orbit_users
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

create unique index if not exists orbit_users_auth_user_id_idx
  on public.orbit_users(auth_user_id)
  where auth_user_id is not null;

create index if not exists orbit_users_slug_idx on public.orbit_users(slug);
create index if not exists event_types_owner_slug_idx on public.event_types(owner_user_id, slug);
create index if not exists bookings_owner_status_date_idx on public.bookings(owner_user_id, status, booking_date);
create index if not exists bookings_event_date_time_idx on public.bookings(event_type_id, booking_date, booking_time);
create index if not exists integrations_owner_provider_idx on public.integrations(owner_user_id, provider);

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

create index if not exists availability_overrides_owner_date_idx
  on public.availability_overrides(owner_user_id, override_date);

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

create index if not exists audit_logs_owner_created_idx
  on public.audit_logs(owner_user_id, created_at desc);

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

create index if not exists stripe_checkout_booking_idx on public.stripe_checkout_sessions(booking_id);
create index if not exists stripe_checkout_owner_idx on public.stripe_checkout_sessions(owner_user_id);
create unique index if not exists payments_provider_payment_idx
  on public.payments(provider, provider_payment_id)
  where provider_payment_id is not null;

-- Migrate settings previously stored as a system integration.
insert into public.workspace_settings (owner_user_id, preferences, branding, billing)
select
  owner_user_id,
  coalesce(metadata->'preferences', '{}'::jsonb),
  coalesce(metadata->'branding', '{}'::jsonb),
  coalesce(metadata->'billing', '{}'::jsonb)
from public.integrations
where provider = 'settings'
on conflict (owner_user_id) do update set
  preferences = excluded.preferences,
  branding = excluded.branding,
  billing = excluded.billing,
  updated_at = now();

-- Migrate date overrides from the previous settings metadata.
insert into public.availability_overrides (owner_user_id, override_date, available, ranges, note)
select
  i.owner_user_id,
  (entry->>'date')::date,
  coalesce((entry->>'available')::boolean, (entry->>'enabled')::boolean, false),
  coalesce(entry->'ranges', '[]'::jsonb),
  coalesce(entry->>'note', '')
from public.integrations i
cross join lateral jsonb_array_elements(coalesce(i.metadata->'dateOverrides', '[]'::jsonb)) entry
where i.provider = 'settings'
  and entry ? 'date'
on conflict (owner_user_id, override_date) do update set
  available = excluded.available,
  ranges = excluded.ranges,
  note = excluded.note,
  updated_at = now();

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
alter table public.workspace_settings enable row level security;
alter table public.availability_overrides enable row level security;
alter table public.audit_logs enable row level security;
alter table public.stripe_checkout_sessions enable row level security;
alter table public.stripe_webhook_events enable row level security;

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

-- OAuth credentials are server-only. The service role bypasses RLS.
revoke all on public.google_calendar_connections from anon, authenticated;
revoke all on public.stripe_webhook_events from anon, authenticated;

drop policy if exists "service can manage stripe sessions" on public.stripe_checkout_sessions;
drop policy if exists "workspace owners can manage stripe sessions" on public.stripe_checkout_sessions;
drop policy if exists "workspace owners can read stripe sessions" on public.stripe_checkout_sessions;
create policy "workspace owners can read stripe sessions" on public.stripe_checkout_sessions
  for select to authenticated
  using (public.orbit_owns_workspace(owner_user_id));

drop policy if exists "service can manage stripe webhook events" on public.stripe_webhook_events;

comment on column public.orbit_users.auth_user_id is
  'Supabase Auth identity. Populate this when Orbit moves the current Google OAuth session into Supabase Auth.';
comment on table public.google_calendar_connections is
  'Server-only OAuth credentials. Never expose this table through browser credentials.';
comment on table public.audit_logs is
  'Append-only application audit trail written by the Orbit server.';
