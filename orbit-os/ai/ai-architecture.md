# AI Architecture

**Version:** 1.0  
**Status:** Architectural

## Layers

The AI platform separates experience, orchestration, context, planning, model access, tools, memory, guardrails, and evaluation. Domain services remain authoritative.

## Flow

A request establishes actor, workspace, intent, authority, and relevant context; the orchestrator chooses a model or deterministic path, plans bounded work, invokes approved tools, and records outcomes.

## State

Models are stateless processors. Durable state lives in governed memory and domain systems; execution state is explicit, resumable, and auditable.

## Asynchrony

Long-running work uses durable jobs with checkpoints, cancellation, budgets, and human review points. Events awaken agents only within subscribed scope.

## Evolution

Each layer exposes stable contracts so models, retrieval methods, and orchestration techniques can change without rewriting product semantics.
