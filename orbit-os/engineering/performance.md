# Performance

**Version:** 1.0  
**Status:** Architectural

## Goal

Performance protects momentum and system capacity. Optimize user-visible latency and successful completion, not isolated benchmark numbers.

## Budgets

Define budgets for page readiness, interaction response, API latency, background completion, payload size, and critical database queries.

## Method

Measure before optimizing. Remove unnecessary work, reduce round trips, choose efficient data shapes, index proven access paths, and cache only with clear invalidation.

## Frontend

Prioritize useful content, limit JavaScript and layout instability, and test on mobile hardware and constrained networks.

## Guardrails

Track regressions in CI and production. Performance changes must preserve correctness, accessibility, and maintainability.
