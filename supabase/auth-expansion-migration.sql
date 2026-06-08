-- Orbit expanded authentication migration
-- Run once in Supabase SQL Editor. Safe to run repeatedly.

alter table public.orbit_users
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null;

create unique index if not exists orbit_users_auth_user_id_idx
  on public.orbit_users(auth_user_id)
  where auth_user_id is not null;

create table if not exists public.user_passkeys (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.orbit_users(id) on delete cascade,
  credential_id text unique not null,
  public_key text not null,
  counter bigint not null default 0,
  transports jsonb not null default '[]'::jsonb,
  device_type text,
  backed_up boolean not null default false,
  name text not null default 'Passkey',
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_passkeys_owner_idx
  on public.user_passkeys(owner_user_id);

alter table public.user_passkeys enable row level security;

-- Passkey public keys are read and written only by the Orbit server.
revoke all on public.user_passkeys from anon, authenticated;

comment on table public.user_passkeys is
  'Server-only WebAuthn credentials. Public keys are non-secret; credential verification remains server-side.';
