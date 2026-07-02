# Model Strategy

**Version:** 1.0  
**Status:** Architectural

## Abstraction

Orbit uses a model gateway that normalizes capabilities, policy, telemetry, budgets, and failure handling while preserving provider-specific strengths behind adapters.

## Selection

Choose models by task quality, latency, cost, privacy, context need, modality, and reliability. One default model need not serve every task.

## Resilience

Support fallback for eligible tasks, but never silently lower safety or privacy guarantees. Provider outages degrade to deterministic paths, queued work, or honest unavailability.

## Portability

Domain logic, prompts, tools, memory, and evaluation remain independent of a provider. Portability is tested through representative task suites.

## Evolution

Adopt new models only after evaluation on Orbit tasks and staged production evidence. Novelty alone is not a reason to migrate.
