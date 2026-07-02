# Functional Architecture

**Version:** 1.0  
**Status:** Execution

## Architectural Shape

The MVP is a modular monolith with a browser client, server API, relational database, background workers, and provider adapters.

This shape gives a very small team one deployment and one transactional system while preserving clear functional boundaries. Modules communicate through application contracts and durable domain events. They do not become independently deployed services during the MVP.

## Functional Modules

### User Management

Owns user identity, account profile, protected sessions, recovery, and account lifecycle. Authentication establishes the actor; authorization evaluates what that actor may do.

### Calendar Integration

Owns provider authorization, protected credentials, synchronization, normalized busy time, Orbit-managed provider events, connection health, and reconciliation.

Provider-specific concepts stop at the adapter boundary.

### Availability Engine

Owns recurring availability rules and calculates host windows by combining rules, time zone, minimum notice, buffers, scheduling horizon, and normalized busy time.

It produces candidate availability, not bookings.

### Scheduling Engine

Owns slot construction and final validation. It converts available windows into selectable times for a meeting type and verifies that a requested time remains valid at commitment time.

### Booking Engine

Owns the authoritative booking lifecycle: pending, confirmed, cancelled, and rescheduled outcomes. It coordinates final validation, guest data, booking identity, and external effects without treating those effects as already complete.

### Notification Engine

Consumes booking lifecycle events, selects required messages and recipients, renders time-zone-safe content, and delivers through the email adapter with deduplication and bounded retry.

### Settings

Owns user-controlled profile, locale, default time zone, notification preference, integration management, and account-lifecycle commands. Domain modules remain authoritative for the effects of a setting.

### Public Booking Pages

Provides the unauthenticated read and command surface required for a guest to understand a meeting type, view safe availability, submit details, confirm a booking, and manage it through protected links.

Public responses never expose private events, host email unless intentionally provided, provider credentials, or workspace data.

## Shared Capabilities

- Server-enforced authentication and authorization.
- Validation and stable error categories.
- Idempotency and concurrency control.
- Transactional domain changes and durable event publication.
- Structured logging, tracing, metrics, and audit context.
- Time and time-zone utilities with one canonical policy.
- Provider credential encryption and secret management.
- Accessibility, responsive behavior, and consistent UI state.

## Request and Event Model

Direct user interactions use synchronous API requests for validation and authoritative domain state. Slow or failure-prone external work uses durable events and background processing.

A booking request may return confirmed only when the authoritative booking exists. Calendar-event and notification effects have explicit pending, successful, or failed states and are reconciled safely.

## Data Ownership

Each module owns writes to its entities:

- User Management: User and Account.
- Calendar Integration: CalendarConnection and normalized CalendarEvent records.
- Availability: AvailabilityRule.
- Scheduling: derived slots; no durable slot inventory.
- Booking: MeetingType, BookingLink, Booking, and Guest association.
- Notifications: Notification.
- Settings: commands routed to the owning module.

Read models may combine module data for dashboard and public booking needs without creating cross-module write ownership.

## MVP Deployment

The API and static application may deploy together. Background workers may run in the same codebase as a separately scaled process. The relational database is authoritative; a durable job or outbox mechanism handles external effects.

No message broker, search service, distributed cache, or microservice is required unless the existing production platform already provides one with negligible operational cost.

## Future Extension

Team workspaces, AI coordination, more providers, public APIs, and enterprise policy attach through existing identity, permission, event, and adapter boundaries. They must not add unused MVP abstractions before demonstrated need.
