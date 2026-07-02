# Testing

**Version:** 1.0  
**Status:** Architectural

## Philosophy

Tests create confidence in behavior and change. Prioritize consequential domain rules, permissions, coordination lifecycle, provider boundaries, and failure recovery.

## Layers

Use unit tests for pure rules, integration tests for database and adapters, contract tests for providers and APIs, and end-to-end tests for critical user journeys.

## Quality

Tests are deterministic, isolated, readable, and assert outcomes rather than implementation detail. Flaky tests are defects and are fixed or quarantined with ownership.

## Production Reality

Local JSON tests do not prove production database migrations or policies. Provider-specific schema, authorization, and integration behavior require dedicated verification.

## Release

Every defect should prompt the smallest useful regression test. Coverage informs risk but is never the goal by itself.
