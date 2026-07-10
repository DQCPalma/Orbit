-- RFC-001 Phase C: relational memory.
-- Per owner + participant email, Orbit accumulates which weekdays and times of
-- day that person tends to accept. On the next coordination involving the same
-- people, these signals bias the proposed windows toward what the group prefers.

create table if not exists public.coordination_relations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  participant_email text not null,
  weekday_counts jsonb not null default '{}'::jsonb,
  period_counts jsonb not null default '{}'::jsonb,
  total integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (owner_user_id, participant_email)
);

create index if not exists coordination_relations_owner_idx
  on public.coordination_relations(owner_user_id);

alter table public.coordination_relations enable row level security;

drop policy if exists "coordination_relations_service_role" on public.coordination_relations;
create policy "coordination_relations_service_role" on public.coordination_relations
  for all to service_role using (true) with check (true);
