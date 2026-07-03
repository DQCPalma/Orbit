create table if not exists public.coordination_memory (
  id uuid primary key default gen_random_uuid(),
  coordination_id text not null unique,
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  category text not null,
  goal text not null,
  selected_option text not null,
  preferences jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists coordination_memory_owner_created_idx
  on public.coordination_memory(owner_user_id, created_at desc);

alter table public.coordination_memory enable row level security;

drop policy if exists "coordination_memory_service_role" on public.coordination_memory;
create policy "coordination_memory_service_role" on public.coordination_memory
  for all to service_role using (true) with check (true);
