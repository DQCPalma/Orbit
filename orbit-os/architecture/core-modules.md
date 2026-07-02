# Core Modules

**Version:** 1.0  
**Status:** Execution

## User Management

**Responsibility:** Establish user identity, personal account, sessions, recovery, and account lifecycle.

**Inputs:** Sign-up and sign-in credentials, verification results, recovery requests, profile commands, session context.

**Outputs:** Authenticated actor, protected session, Account identity, profile state, lifecycle events.

**Dependencies:** Authentication provider or service, database, email for verification or recovery, audit logging.

**MVP behavior:** One User owns one personal Account. Support secure sign-up, sign-in, recovery, profile setup, session revocation, and deletion initiation.

**Future extensions:** Multiple identity providers, passkeys, machine principals, workspace membership, enterprise federation, and delegated identity administration.

## Calendar Integration

**Responsibility:** Maintain a safe, normalized relationship with calendar providers.

**Inputs:** OAuth grants, provider webhooks, reconciliation schedules, event commands from Booking, disconnect commands.

**Outputs:** Connection health, normalized busy events, synchronization events, provider-event outcomes.

**Dependencies:** Provider adapter, credential protection, database, background work, observability.

**MVP behavior:** One production-ready provider, minimal scopes, initial and incremental sync, periodic reconciliation, credential refresh, and Orbit-managed event creation/update/removal.

**Future extensions:** Microsoft Outlook, Apple-compatible paths, multiple calendars, richer event semantics, and administrator-managed connections.

## Availability Engine

**Responsibility:** Determine intervals during which a host may accept a meeting.

**Inputs:** AvailabilityRules, host time zone, scheduling horizon, current time, normalized busy events, MeetingType duration and constraints.

**Outputs:** Available intervals and reasons for unavailability suitable for internal validation.

**Dependencies:** Calendar Integration read model, canonical time library and policy, Account and MeetingType configuration.

**MVP behavior:** Recurring weekly windows, minimum notice, essential buffers, daylight-saving correctness, busy-time subtraction, and deterministic results.

**Future extensions:** Date overrides, travel time, working-location context, capacity rules, team availability, preferences, and intelligent prioritization.

## Scheduling Engine

**Responsibility:** Convert availability into selectable slots and validate a requested slot at decision time.

**Inputs:** Available intervals, MeetingType duration, slot interval policy, requested time, host context, current booking state.

**Outputs:** Candidate slots, validation result, conflict reason, next alternatives.

**Dependencies:** Availability Engine, Booking read state, canonical time policy.

**MVP behavior:** Generate a bounded set of valid slots and perform final conflict validation inside the booking transaction boundary.

**Future extensions:** Group matching, multiple-host selection, ranking, negotiation, AI-suggested options, and policy-driven scheduling.

## Booking Engine

**Responsibility:** Own the authoritative lifecycle of a host–guest commitment.

**Inputs:** MeetingType and BookingLink identity, selected slot, guest details, idempotency key, host or guest management command.

**Outputs:** Booking state, lifecycle events, public confirmation data, cancellation or reschedule outcome.

**Dependencies:** Scheduling Engine, User Management, database transaction, Calendar Integration command interface, Notification events.

**MVP behavior:** Create exactly one booking per idempotent request, preserve a MeetingType snapshot, authorize management, and coordinate confirmed, cancelled, and rescheduled state.

**Future extensions:** Multiple participants, approvals, waitlists, paid commitments, team routing, recurring bookings, and agent-created commitments.

## Notification Engine

**Responsibility:** Turn booking lifecycle events into required participant communication.

**Inputs:** Confirmed, cancelled, rescheduled, and reminder-due events; recipient locale and time-zone context.

**Outputs:** Notification records, email-provider requests, delivery and failure outcomes.

**Dependencies:** Email adapter, template system, background work, Booking read model, observability.

**MVP behavior:** Host and guest confirmation, change, cancellation, and one reminder with deduplication and bounded retry.

**Future extensions:** Additional channels, richer preferences, workspace policy, localized template sets, and coordinated follow-up.

## Settings

**Responsibility:** Present and validate user-controlled configuration while routing changes to authoritative modules.

**Inputs:** Profile, locale, time zone, availability defaults, notification preference, connection, and account-lifecycle commands.

**Outputs:** Updated configuration, validation errors, consequential change events.

**Dependencies:** User Management, Calendar Integration, Availability Engine configuration, Notification Engine.

**MVP behavior:** Basic account, calendar, availability-default, and notification settings with explicit save state and safe disconnect or deletion confirmation.

**Future extensions:** Workspace administration, policies, delegated control, integration catalog, AI memory and authority controls.

## Public Booking Pages

**Responsibility:** Provide a safe guest-facing path from booking link to confirmed commitment.

**Inputs:** Public link identifier, guest time zone, date range, selected slot, guest details, management token.

**Outputs:** Safe MeetingType view, available slots, validation errors, confirmation, cancellation, or reschedule result.

**Dependencies:** Booking Engine, Scheduling Engine, Availability Engine, rate limiting, abuse protection, accessible web delivery.

**MVP behavior:** No guest account, no private calendar disclosure, responsive completion, protected management links, and honest unavailable or conflict recovery.

**Future extensions:** Group coordination, branded workspace pages, localization breadth, qualification rules, and agent or API clients.
