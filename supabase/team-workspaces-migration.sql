-- Orbit shared workspace membership foundation
-- Safe to run more than once in the Supabase SQL Editor.

alter table public.orbit_users
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

create unique index if not exists orbit_users_auth_user_id_idx
  on public.orbit_users(auth_user_id)
  where auth_user_id is not null;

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

create index if not exists workspace_members_member_idx
  on public.workspace_members(member_user_id, status);

create index if not exists workspace_invitations_email_idx
  on public.workspace_invitations(lower(email), accepted_at, revoked_at);

alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;

drop policy if exists "workspace owners manage members" on public.workspace_members;
create policy "workspace owners manage members" on public.workspace_members
  for all
  using (
    exists (
      select 1 from public.orbit_users owner
      where owner.id = workspace_owner_id and owner.auth_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.orbit_users owner
      where owner.id = workspace_owner_id and owner.auth_user_id = auth.uid()
    )
  );

drop policy if exists "members read own membership" on public.workspace_members;
create policy "members read own membership" on public.workspace_members
  for select
  using (
    exists (
      select 1 from public.orbit_users member
      where member.id = member_user_id and member.auth_user_id = auth.uid()
    )
  );

drop policy if exists "workspace owners manage invitations" on public.workspace_invitations;
create policy "workspace owners manage invitations" on public.workspace_invitations
  for all
  using (
    exists (
      select 1 from public.orbit_users owner
      where owner.id = workspace_owner_id and owner.auth_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.orbit_users owner
      where owner.id = workspace_owner_id and owner.auth_user_id = auth.uid()
    )
  );

comment on table public.workspace_members is
  'Shared Orbit workspace access. Application role checks remain enforced by the Orbit server.';

comment on table public.workspace_invitations is
  'Hashed, expiring invitations for shared Orbit workspace access.';
