# MVP Domain Model

**Version:** 1.0  
**Status:** Execution

The model describes business identity, ownership, lifecycle, and relationships. It does not prescribe tables or framework classes.

## User

Represents the authenticated person.

**Key responsibilities:**

- Stable identity independent of authentication provider.
- Verified contact and account lifecycle state.
- Actor for protected actions and audit context.

**Relationships:** Has one MVP Account and may own CalendarConnections, AvailabilityRules, MeetingTypes, and Bookings as host.

## Account

Represents personal product configuration and billing-independent account state.

**Key responsibilities:**

- Profile name, locale, default time zone, and lifecycle.
- Personal scope for MVP data.
- Future bridge to multiple workspace memberships without changing User identity.

**Relationships:** Belongs to one User in the MVP.

## CalendarConnection

Represents an authorized connection to an external calendar provider.

**Key responsibilities:**

- Provider identity, granted scope, credential reference, status, and synchronization state.
- Selected source calendars and target calendar.
- Health, last successful sync, and revocation lifecycle.

**Relationships:** Belongs to an Account and owns normalized CalendarEvent projections.

## CalendarEvent

Represents the minimum normalized provider-event information needed for coordination.

**Key responsibilities:**

- Provider and calendar identifiers.
- Start, end, all-day, busy status, revision, and deletion state.
- Reference to an Orbit-managed Booking when applicable.

Private title, attendees, description, and provider metadata are excluded unless essential.

**Relationships:** Belongs to a CalendarConnection; may correspond to one Booking.

## AvailabilityRule

Represents when and under what basic conditions the host is willing to meet.

**Key responsibilities:**

- Recurring day and local-time windows.
- Scheduling time zone.
- Effective and enabled state.
- Minimum notice and essential buffers where modeled at rule level.

**Relationships:** Belongs to an Account; is referenced by one or more MeetingTypes.

## MeetingType

Represents a repeatable meeting purpose offered by the host.

**Key responsibilities:**

- Title, purpose, duration, location or conferencing data.
- Required guest fields.
- Enabled state and scheduling constraints.
- Availability-rule selection.

**Relationships:** Belongs to an Account, references AvailabilityRules, has one MVP BookingLink, and produces Bookings.

## BookingLink

Represents the stable public address and exposure policy for a MeetingType.

**Key responsibilities:**

- Non-guessable public identifier or slug.
- Enabled, disabled, and retired state.
- Safe routing to the current meeting-type definition.

**Relationships:** Belongs to one MeetingType.

## Booking

Represents the authoritative commitment between host and guest.

**Key responsibilities:**

- Stable identifier and lifecycle status.
- Start and end instant, display time-zone context, meeting purpose, and location.
- Host, guest, MeetingType snapshot, and management authority.
- Idempotency, creation source, cancellation, and reschedule history.
- External calendar and notification effect state.

A reschedule preserves continuity through history or explicit predecessor/successor reference.

**Relationships:** Belongs to host Account and MeetingType; has one Guest; may map to CalendarEvents and many Notifications.

## Guest

Represents the minimum external participant identity required for a Booking.

**Key responsibilities:**

- Name, normalized email, locale or time-zone context where necessary.
- Consent and communication context required for the booking.
- No Orbit authentication or durable customer profile in the MVP.

**Relationships:** Associated with one or more Bookings only when retention and purpose permit. Deduplication must not silently create a CRM profile.

## Notification

Represents an intended operational communication and its delivery lifecycle.

**Key responsibilities:**

- Booking event, recipient, channel, template version, locale, scheduled time, status, attempts, and provider reference.
- Deduplication key and safe failure details.
- No unnecessary copy of private message content.

**Relationships:** Belongs to one Booking and one recipient context.

## Workspace — Future Only

Represents shared organizational context, membership, roles, ownership, and policy.

Workspace is not an MVP entity in product behavior. The MVP personal Account should not be mislabeled as a team workspace. Future migration must preserve the distinction between authenticated User and active Workspace.

## Core Invariants

- Every protected entity has one unambiguous MVP owner.
- Public identifiers do not reveal private sequential identity.
- A Booking is confirmed only once for an idempotent request.
- A confirmed slot cannot be allocated twice for the same host.
- MeetingType changes do not rewrite historical booking meaning.
- Provider and notification failure do not erase authoritative booking state.
- Times use unambiguous instants plus named time zones where future interpretation requires them.
- Guest data is collected and retained only for coordination.
