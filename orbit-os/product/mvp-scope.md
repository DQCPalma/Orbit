# MVP Scope

**Version:** 1.0  
**Status:** Execution

## Objective

Launch a dependable scheduling product within approximately three to four months using a very small team.

The MVP proves one complete outcome: an individual professional can connect a calendar, publish trustworthy availability, receive an external booking, and manage the resulting commitment without manual scheduling.

## Primary User

An individual professional who frequently schedules meetings with people outside their organization and can adopt Orbit without organizational approval.

Guests participate without creating an Orbit account.

## In the MVP

### User Accounts

- Sign up, sign in, sign out, and recover access.
- Maintain a basic profile, locale, and default time zone.
- Disconnect integrations and delete the account through a defined process.

### Calendar Connection

- Connect one supported calendar provider at launch.
- Read busy time required to calculate availability.
- Create, update, and remove Orbit-managed calendar events.
- Refresh credentials, process provider changes, reconcile state, and expose connection health.

Google Calendar is the preferred launch integration. A second provider is included only if launch evidence and available capacity justify it.

### Availability Management

- Define recurring weekly availability.
- Set a scheduling time zone, meeting duration, minimum notice, and essential buffers.
- Combine availability rules with busy calendar time.
- Handle daylight-saving transitions and prevent known conflicts.

### Meeting Types and Booking Links

- Create, edit, enable, and disable a limited number of meeting types.
- Define title, purpose, duration, location or conferencing information, and required guest fields.
- Generate one stable public booking link per meeting type.
- Preview and copy the link.

### External Booking Page

- Explain the meeting purpose and host identity.
- Show valid dates and times in the guest's detected or selected time zone.
- Collect the minimum guest details required for the meeting.
- Revalidate the selected time before confirmation.
- Work completely on desktop and mobile without requiring a guest account.

### Booking Lifecycle

- Create a booking and associated provider event.
- Show and send confirmation to host and guest.
- Allow authorized cancellation and rescheduling.
- Keep Orbit, participant communication, and the connected calendar consistent.
- Prevent duplicate submissions and concurrent double booking.

### Email Notifications

- Send booking confirmation, reschedule, cancellation, and one essential reminder.
- Include accurate time-zone and management information.
- Deduplicate retries and monitor delivery outcomes.

### Basic Dashboard

- Show upcoming and recent bookings.
- Expose booking status and essential participant context.
- Provide direct paths to meeting types, availability, calendar health, and settings.
- Support cancellation and rescheduling management.

### Basic Settings

- Profile, locale, and default time zone.
- Calendar connection status and disconnect.
- Availability defaults.
- Essential notification preference.
- Account deletion.

### Experience and Operations

- A clean, premium, calm, responsive interface consistent with Orbit's design foundation.
- Keyboard and screen-reader completion of critical journeys.
- Clear loading, empty, stale, success, and error states.
- Core product measurement, structured diagnostics, alerts, migrations, backups, and release recovery.

## Out of the MVP

- Full AI assistants, agents, planning, memory, or autonomous action.
- Team workspaces, roles, routing, round-robin assignment, or collective scheduling.
- CRM records, sales pipelines, or customer management.
- Marketplace, plugins, public platform API, or third-party developer program.
- General workflow builders or advanced automation.
- Enterprise federation, lifecycle management, audit exports, policy, or compliance packages.
- Native mobile or desktop applications.
- Payments, paid bookings, invoicing, or marketplace transactions.
- Complex analytics, time optimization, or organization-level reporting.
- Broad integration catalogs.
- A full calendar client or task-management system.

## Conditional Scope

Video conferencing generated through the launch calendar provider may be included if it is reliable and low cost. Otherwise, meeting types use a host-provided location or link.

A second calendar provider is a cut candidate, never a prerequisite for proving the core loop.

## Launch Standard

The MVP is launchable when a new host can complete the core journey without assistance; guests can book on desktop and mobile; availability and time zones remain correct; cancellations and reschedules converge across systems; failures preserve context and offer recovery; and the team can measure activation, successful coordinated commitments, repeat use, and reliability.
