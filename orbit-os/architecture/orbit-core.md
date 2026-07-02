# Orbit Core

**Version:** 0.1  
**Status:** Architectural

## Why it exists

Orbit v1 proves coordination through scheduling: an intention becomes shared availability, a decision, a commitment, calendar effects, and communication. The wider Orbit thesis requires the same lifecycle to work across more domains without turning each product into an unrelated set of workflows.

Orbit Core defines that shared internal language. It separates intent, context, option generation, accountable decision, planning, execution, and learning so each stage can evolve without one assistant, provider, or domain owning the system.

## Relationship to the current application

The current application remains the production scheduling system. Its User, Account, CalendarConnection, AvailabilityRule, MeetingType, BookingLink, Booking, Guest, and Notification models remain authoritative.

Core does not replace these entities. A scheduling module may project selected domain state into Core contracts, use a Core capability, validate the result against scheduling policy, and continue to commit through the existing domain authority.

```text
Existing Orbit UI and API
        ↓
Scheduling application and domain modules
        ↕ explicit projections and contracts
Orbit Core coordination engines
        ↓
Provider adapters and existing effect handlers
```

## Adoption rules

- No big-bang rewrite.
- No Core database owned merely for architectural symmetry.
- No production route changes without a separate implementation decision.
- Adopt one proven seam at a time behind current behavior.
- Require behavioral parity, authorization, idempotency, observability, and rollback.
- Keep provider credentials and raw payloads behind existing integration boundaries.

## Architectural fit

Core remains compatible with the modular-monolith strategy. Its engines are logical modules with contracts, not predetermined microservices. Domain policy stays with the owning module. Core may coordinate scheduling, but it must not become the source of truth for calendar or booking rules.

AI may assist intent interpretation, option ranking, and explanation. It is never required for the Core lifecycle, and its output does not bypass validation, authority, or human review.

## Near-term implication

This build creates vocabulary and boundaries only. The next architectural task should select one scheduling seam, write a parity specification, and decide whether implementation evidence justifies introducing a runtime Core module.
