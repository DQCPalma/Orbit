# MVP Data Flows

**Version:** 1.0  
**Status:** Execution

## Calendar Sync Flow

1. The authenticated user starts a connection with the launch provider.
2. Orbit creates and verifies OAuth state tied to the actor and intended Account.
3. The provider returns a scoped grant to the server.
4. Orbit stores protected credential material and creates CalendarConnection in synchronizing state.
5. A background job retrieves selected calendar metadata and required busy events.
6. The adapter normalizes provider data into minimal CalendarEvent projections.
7. Orbit commits events and a synchronization cursor idempotently.
8. CalendarConnection becomes healthy with last-success time.
9. Verified webhooks request incremental synchronization.
10. Scheduled reconciliation repairs missed or reordered changes.
11. Expiry, revocation, quota, or provider failure changes health without deleting known state silently.

## Availability Calculation Flow

1. A request identifies Account, MeetingType, date range, and viewer time-zone context.
2. Orbit loads enabled AvailabilityRules and meeting constraints.
3. The engine expands recurring local windows across the requested range using the named scheduling time zone.
4. It applies minimum notice, scheduling horizon, duration, and buffers.
5. It subtracts normalized busy CalendarEvents and existing confirmed Booking intervals.
6. The Scheduling Engine divides remaining intervals into candidate start times.
7. Results are converted for display in the viewer's selected time zone.
8. No private event details leave the server.
9. Candidate slots are advisory until final booking validation.

## Booking Creation Flow

1. A guest submits BookingLink, selected slot, required details, and idempotency key.
2. Orbit rate-limits and validates the public request.
3. The Booking Engine loads the enabled MeetingType and current ownership context.
4. The Scheduling Engine recalculates and validates the requested slot against current rules, events, and bookings.
5. Within the authoritative transaction, Orbit reserves the commitment and creates one Booking.
6. Orbit records durable calendar-event and notification work before completing the transaction.
7. A worker creates the provider CalendarEvent idempotently and records its reference.
8. Notification work sends confirmation to host and guest.
9. Public confirmation represents the authoritative Booking and distinguishes pending external effects when necessary.
10. Failed external effects retry and reconcile without creating another Booking.

## Notification Flow

1. A committed booking lifecycle event enters the durable event stream.
2. Notification policy selects event type, recipients, locale, time zone, and template.
3. Orbit creates Notification records using deterministic deduplication keys.
4. A worker renders content from a safe Booking view.
5. The email adapter submits the message to the provider.
6. Orbit records accepted, delivered when available, deferred, bounced, or failed state.
7. Transient failure retries with limits and jitter; permanent failure becomes operationally visible.
8. Notification failure never changes Booking truth.

## Cancellation Flow

1. Host or guest follows an authorized management path.
2. Orbit validates actor or protected token, Booking state, and cancellation rules.
3. The Booking Engine transitions the Booking to cancelled exactly once and records reason and initiator.
4. Durable events request provider-event cancellation and participant notification.
5. External effects retry and reconcile until complete or escalated.
6. The released time becomes available according to current rules and synchronized state.

## Reschedule Flow

1. An authorized participant requests alternatives for an existing Booking.
2. Orbit calculates current slots while excluding or accounting for the existing commitment.
3. The participant chooses a new slot.
4. Orbit validates the new slot atomically.
5. The Booking Engine records continuity and transitions to the new confirmed time without losing history.
6. Durable work updates the provider event and sends participant communication.
7. Failure retains an explicit recoverable state; Orbit never communicates a new confirmed time that has not become authoritative.

## Consistency Rules

- Domain state commits before external effects are claimed complete.
- External work is idempotent and correlated to one domain event.
- Retries do not duplicate bookings, events, or notifications.
- Provider webhooks are signals to reconcile, not unquestioned truth.
- Public and dashboard reads expose stale or pending state honestly.
