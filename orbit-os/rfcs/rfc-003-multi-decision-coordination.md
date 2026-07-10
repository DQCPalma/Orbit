# RFC-003: Multi-decision coordination

**Status:** Implemented
**Version:** 1.0
**Date:** 2026-07-10
**References:** `rfc-001-group-coordination.md`, `rfc-002-domain-templates.md`, `foundations/north-star.md`

## Summary

Let one coordination carry **several decisions** instead of one. A trip is not a
single question — it is *when*, *where*, and *how much*. RFC-002 made a
coordination's single decision pluggable (`time` | `choice`); RFC-003 composes
those decision kinds into an ordered set inside one coordination, one tokenized
participant link, and one inbox object. This turns single-question archetypes
into complete life coordinations: a trip, a party, a wedding — planned in one
place, driven to a set of closed decisions.

## Motivation

Real coordination is multi-decision. Forcing one coordination per question
fragments the group's attention across many links and loses the shared context
("we picked June 20, so the venue must be free then"). The North Star's promise —
"you want to coordinate something in life and Orbit resolves it" — requires a
coordination to hold the whole plan, not one slice of it.

The substrate already exists: RFC-002's `time` and `choice` decisions carry
options, collect tokenized responses, and converge deterministically. RFC-003
composes them; it invents no new coordination mechanics.

## Model

A coordination gains a canonical `decisions[]`, each entry:

- `id`, `order`, `kind` (`time` | `choice`), `prompt` ("When?", "Where to?"),
  `options[]`, `decision` (the closed outcome or `null`).

Participant responses become per-decision:
`participant.responses = { [decisionId]: { [optionId]: 'yes' | 'no' } }`.

Convergence runs **per decision** with the unchanged RFC-001 rules. The
coordination is `collecting` until every decision is closed; it closes as
`scheduled` if any `time` decision produced a calendar event, else `decided`.

### Backward compatibility

Single-decision coordinations are simply `decisions` of length 1. Every view
mirrors `decisions[0]` onto the legacy top-level fields (`options`,
`decisionKind`, `decision`, `convergence`, and the flattened
`participant.responses`), so all Phase A–C / RFC-002 UI, tests, and API
consumers keep working untouched. Multi-decision UI activates only when
`decisions.length > 1`. Legacy stored records (no `decisions[]`) are normalized
on read into a one-element `decisions[]`.

## API

- `POST /api/coordinations` — a template may define multiple decisions. For each
  `time` decision Orbit auto-proposes windows; for each `choice` decision the
  owner supplies (or accepts template-default) options.
- `POST /api/public/coordination/:id/respond` — accepts
  `{ decisions: { [decisionId]: { [optionId]: answer } } }` (new) or the legacy
  `{ responses: { [optionId]: answer } }` (applied to the first decision).
- `POST /api/coordinations/:id/decide` — `{ decisionId, optionId }` closes one
  decision; omitting `decisionId` closes the first (legacy). The coordination
  closes when all its decisions are closed. `POST /:id/decide` with
  `{ confirmAllRecommended: true }` closes every open decision on its
  recommendation in one call.

## Templates

Multi-decision archetypes (RFC-002 registry gains a `decisions[]` spec):

- **Trip** — dates (`time`), destination (`choice`), budget (`choice`).
- **Party** — date (`time`), venue (`choice`).
- **Wedding** — date shortlist (`choice`), venue (`choice`), guest size (`choice`).
- **Offsite / event** — dates (`time`), location (`choice`).

Single-decision templates (dinner, meeting, trip-destination, …) keep exactly
one decision. Adding an archetype — single or multi — stays data in the registry.

## UI

- **Participant page**: one page, one link, a section per decision (time sections
  keep the calendar-connect affordance; choice sections do not). One submit
  records answers to all decisions. Progress reflects the whole plan.
- **Inbox**: a coordination card shows each decision with its own progress,
  recommendation, and confirm; a "Confirm all recommended" action closes the
  plan in one step when every decision has a recommendation.
- **Studio**: a multi-decision template renders a compact editor — one row per
  decision with its prompt, and for `choice` decisions an options field prefilled
  with template defaults. Participants are shared across the whole plan.

## Non-goals (v1)

- Cross-decision constraints (e.g. "venue must be free on the chosen date").
  Decisions are independent in v1; dependency rules are a later RFC.
- Orbit generating `choice` options itself.
- External execution (booking the trip). `time` decisions still create calendar
  events; the rest record outcomes.

## Alignment with the North Star

- **Platform Before Products:** a trip is a template composing existing decision
  kinds — no new machine.
- **Coordination Before Automation:** every decision still converges
  deterministically and waits for human approval.
- **Trust Before Scale:** one link, visible per-decision state, no new data access.

## Rollout

1. `decisions jsonb` migration; canonical `decisions[]` with backward-compatible
   mirrors; per-decision convergence and views.
2. Multi-decision templates; create/respond/decide over decisions[].
3. Participant, inbox, and Studio multi-decision UI.
4. E2E: a full trip (dates → destination → budget) end to end alongside the
   unchanged single-decision flows.
