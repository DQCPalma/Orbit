# Infrastructure

**Version:** 1.0  
**Status:** Architectural

## Cloud Strategy

Prefer managed cloud services for compute, relational data, queues, object storage, secrets, and observability. Operational simplicity is a scaling advantage for a small team.

## Environments

Development, test, preview, staging, and production are isolated by credentials and data. Production data never becomes casual test data.

## Compute

Stateless application instances scale horizontally; workers scale independently by queue pressure. Scheduled work uses durable scheduling rather than process-local timers.

## Configuration

Infrastructure and configuration are versioned and reproducible. Secrets live in managed secret systems, rotate, and never enter source or client bundles.

## Resilience

Design for zonal failure first, with regional recovery based on measured business requirements. Dependencies have timeouts, budgets, and graceful degradation.
