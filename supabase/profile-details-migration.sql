-- Orbit profile detail fields
-- Safe to run more than once in the Supabase SQL Editor.

alter table public.orbit_users
  add column if not exists country text,
  add column if not exists welcome_message text;
