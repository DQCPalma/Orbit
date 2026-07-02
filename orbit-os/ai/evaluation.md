# AI Evaluation

**Version:** 1.0  
**Status:** Architectural

## Purpose

Evaluation determines whether AI reduces coordination effort safely and reliably. Fluency is not a sufficient measure.

## Layers

Use unit checks for contracts, scenario suites for task behavior, adversarial tests for abuse, offline benchmarks for model changes, and production outcome monitoring.

## Metrics

Measure task completion, correctness, groundedness, tool accuracy, unnecessary steps, latency, cost, user correction, refusal quality, privacy, and authority violations.

## Datasets

Evaluation sets represent real Orbit tasks, difficult edge cases, languages, accessibility needs, and changing provider behavior. Sensitive examples are governed and minimized.

## Release

Material changes require baseline comparison, risk review, staged exposure, and rollback criteria. Human review calibrates automated judges, never merely confirms them.
