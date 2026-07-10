# RFC-001: Group Coordination Pages

**Status:** Implemented (Phases A, B, C)
**Version:** 1.0
**Date:** 2026-07-10
**References:** `foundations/north-star.md`, `orbit-core/architecture.md`, `orbit-core/roadmap.md` (Phase 2)

## Summary

Extend Orbit from single-actor coordination to multi-participant coordination. A user expresses an intent that involves other people. Orbit generates candidate time windows from the owner's real calendar, publishes a coordination page that participants use without an account, drives the response loop to a closed decision, and executes the approved outcome on every calendar.

This is the first user-visible expression of the Coordination OS thesis: Orbit does not merely suggest options to one person — it carries a group from intention to a committed outcome.

## Motivation

- The current `/api/orbit-core/coordinate` endpoint plans only for the requesting user. Participants are extracted from the intent text but are never contacted; the coordination loop between people — the hardest and most valuable part — still happens outside Orbit.
- Booking pages already prove the load-bearing pattern: only one side needs an account, and tokenized links (`bookingManageToken`) give guests safe, scoped access. Group coordination generalizes that pattern.
- Personal assistants can suggest; only a coordination layer between people can converge and close. This capability is the moat no single-user assistant replicates.

## The flow, end to end

1. **Intent.** The owner writes an intent in Coordination Studio ("dinner with João and Maria next week"). The existing pipeline (`resolveTemporalIntent`, intent engine, clarification loop) extracts category, participants, duration, and time frame. Participant emails are the one new required clarification.
2. **Options.** The coordination engine generates 3–5 candidate windows from the owner's real availability (`buildCalendarContext` + `googleFreeBusyContext`), ranked by preference fit and coordination memory.
3. **Coordination object.** Orbit creates a `Coordination` — a durable, stateful primitive holding intent, options, participants, deadline, and state.
4. **Invitations.** Each participant receives an email (existing Resend infrastructure) with a tokenized link to the coordination page. No account, no signup, no app install.
5. **Responses.** The public coordination page shows the candidate windows. A participant marks each option as *works* / *doesn't work* with one tap, and may add a note. Mobile-first, reusing booking-page styles.
6. **Convergence.** Orbit tracks response state. The reminder cron nudges non-responders. When every participant has responded, or the deadline arrives, the decision engine applies deterministic convergence rules (below).
7. **Approval.** The owner confirms the winning option with one tap. `requiresHumanApproval` is preserved — Orbit prepares and recommends; the human commits.
8. **Execution.** The existing execution machinery creates the calendar event with all attendees, sends confirmations to everyone, and the coordination page becomes the confirmation view.
9. **Learning.** `coordination_memory` records the group, the options offered, the responses, and the outcome — the seed of relational memory (patterns per group of people, not just per user).

## State machine

```
draft → collecting → ready → decided → scheduled
                 ↘ expired          ↘ cancelled
```

- `draft`: options generated, invitations not yet sent.
- `collecting`: invitations sent, awaiting responses. Reminder cron may nudge.
- `ready`: all responses in, or deadline reached; a recommendation awaits owner approval.
- `decided`: owner approved an option; execution pending.
- `scheduled`: calendar event created and confirmations sent. Terminal.
- `expired`: deadline passed without a viable option. Owner may relaunch with new options. Terminal.
- `cancelled`: owner cancelled; participants are notified. Terminal.

## Convergence rules (v1, deterministic)

1. An option acceptable to **all** participants wins. Ties break by owner preference fit, then earliest date.
2. If no option is acceptable to all, the option with the highest acceptance count is recommended to the owner with an explicit trade-off explanation ("works for João, not for Maria").
3. The owner always confirms before execution. Orbit never commits a group outcome on model confidence alone.

No AI free-form negotiation in v1. Deterministic rules are explainable, testable, and align with "Coordination Before Automation".

## Data model

New primitive `coordinations` (Supabase table + JSON-provider equivalent):

- `id`, `owner_user_id`, `intent_text`, `goal`, `category`, `status`, `timezone`
- `options` jsonb — `[{ id, date, start, end, label }]`
- `participants` jsonb — `[{ id, name, email, tokenHash, invitedAt, respondedAt, responses: { optionId: "yes" | "no" }, note }]`
- `decision` jsonb — selected option, rationale, decided_by, decided_at
- `deadline`, `booking_id` (once scheduled), `created_at`

Booking and calendar authority stay in their existing domain paths; a coordination *references* the booking it produces, it does not replace the booking model.

## API surface

Authenticated:

- `POST /api/coordinations` — create from a coordinate result (options + participants)
- `GET /api/coordinations` — coordination inbox (live states)
- `GET /api/coordinations/:id` — detail
- `POST /api/coordinations/:id/decide` — owner approval of an option
- `POST /api/coordinations/:id/remind` — manual nudge
- `POST /api/coordinations/:id/cancel`

Public (tokenized, no account):

- `GET /api/public/coordination/:id?token=` — participant view
- `POST /api/public/coordination/:id/respond?token=` — participant responses

Cron: extend `/api/cron/reminders` to nudge non-responders and close expired coordinations.

## UI

- **Coordination Studio** gains a participant step when the intent involves other people: confirm names + emails, review the candidate options, send.
- **Coordination inbox**: every live coordination as a stateful object — "Dinner with João and Maria — 1 of 2 responded, waiting on Maria for 2 days, closes Friday." This inbox, not chat, is the heart of the OS experience.
- **Public coordination page**: option grid, one-tap responses, owner branding, confirmation state. Reuses booking-page layout and styles.

## Email

Three templates over the existing `sendEmail`/Resend infrastructure: invitation, reminder, confirmation. Every email carries the participant's tokenized link.

## Phases

- **Phase A (MVP): implemented 2026-07-10.** The full flow above with manual
  participant responses. Delivered as `src/server/coordinations.js` (domain +
  provider-aware store + emails), `src/server/routes/coordinations.js`
  (authenticated router), tokenized public participant routes in
  `routes/public.js`, cron nudging/expiry, the `coordinations` migration, the
  Coordination Studio + inbox in `public/app.js`, and the standalone
  `public/coordination.html` participant page. Covered end to end by
  `tests/e2e.mjs`.
- **Phase B: implemented 2026-07-10.** One-click "connect Google Calendar" on
  the participant page for automatic availability matching, plus a participant →
  owner signup CTA on the confirmation screen. This is the growth loop: every
  coordination exposes Orbit to new people at the exact moment it is useful, and
  converts participants into owners. Delivered as `googleFreeBusyIntervals`
  (raw-token free/busy, `calendar.freebusy` scope), `applyCalendarAvailability`
  (reviewable draft, human confirmation preserved), the public
  `:id/connect` + `google/callback` routes with a full mock path, and the
  connect button / auto-fill banner / growth CTA in the participant page.
  Operational: add `GOOGLE_COORDINATION_REDIRECT_URI` to the Google OAuth app's
  authorized redirect URIs.
- **Phase C: implemented 2026-07-10.** Relational memory — convergence patterns
  per participant group ("this group prefers Thursday evenings") feed option
  generation. Delivered as the `coordination_relations` store (per owner +
  participant email, weekday/period acceptance counts), `groupPreferences`
  aggregation with a plain-language insight, `recordCoordinationRelations`
  learning on every scheduled outcome, and weekday/period weighting inside
  `proposeCandidateWindows` (never proposing a busy slot; unchanged with no
  memory). The insight is surfaced in the Studio and covered by `tests/e2e.mjs`.
  Operational: run `supabase/coordination-relations-migration.sql`.

## Non-goals (v1)

- Venue, restaurant, travel, or any external reservation execution.
- Multi-decision coordinations (trips, weddings, events with phases). The same primitive will support them later as templates; v1 proves single-decision convergence.
- Channels beyond email (WhatsApp, SMS come later; email is universal and already built).
- Participant accounts or logins.
- AI negotiation between participants.

## Success metrics

- Time from intent to `decided`.
- Share of coordinations reaching `decided` without the owner manually chasing anyone.
- Participant response rate within 48 hours.
- Participant → owner signup conversion (Phase B).

## Alignment with the North Star

- **Human Control:** owner approval gates execution; participants consent by responding.
- **Coordination Before Automation:** deterministic convergence before any AI negotiation.
- **Platform Before Products:** this is a template over the existing engine pipeline, not a parallel feature. Dinner, family vacation, and wedding differ in parameters, not in machinery.
- **Trust Before Scale:** email + explicit responses + visible state before autonomous action.

## Foundation prerequisites

This RFC adds roughly ten routes and a new primitive. Before implementation:

1. Split `server.js` into domain modules (auth, bookings, integrations, public, orbit-core, coordinations) behind a thin router.
2. Add CI (GitHub Actions: `node --check` + `npm test` on every push and PR) — `main` deploys to production and currently has no automated gate.
3. Fix the failing Stripe webhook E2E assertion (`tests/e2e.mjs:96`).
4. New Supabase migration: `coordinations` table with owner-scoped RLS.
