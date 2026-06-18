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
