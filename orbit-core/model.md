# Universal Coordination Model

**Version:** 0.1  
**Status:** Conceptual

The universal model captures the common structure of coordination while leaving domain meaning to domain modules. A concept belongs in Core only when it remains useful across substantially different coordination tasks.

## Intent

The outcome an actor wants to bring about. It records purpose, scope, urgency, success conditions, and ambiguity without assuming a solution.

## Actor

The authenticated human, system, or agent initiating or controlling coordination. An actor has identity, authority, and accountability.

## Participant

A person, group, organization, or agent whose involvement matters to the outcome. A participant may differ from the initiating actor and may require consent.

## TimeWindow

A bounded period in which something may or should occur. It preserves named time-zone context, flexibility, recurrence, and confidence where relevant.

## Constraint

A condition that a valid option must satisfy. Constraints are explicit, sourced, scoped, and classified as hard or soft. Hard constraints cannot be traded away by ranking.

## Preference

A desired quality used to compare otherwise valid options. Preferences carry owner, strength, provenance, and expiry. They do not become constraints through repetition alone.

## Context

The smallest authorized collection of facts needed to coordinate the intent. Context includes provenance, freshness, relevance, and known gaps.

## Resource

Anything scarce or assignable that an option may require: a room, calendar slot, budget, vehicle, clinician, aircraft, document, or agent capability.

## Option

A feasible candidate outcome. It describes what could happen, how it satisfies constraints, how it serves preferences, and what trade-offs or assumptions remain.

## Decision

An accountable selection, rejection, or request for more information. It identifies the decision-maker, authority basis, rationale, approval state, and the exact option selected.

## Plan

A bounded sequence or graph of actions that can realize an approved decision. It records dependencies, review points, completion criteria, and recovery behavior.

## Action

One authorized, observable unit of work. An action declares its executor, target, input, idempotency key, preconditions, and expected result.

## ExecutionResult

The durable outcome of attempting an action. It distinguishes success, partial success, rejection, retryable failure, permanent failure, cancellation, and unknown state.

## LearningSignal

A bounded observation that may improve future coordination: explicit feedback, a corrected assumption, an option rejection, a provider failure, or an outcome measure. It is evidence, not an automatic rule.

## Relationships

- An Actor creates or adopts an Intent.
- An Intent involves zero or more Participants and one Context package at a given revision.
- Context contains Constraints, Preferences, TimeWindows, and Resources by reference or projection.
- The Coordination Engine produces Options for an Intent.
- A Decision refers to one immutable option revision or rejects the available set.
- A Plan realizes one approved Decision through ordered Actions.
- Each action attempt produces an ExecutionResult.
- The full lifecycle may produce LearningSignals.

## Invariants

- Intent is distinct from proposed solution.
- Actor is distinct from participant.
- Constraint is distinct from preference.
- Context is scoped, authorized, and versioned rather than an unbounded data dump.
- An option is not a commitment.
- A decision is not execution.
- An action has one accountable executor and an idempotency boundary.
- Partial external success remains visible and recoverable.
- Learning never changes authority or durable preference silently.
