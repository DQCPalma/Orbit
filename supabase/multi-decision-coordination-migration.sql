-- RFC-003: multi-decision coordination.
-- Single-decision rows continue to use the legacy mirrors (`decision_kind`,
-- `options`, `decision`). New rows persist the canonical ordered decisions
-- array while the server keeps the mirrors for backward compatibility.

alter table public.coordinations
  add column if not exists decisions jsonb not null default '[]'::jsonb;
