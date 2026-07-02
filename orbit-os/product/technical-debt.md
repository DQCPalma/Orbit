# Technical Debt

**Version:** 1.0  
**Status:** Architectural

## Definition

Technical debt is a deliberate compromise that creates future cost or risk. It is acceptable only when visible, bounded, owned, and cheaper than resolving it now.

## MVP Tolerance

Accept a modular monolith, one provider, manual support procedures, limited configuration, and simple database-backed search. These choices reduce scope without compromising core correctness.

## Not Acceptable

Do not defer server authorization, credential protection, migration integrity, idempotency, time-zone correctness, accessibility of the core journey, backups, error visibility, or deletion obligations.

## Register

Record each debt item with context, consequence, affected domain, trigger for repayment, owner, and review point. Avoid vague cleanup backlogs.

## Repayment

Reserve capacity after launch for reliability and architectural friction demonstrated by use. Repay debt before building on top of it when it threatens safety, speed, or coherent boundaries.

## Warning Signs

Repeated cross-module writes, provider logic in domain code, manual production repair, permission exceptions, unbounded retries, growing flaky tests, and unexplained latency trigger architectural work.
