-- RFC-001 Phase A: group coordination pages.
-- A coordination carries a group from intent to a committed outcome. Participants
-- respond through tokenized public links without an account; the owner approves
-- the winning option, which is then executed on the calendar.

create table if not exists public.coordinations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  status text not null default 'collecting',
  intent_text text not null default '',
  goal text not null default '',
  category text not null default 'social',
  timezone text not null default 'UTC',
  duration_minutes integer not null default 60,
  options jsonb not null default '[]'::jsonb,
  participants jsonb not null default '[]'::jsonb,
  decision jsonb,
  booking_id uuid,
  deadline timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists coordinations_owner_created_idx
  on public.coordinations(owner_user_id, created_at desc);

create index if not exists coordinations_status_deadline_idx
  on public.coordinations(status, deadline);

alter table public.coordinations enable row level security;

-- The server holds the service-role key and enforces participant access with
-- per-participant HMAC tokens, never with the anon key. Only the service role
-- may read or write coordinations.
drop policy if exists "coordinations_service_role" on public.coordinations;
create policy "coordinations_service_role" on public.coordinations
  for all to service_role using (true) with check (true);
