alter table if exists public.coordination_memory
  add column if not exists coordination_context jsonb not null default '{}'::jsonb;

create index if not exists coordination_memory_category_created_idx
  on public.coordination_memory(owner_user_id, category, created_at desc);
