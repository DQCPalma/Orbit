# Orbit Core Architecture

**Version:** 0.1  
**Status:** Conceptual

## Architectural shape

Orbit Core is a logical platform layer, not an instruction to create six services. It may begin inside the existing modular monolith behind explicit module interfaces. Deployment boundaries should follow proven scaling, ownership, security, or reliability needs.

The engines form a pipeline with feedback, but callers may use only the stages a coordination task requires. A deterministic scheduling request should not invoke AI or a learning loop merely because those capabilities exist.

## Intent Engine

**Responsibility:** Convert a human, system, or agent request into a normalized objective with actors, desired outcome, scope, urgency, ambiguity, and success conditions.

**Inputs:** Natural language, structured commands, product events, actor identity, current interaction.

**Outputs:** A normalized `Intent`, unresolved questions, confidence, and required authority.

**Must not:** Invent user goals, resolve material ambiguity silently, retrieve broad private context, choose an option, or perform an action.

## Context Engine

**Responsibility:** Assemble the smallest sufficient, authorized, and current context package needed to coordinate the intent.

**Inputs:** Intent, actor, permissions, authoritative domain state, permitted memory, provider projections, retrieved knowledge.

**Outputs:** Context with provenance, freshness, known constraints, preferences, resources, and explicit gaps or conflicts.

**Must not:** Treat all accessible data as relevant, cross privacy boundaries, mutate source systems, hide stale data, or make the final decision.

## Coordination Engine

**Responsibility:** Produce feasible coordination options by reconciling participants, resources, time, constraints, and preferences.

**Inputs:** Intent, context, domain policies, provider capabilities, coordination strategy.

**Outputs:** Ranked `CoordinationOption` values with feasibility, trade-offs, assumptions, and unresolved dependencies.

**Must not:** Override hard constraints, disguise a preference as a requirement, commit resources, or use ranking as implicit consent.

## Decision Engine

**Responsibility:** Select, request selection of, or reject options according to authority, risk, policy, and user preference.

**Inputs:** Options, actor authority, decision policy, risk classification, prior approvals.

**Outputs:** A `Decision` with rationale, decision-maker, confidence, approval state, and expiry where relevant.

**Must not:** Grant itself authority, approve consequential action through model confidence alone, alter options after approval, or conceal who made a decision.

## Execution Engine

**Responsibility:** Convert an approved decision into an observable plan and carry out authorized actions through provider adapters.

**Inputs:** Decision, plan policy, adapter capabilities, credentials by secure reference, idempotency context.

**Outputs:** `Plan`, action lifecycle events, `ExecutionResult` values, recovery state, and authoritative domain updates.

**Must not:** Execute an unapproved material change, pass provider secrets into model context, claim success before provider confirmation, or erase partial failure.

## Learning Engine

**Responsibility:** Derive bounded signals from outcomes and corrections so future coordination can improve with permission.

**Inputs:** Intent, options, decision, execution results, explicit feedback, corrections, operational metrics.

**Outputs:** `LearningSignal` values, evaluation findings, and proposed preference or policy changes.

**Must not:** Silently rewrite intent, infer sensitive traits, convert one-off behavior into a durable preference without basis, or train on data outside consent and retention rules.

## Cross-cutting requirements

- Identity and authorization are enforced before each consequential transition.
- Every material object carries stable identity, ownership or scope, timestamps, and provenance.
- Plans and actions are idempotent where possible, cancellable where feasible, and recoverable by design.
- Domain policy remains in domain modules; Core coordinates it but does not flatten it.
- Observability answers whether coordination succeeded, not only whether code ran.
- AI output is untrusted input until validated against contracts, policy, and authoritative state.
