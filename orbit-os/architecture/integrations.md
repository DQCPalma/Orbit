# Integrations Architecture

**Version:** 1.0  
**Status:** Architectural

## Boundary

Integrations are anti-corruption layers between Orbit's stable domain model and changing provider APIs. Provider concepts must not leak into core rules.

## Lifecycle

Each connection has verified ownership, minimal scope, encrypted credentials, health state, synchronization cursor, and revocation path.

## Synchronization

Use webhooks where reliable, backed by reconciliation. Processing is idempotent, ordered where necessary, tolerant of duplicates, and explicit about conflicts.

## Failure

Provider rate limits, expiry, delay, and partial outage are normal states. Orbit degrades safely, reports stale context, retries with bounds, and preserves recovery.

## Expansion

Add integrations based on coordination value and supportability, not catalog size.
