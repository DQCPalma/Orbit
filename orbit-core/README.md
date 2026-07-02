# Orbit Core

**Version:** 0.1  
**Status:** Architectural foundation

Orbit Core is the internal coordination platform behind Orbit. It provides a common way to represent an intention, assemble the context around it, develop viable options, make a decision, execute authorized actions, and learn from the outcome.

Orbit Core is not a replacement for Orbit v1. Scheduling remains the first production product and the source of concrete domain evidence. Core begins as a set of stable concepts and boundaries that scheduling can adopt incrementally when doing so improves the product.

## Properties

- **Domain-agnostic:** the model describes coordination without embedding calendar, travel, health, family, or workplace rules in the core.
- **Provider-agnostic:** external systems are reached through adapters; provider objects and credentials do not enter the universal model.
- **AI-assisted, not AI-dependent:** models may interpret intent, rank options, and explain trade-offs, but deterministic paths and human decisions remain valid.
- **Authority-aware:** an actor may inspect, propose, decide, or execute only within explicit permission and risk boundaries.
- **Progressively adoptable:** existing Orbit behavior is not rewritten merely to conform to a future abstraction.

## Intended reach

Orbit Core is designed to power scheduling first, then family, travel, health, work, and human–agent coordination. These domains share a coordination shape, not necessarily the same policies or user experience.

## Core flow

`Intent → Context → Options → Decision → Plan → Actions → Results → Learning`

Each transition has an explicit contract. No engine owns the whole process, and no external side effect occurs without authority, validation, and an execution record.

## Documents

- `architecture.md` defines the engines and their boundaries.
- `model.md` defines the universal coordination concepts.
- `contracts.md` gives conceptual TypeScript-style contracts.
- `examples.md` applies one model to six different domains.
- `roadmap.md` defines an evidence-led adoption sequence.

## Current boundary

Orbit Core introduces no runtime dependency, database migration, API route, or production integration. The current application remains authoritative for scheduling until a separately reviewed implementation plan moves a proven capability behind a Core contract.
