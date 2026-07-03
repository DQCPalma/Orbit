alter table if exists public.coordination_memory
  add column if not exists execution_status text not null default 'planned',
  add column if not exists execution_result jsonb,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists coordination_memory_execution_status_idx
  on public.coordination_memory(owner_user_id, execution_status, updated_at desc);
