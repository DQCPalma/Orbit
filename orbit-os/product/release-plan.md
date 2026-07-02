# Release Plan

**Version:** 1.0  
**Status:** Architectural

## Release Philosophy

Ship small compatible increments to internal and limited users while the product is built. Each phase ends in a usable, testable system rather than a collection of unfinished layers.

## Phase 0 — Foundation

Confirm scope, domain language, production schema, environments, analytics events, error taxonomy, and release pipeline. Exercise account creation and one production deployment.

## Phase 1 — Calendar Truth

Complete authentication, provider connection, token lifecycle, synchronization, reconciliation, and internal availability calculation. Validate time zones, stale state, and disconnect behavior.

## Phase 2 — Booking Slice

Enable one meeting type, availability rules, public booking, final conflict check, event creation, and confirmation. Release internally as the first complete journey.

## Phase 3 — Commitment Lifecycle

Add cancellation, rescheduling, reminders, failure recovery, idempotency, and support visibility. Test duplicate webhooks, expired credentials, provider delay, and concurrent booking.

## Phase 4 — Product Readiness

Refine onboarding, accessibility, mobile behavior, performance, content, privacy controls, measurement, operational alerts, and support procedures. Begin invited use.

## Phase 5 — Launch

Resolve launch blockers, run security and recovery checks, publish essential help and policies, establish on-call ownership, and expand access gradually.

## Post-Launch

Prioritize reliability and observed core-loop friction. V2 selection begins only after activation, retention, booking success, and support evidence are available.
