# MVP User Flows

**Version:** 1.0  
**Status:** Execution

These flows describe user intent, system decisions, and outcomes. They do not prescribe interface layout.

## Sign Up

1. A user chooses to create an Orbit account.
2. They provide and verify an approved identity.
3. Orbit creates the user and personal account context.
4. Orbit establishes a protected session.
5. The user provides essential profile, locale, and time-zone information.
6. Orbit directs them to calendar connection.
7. The flow succeeds when identity is verified and the next setup step is clear.

## Connect Calendar

1. The user selects the supported calendar provider.
2. Orbit explains the minimum access required and what it will do.
3. The provider authenticates the user and returns scoped authorization to Orbit.
4. Orbit stores protected credentials server-side and verifies the connection.
5. Orbit begins initial synchronization and reports progress honestly.
6. Busy-time context becomes available to the availability engine.
7. The flow succeeds when Orbit can calculate availability or clearly explains required recovery.

## Define Availability

1. The user selects their scheduling time zone.
2. They define recurring weekly windows.
3. They set essential constraints such as minimum notice and buffers.
4. Orbit combines the rules with synchronized busy time.
5. Orbit presents representative available periods for verification.
6. The user saves the rules.
7. The flow succeeds when future bookable times can be calculated consistently.

## Create a Meeting Type

1. The user states the meeting purpose.
2. They define title, duration, location or conferencing information, and required guest details.
3. They choose which availability rules apply.
4. Orbit validates that the meeting type can produce bookable times.
5. Orbit creates a stable booking link.
6. The user can preview, copy, enable, disable, or edit it.
7. The flow succeeds when the public link represents the intended meeting accurately.

## Share a Booking Link

1. The user chooses an enabled meeting type.
2. They copy its stable public link.
3. They share the link through an existing communication channel.
4. The recipient can open it without authentication.
5. The host does not need to mediate unless an exception occurs.

## Guest Books a Meeting

1. A guest opens a valid booking link.
2. Orbit loads host, meeting, and available-slot context without exposing private calendar data.
3. Orbit detects a likely time zone and lets the guest confirm or change it.
4. The guest chooses a date and valid time.
5. They provide the minimum required identity and meeting context.
6. Orbit revalidates the slot atomically against current rules and busy state.
7. If valid, Orbit creates the booking and connected calendar event.
8. If no longer valid, Orbit preserves entered details and offers current alternatives.
9. The flow succeeds when every authoritative system records a consistent confirmed commitment.

## User Receives Confirmation

1. A booking reaches confirmed state.
2. Orbit shows the guest a clear confirmation with local date, time, host, purpose, and management path.
3. Orbit sends host and guest confirmation email.
4. The connected calendar contains the Orbit-managed event.
5. Delivery and provider outcomes are recorded separately from booking truth.
6. A communication failure is retried without creating another booking.

## User Manages Bookings

1. The user opens the dashboard and sees upcoming and recent bookings.
2. They choose a booking and review status, guest, time, purpose, and location.
3. They may cancel or start rescheduling if authorized.
4. Orbit explains the consequence before applying the change.
5. Orbit updates booking state, calendar event, and participant communication.
6. Partial external failure enters a recoverable state and is visible operationally.
7. The flow succeeds when every participant and connected system converges on the same state.

## User Edits Settings

1. The user opens the relevant settings area.
2. They review or change profile, locale, time zone, notification preference, availability defaults, or calendar connection.
3. Orbit validates changes and explains effects on future availability or bookings.
4. Safe changes apply immediately; consequential disconnect or deletion requires explicit confirmation.
5. Orbit shows verified saved or failed state.
6. Existing bookings retain a defined lifecycle even when configuration changes.
