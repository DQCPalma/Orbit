-- Orbit Stripe payment tracking migration draft
-- Run only after reviewing table names and RLS policy choices for your launch setup.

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

alter table public.stripe_checkout_sessions enable row level security;
alter table public.stripe_webhook_events enable row level security;

-- Replace these temporary policies with auth.uid()-scoped policies before public launch.
drop policy if exists "service can manage stripe sessions" on public.stripe_checkout_sessions;
create policy "service can manage stripe sessions" on public.stripe_checkout_sessions
  for all using (true) with check (true);

drop policy if exists "service can manage stripe webhook events" on public.stripe_webhook_events;
create policy "service can manage stripe webhook events" on public.stripe_webhook_events
  for all using (true) with check (true);
