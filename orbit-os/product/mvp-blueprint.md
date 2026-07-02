# MVP Blueprint

**Version:** 1.0  
**Status:** Architectural

## Objective

Launch within approximately three to four months with a very small team. Prove that an individual professional can publish trustworthy availability, receive external bookings, and manage changes with less coordination effort.

## Primary Journey

Create account → connect primary calendar → define one meeting type and availability → share link → invitee selects a valid time → Orbit confirms the commitment → either participant can reschedule or cancel consistently.

## In Scope

Secure authentication; one primary calendar provider; calendar synchronization; availability rules; limited meeting types; public mobile-ready booking; time zones; conflict prevention; calendar event creation; confirmations and essential reminders; cancellation and rescheduling; basic account controls; funnel and reliability measurement.

## Out of Scope

Teams, routing, multiple provider breadth, AI action, workflow builders, payments, enterprise controls, native apps, public API, marketplace, advanced analytics, and full calendar replacement.

## Architecture

Extend the existing Node application as a modular monolith. Use the relational production store, durable background work for provider and notification effects, server-enforced workspace permissions, and provider adapters with idempotency and reconciliation.

## Success

A new host completes setup without assistance; invitees book on desktop and mobile; commitments remain consistent through change; failures are recoverable; activated hosts return; and the team can measure successful coordinated commitments.

## Risks

Calendar correctness, OAuth review, time-zone edge cases, email delivery, mobile booking, permission mistakes, and scope expansion are primary risks. Address them early through thin end-to-end slices, provider reconciliation, focused testing, and explicit cuts.
