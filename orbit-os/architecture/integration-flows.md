# Integration Flows

**Version:** 1.0  
**Status:** Execution

Integrations are adapters around Orbit's stable domain contracts. Provider credentials and semantics remain inside the integration boundary.

## Google Calendar — MVP Preferred

### Connection

1. Orbit creates signed OAuth state tied to the authenticated User and Account.
2. The user grants the minimum calendar scopes required for busy-time access and Orbit-managed events.
3. The server exchanges the authorization response and stores protected credential material.
4. Orbit verifies provider identity and selected calendars.
5. Initial synchronization starts asynchronously.

### Synchronization

1. Orbit obtains provider cursors or boundaries for incremental changes.
2. Events are normalized to the minimum busy-time projection.
3. Webhooks trigger incremental work after signature and connection validation.
4. Scheduled reconciliation handles missed delivery, expiry, and drift.
5. Rate limits and transient errors use bounded retry and backoff.

### Booking Effects

1. A confirmed Orbit Booking emits a calendar-event command.
2. The adapter creates an event with a stable Orbit idempotency reference.
3. Provider identity and revision are stored against the Booking.
4. Cancellation or reschedule updates the same managed event.
5. External edits trigger reconciliation and a defined conflict policy rather than silent overwrite.

### Failure and Disconnect

Connection health distinguishes synchronizing, healthy, stale, action required, and disconnected. Disconnect revokes credentials when possible, stops new synchronization, and follows defined handling for existing Orbit-managed events and bookings.

## Microsoft Outlook — Post-MVP or Conditional

Outlook uses the same Calendar Integration contract: authorization, normalized busy time, event effects, webhook signals, reconciliation, health, and disconnect.

It enters the MVP only if customer evidence, provider readiness, and remaining schedule support production quality. Otherwise it is the first likely post-MVP calendar provider.

Provider-specific recurrence, calendar selection, throttling, subscription renewal, and event semantics remain in the adapter.

## Apple Calendar — Future

Apple Calendar support is future work because access paths, account configuration, event behavior, and support cost differ from web-first OAuth providers.

Possible approaches must be evaluated for security, reliability, revocation, user setup burden, and ability to reconcile. Calendar-feed export alone is not equivalent to a two-way production integration.

The core domain must not assume Google or Microsoft semantics, but the MVP does not build an unused Apple adapter.

## Email Provider — MVP

### Send Flow

1. The Notification Engine creates one Notification from a booking lifecycle event.
2. A worker renders the approved template with host, guest, booking, local-time, and management context.
3. The adapter sends through a transactional email provider using a deterministic message reference.
4. Orbit records provider acceptance and later delivery events when available.
5. Transient failure retries safely; bounce or permanent failure becomes visible.

### Inbound Events

Provider callbacks are authenticated, deduplicated, and mapped to Notification state. Callback content cannot modify Booking truth or grant user authority.

### Operational Requirements

The sending domain is authenticated. Templates support accessible structure, plain text, localization path, and accurate time zones. Secrets remain server-side; logs exclude private message bodies and credentials.

## Future API Integrations

Future integrations may include communication, conferencing, CRM, knowledge, workflow, and agent platforms.

They must use stable Orbit API and event contracts with:

- Explicit actor, workspace, and delegated authority.
- Minimal scopes and protected credentials.
- Idempotency, rate limits, quotas, and revocation.
- Schema versioning and migration policy.
- Webhook authentication and replay protection.
- Observable health and support ownership.
- Data minimization, retention, deletion, and regional controls.

No future integration is implemented speculatively during the MVP. The launch architecture preserves adapter boundaries and durable events; it does not build a marketplace or public platform prematurely.
