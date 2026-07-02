# Database Architecture

**Version:** 1.0  
**Status:** Architectural

## Primary Store

Use a relational database as the system of record because commitments, identities, workspaces, permissions, and scheduling rules require constraints and transactions.

## Ownership

Each domain owns its schema and invariants. Shared identifiers are stable; direct cross-domain writes are prohibited, and read models may combine data for product needs.

## Tenancy

Workspace scope is explicit on every tenant-owned record. Actor identity and active workspace remain distinct throughout queries, policies, logs, and audit history.

## Change

Schema changes are versioned, reviewed, backward compatible during rollout, and verified for every production provider. Destructive migration follows proven backfill and rollback stages.

## Lifecycle

Retention, archival, deletion, and restoration are designed by data class. Backups are encrypted and recovery is tested, not merely configured.
