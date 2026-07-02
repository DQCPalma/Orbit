# Orbit Core Roadmap

**Version:** 0.1  
**Status:** Directional

Progress is gated by evidence and reliability, not dates. Each phase must preserve the previous phase and prove that the shared model reduces coordination effort without weakening authority or trust.

## Phase 1 — Scheduling uses Orbit Core

- Map existing scheduling concepts to Core intent, context, option, decision, plan, and result contracts.
- Begin with one narrow path, such as availability option generation, behind the existing API.
- Preserve Booking, MeetingType, CalendarConnection, and notification authority in their current domain modules.
- Add parity, idempotency, reconciliation, and rollback tests before expanding adoption.

**Exit evidence:** The same scheduling behavior is at least as correct, observable, and maintainable through a Core boundary, with no user-facing regression.

## Phase 2 — Family coordination

- Support multiple personal participants, shared consent, household context, polls, and low-risk reservations.
- Keep each person’s privacy and authority distinct from shared family context.

**Exit evidence:** Families complete recurring multi-person coordination with less messaging and no ambiguity about who approved an action.

## Phase 3 — Travel coordination

- Add linked resources, changing price and availability, multi-step plans, expiry, payment approval, and itinerary recovery.
- Strengthen reconciliation and compensation for partial external success.

**Exit evidence:** Orbit can prepare and execute an approved travel plan while preserving cost, booking references, changes, and recovery state.

## Phase 4 — Health, social, and personal coordination

- Introduce domain-specific privacy, consent, escalation, eligibility, and retention policy modules.
- Support sensitive coordination only where provider and operational controls are mature.

**Exit evidence:** Domain policy prevents unsafe automation and the system can prove minimum necessary data use and accountable decisions.

## Phase 5 — Human and AI agent coordination

- Give agents explicit identity, delegated authority, budgets, tools, lifecycles, and auditability.
- Coordinate across human and agent participants while retaining human review for material decisions.
- Allow external agents to use versioned Core contracts through governed interfaces.

**Exit evidence:** Agents measurably increase coordination capacity without silent authority expansion, loss of context, or reduced human control.

## Persistent non-goals

- Do not create a general workflow engine before coordination use cases require one.
- Do not centralize all domain data in Core.
- Do not use AI where deterministic behavior is clearer and safer.
- Do not broaden product scope merely because the model can represent it.
