# MVP Feature Map

**Version:** 1.0  
**Status:** Execution

The map groups launch capabilities by functional ownership. Shared behavior should be implemented once behind explicit module contracts.

## Auth

**Purpose:** Establish and protect the host's identity.

**MVP capabilities:**

- Sign up, verification, sign in, sign out, and recovery.
- Protected session creation, rotation, revocation, and expiry.
- Basic profile bootstrap.
- Server-side identity enforcement.

## Calendar

**Purpose:** Maintain trustworthy busy-time and Orbit-managed event state.

**MVP capabilities:**

- One launch provider connection.
- Scoped OAuth authorization and secure credential lifecycle.
- Initial sync, incremental update, and periodic reconciliation.
- Busy-event normalization.
- Create, update, and remove Orbit-managed events.
- Connection health and recovery.

## Scheduling

**Purpose:** Convert meeting intent and constraints into valid candidate times.

**MVP capabilities:**

- Time-zone-safe scheduling horizon.
- Minimum notice, duration, and buffer application.
- Candidate-slot generation.
- Final conflict validation.
- Concurrency protection and idempotency.

## Availability

**Purpose:** Express when a host is willing to receive meetings.

**MVP capabilities:**

- Recurring weekly rules.
- Scheduling time zone.
- Essential buffers and minimum notice.
- Rule validation and representative preview.
- Combination with calendar busy time.

## Booking Pages

**Purpose:** Let an external guest create a commitment without an account.

**MVP capabilities:**

- Stable public link per meeting type.
- Host and meeting context.
- Date, time, and time-zone selection.
- Minimal guest form.
- Confirmation and expired, disabled, unavailable, or conflict states.
- Responsive and accessible completion.

## Notifications

**Purpose:** Keep participants informed of meaningful booking changes.

**MVP capabilities:**

- Confirmation, reschedule, cancellation, and one reminder.
- Host and guest delivery.
- Time-zone-safe content and management links.
- Deduplication, bounded retries, and delivery status.

## Dashboard

**Purpose:** Give the host operational control of current commitments.

**MVP capabilities:**

- Upcoming and recent booking lists.
- Booking detail and status.
- Cancel and reschedule entry points.
- Meeting-type, availability, calendar-health, and settings shortcuts.
- Useful loading, empty, stale, and failure states.

## Settings

**Purpose:** Let users understand and control account behavior.

**MVP capabilities:**

- Profile, locale, and default time zone.
- Calendar connection status and disconnect.
- Availability defaults.
- Essential notification preference.
- Account deletion and sign-out controls.

## Integrations

**Purpose:** Isolate external provider behavior from Orbit's domain.

**MVP capabilities:**

- One calendar adapter.
- One transactional email adapter.
- Webhook verification and processing.
- Provider-specific error translation, rate-limit handling, and health.
- Optional launch-provider conferencing if scope permits.

## Shared Platform Responsibilities

Authorization, audit context, validation, error handling, observability, idempotency, privacy, accessibility, and performance apply across every module and are not separate optional features.
