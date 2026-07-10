# RFC-002: Domain templates and decision kinds

**Status:** Implemented
**Version:** 1.0
**Date:** 2026-07-10
**References:** `rfc-001-group-coordination.md`, `foundations/north-star.md` ("Platform Before Products")

## Summary

Generalize group coordination from a single hard-coded shape ("propose calendar
windows, vote, schedule") into a **template engine**: a small registry of domain
archetypes (dinner, meeting, trip, party, wedding, and more) that parameterize
the *same* coordination machine. Each archetype differs in parameters, not in
code. To cover archetypes whose decision is not a time, introduce a second
**decision kind** — `choice` (vote among named options: destinations, venues,
restaurants) — alongside the existing `time` kind. Both kinds reuse the entire
Phase A–C machine: tokenized participant links, one-tap responses, deterministic
convergence, reminders, owner approval, confirmation emails, and the inbox.

This is the North Star's "Platform Before Products" made real: adding an
archetype is data, not a feature branch.

## Motivation

RFC-001 shipped one archetype hard-wired into the flow (schedule a group time).
But "coordinate anything in life" spans decisions that are not times — *which*
destination, *which* venue, *which* restaurant — and archetypes with different
defaults (a dinner closes in days; a wedding date in weeks). Today each of those
would tempt a new feature. The North Star forbids that: the machine is the
product; archetypes are templates over it.

## Decision kinds

A coordination carries a `decisionKind`:

- **`time`** (RFC-001): Orbit proposes concrete calendar windows from the owner's
  real availability; participants mark each *works/can't*; the winner becomes a
  calendar event. Phase B (participant calendar connect) and Phase C (relational
  weekday/period memory) apply here.
- **`choice`** (new): the owner supplies named options (e.g. three destinations);
  participants mark each *in/out*; the winner is recorded and everyone is
  notified. No calendar event, no free/busy — the convergence, tokens, emails,
  reminders, and inbox are otherwise identical.

Both kinds are the same primitive with the same `options[] + participants[]
+ decision` shape. `time` options are `{ id, date, start, end, label }`;
`choice` options are `{ id, label }`. Convergence only reads `responses[optionId]`,
so it is kind-agnostic already.

## Template registry

`src/server/templates.js` exports an ordered list of archetypes. Each entry:

- `id`, `label`, `icon`, `description`
- `category` (social, work, family, travel, health, celebration, …)
- `decisionKind` (`time` | `choice`)
- `defaultDurationMinutes`, `defaultDeadlineDays`
- `optionPrompt` — placeholder guiding the owner's named options (`choice` only)
- `goalPlaceholder` — Studio hint

Seed archetypes: dinner, meeting, call, family time, weekend plan (`time`);
trip destination, party venue, restaurant pick, wedding date shortlist,
gift decision (`choice`). New archetypes are appended here — nothing else.

## API

- `GET /api/coordinations/templates` — the registry for the Studio picker.
- `POST /api/coordinations` — gains `templateId`. The template sets
  `decisionKind`, `category`, duration, and deadline defaults. For `time`,
  Orbit auto-proposes windows (biased by relational memory). For `choice`, the
  owner's `options: [{ label }]` are required.
- `decide` schedules a calendar event for `time` (status → `scheduled`) and
  records the outcome for `choice` (status → `decided`); both notify everyone.

## Data model

Add `decision_kind text not null default 'time'` to `coordinations`. Existing
rows and JSON records default to `time`, so Phase A–C behavior is unchanged.

## UI

- **Coordination Studio**: a template picker. Selecting a `time` template shows
  the duration control; a `choice` template swaps it for an options field
  (one per line). Everything else — participants, invites — is shared.
- **Inbox**: unchanged; a `choice` card simply shows named options instead of
  times. The recommendation, progress, and vote chips are identical.
- **Participant page**: unchanged except the calendar-connect button is hidden
  for `choice` (there is nothing to free/busy-match).

## Learning

Phase C relational memory (weekday/period) is meaningful only for `time`
coordinations and is recorded only for them. A future revision may learn
`choice` preferences (e.g. this group's favored destinations), but that is out
of scope here.

## Non-goals (v1)

- Multi-decision coordinations (a trip that sequences dates *then* destination
  *then* budget in one object). This RFC keeps one decision per coordination but
  makes that decision's *kind* pluggable. Sequencing is a follow-up RFC that
  composes several decisions — the registry and kinds defined here are the
  substrate for it.
- Orbit generating `choice` options itself (owner supplies them in v1).
- External execution (booking the trip, reserving the venue).

## Alignment with the North Star

- **Platform Before Products:** archetypes are registry entries; the machine is
  untouched. Dinner and wedding differ in parameters.
- **Coordination Before Automation:** `choice` still converges deterministically
  and waits for human approval.
- **Trust Before Scale:** no new data access — `choice` needs no calendar at all.

## Rollout

1. `decision_kind` migration.
2. Template registry + `GET templates`.
3. `choice` support through build/convergence/views/decide (guard calendar paths).
4. Studio template picker + options field; participant page connect gating.
5. E2E: a `choice` coordination end to end alongside the existing `time` flow.
