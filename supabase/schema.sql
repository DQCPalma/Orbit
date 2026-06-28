-- Orbit MVP Supabase schema
-- Run this in Supabase SQL Editor if you want Orbit's expected tables.

create extension if not exists "pgcrypto";

create table if not exists public.orbit_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  title text,
  slug text unique not null,
  timezone text not null default 'Europe/Lisbon',
  country text,
  welcome_message text,
  picture_url text,
  google_logged_in boolean not null default false,
  google_calendar_connected boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  notes text,
  linkedin_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, email)
);

create table if not exists public.event_types (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  name text not null,
  slug text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  active boolean not null default true,
  location text not null default 'Google Meet',
  color text not null default '#c5f53c',
  description text not null default '',
  questions jsonb not null default '[]'::jsonb,
  event_format text not null default 'one-on-one' check (event_format in ('one-on-one', 'group', 'collective', 'round-robin')),
  capacity integer not null default 1 check (capacity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, slug)
);

create table if not exists public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  timezone text not null default 'Europe/Lisbon',
  buffer_before_minutes integer not null default 10,
  buffer_after_minutes integer not null default 5,
  minimum_notice_hours integer not null default 24,
  weekly jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id)
);

create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  provider text not null,
  name text not null,
  category text not null,
  connected boolean not null default false,
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id, provider)
);

create table if not exists public.google_calendar_connections (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  google_email text,
  access_token text,
  refresh_token text,
  expires_at bigint,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id)
);

create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  provider text not null check (provider in ('zoom', 'teams', 'stripe', 'linkedin')),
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

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  event_type_id uuid not null references public.event_types(id) on delete restrict,
  booking_date date not null,
  booking_time time not null,
  invitee_name text not null,
  invitee_email text not null,
  meeting_method text not null,
  status text not null default 'upcoming' check (status in ('upcoming', 'past', 'canceled')),
  payment_status text not null default 'free',
  answers jsonb not null default '{}'::jsonb,
  google_calendar_event_id text,
  google_calendar_html_link text,
  google_meet_link text,
  meeting_url text,
  external_meeting_id text,
  external_meeting_provider text,
  calendar_sync_status text,
  calendar_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  provider text not null default 'stripe',
  amount_cents integer not null default 0,
  currency text not null default 'usd',
  status text not null default 'mock_paid',
  provider_payment_id text,
  created_at timestamptz not null default now()
);

create index if not exists bookings_owner_date_idx on public.bookings(owner_user_id, booking_date);
create index if not exists customers_owner_email_idx on public.customers(owner_user_id, email);

-- Enable RLS now. Policies can be tightened once Supabase Auth is connected.
alter table public.orbit_users enable row level security;
alter table public.customers enable row level security;
alter table public.event_types enable row level security;
alter table public.availability_rules enable row level security;
alter table public.integrations enable row level security;
alter table public.google_calendar_connections enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
