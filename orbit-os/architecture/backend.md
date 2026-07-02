# Backend Architecture

**Version:** 1.0  
**Status:** Architectural

## Role

The backend enforces domain rules, permissions, consistency, and integration boundaries. It is the sole authority for consequential coordination actions.

## Modularity

Domain modules expose explicit application services and events. Infrastructure concerns—persistence, queues, providers, email, payments, and models—enter through adapters.

## Transactions

Changes to a commitment and its authoritative state complete atomically where possible. External effects follow through durable outbox events and idempotent workers.

## Background Work

Slow, retryable, scheduled, or provider-dependent work runs outside request paths. Jobs carry minimal context, explicit tenancy, idempotency keys, retry policy, and trace linkage.

## Evolution

Keep synchronous paths short and extract services only where operational evidence outweighs distributed-system cost.
