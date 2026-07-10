-- RFC-002: domain templates and decision kinds.
-- A coordination is now one decision of a pluggable kind: 'time' (RFC-001,
-- calendar windows) or 'choice' (vote among named options — destinations,
-- venues, restaurants). Existing rows default to 'time', so Phase A-C behavior
-- is unchanged.

alter table public.coordinations
  add column if not exists decision_kind text not null default 'time';
