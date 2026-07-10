-- RFC-003: multi-decision coordination.
-- A coordination is now an ordered set of decisions (each: kind, prompt,
-- options, decision). The canonical structure lives in `decisions` jsonb;
-- the existing options/decision/decision_kind columns keep mirroring the first
-- decision for backward compatibility. Legacy rows (decisions is null) are
-- normalized to a one-element decisions[] on read.

alter table public.coordinations
  add column if not exists decisions jsonb;
