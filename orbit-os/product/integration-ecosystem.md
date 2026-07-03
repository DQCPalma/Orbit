# Coordination Integration Ecosystem

**Status:** Directional  
**Version:** 1.0  
**Owner:** Product  
**Last Updated:** 2026-07-03

Orbit should integrate with systems that hold authoritative context or can carry out an approved coordination action. It should not reproduce specialist products or add integrations merely to enlarge a catalog.

## Integration Standard

An integration belongs when it does at least one of the following:

- provides current context that materially changes a plan;
- represents a person, commitment, resource, constraint, or decision;
- executes an approved action safely;
- observes whether the intended outcome happened;
- reduces repeated explanation or manual reconciliation.

Every integration must declare its source authority, freshness, permissions, write boundaries, failure behavior, and revocation path. Read access should precede write access. Consequential writes require confirmation until Orbit has earned a narrower, explicit standing authority.

## Priority 1 — Time, People, and Communication

- Google Calendar and Microsoft Outlook Calendar as primary calendar sources and execution targets.
- Apple Calendar and standards-based CalDAV for personal and family coverage.
- Google Contacts, Microsoft People, and device contacts for participant identity and relationship context.
- Gmail and Outlook for confirmations, changes, travel receipts, and coordination threads.
- Slack and Microsoft Teams for work coordination and bounded notifications.
- WhatsApp and SMS through approved business messaging channels for participant confirmation where consent and regional rules permit it.

These integrations form the minimum useful coordination graph: who is involved, when they are available, what has already been agreed, and how an approved plan reaches them.

## Priority 2 — Work and Personal Commitments

- Linear, Jira, Asana, Monday.com, ClickUp, and Trello for deadlines, dependencies, and project state.
- Todoist, Things, Apple Reminders, Microsoft To Do, and Google Tasks for personal commitments.
- Notion, Confluence, Google Drive, and Microsoft 365 for decision context and preparation material.
- Zoom, Google Meet, Microsoft Teams, and Webex for meeting execution.

Orbit should read only the smallest amount of project context needed to protect time and coordinate dependencies. It should not become a task-management replica.

## Priority 3 — Travel and Place

- Airline and itinerary sources through providers such as Amadeus, Sabre, Travelport, and supported airline APIs.
- Flight-status intelligence from authoritative airline or airport feeds, supplemented by services such as FlightAware where appropriate.
- TripIt-style itinerary ingestion and structured parsing of booking emails.
- Google Maps, Apple Maps, public-transport feeds, and traffic services for door-to-door timing.
- Hotel, rail, car-rental, taxi, and rideshare providers for approved reservations and disruption recovery.
- Authoritative weather services for conditions that affect transport, activities, packing, and buffers.
- Time-zone and public-holiday data as core context, not optional decoration.

Travel coordination must connect the entire journey. A flight booking without transfers, local time, arrival recovery, and downstream commitments is incomplete.

## Priority 4 — Family, Education, and Care

- Shared family calendars and household contacts.
- School systems such as Google Classroom, Canvas, PowerSchool, and standards-based calendar or notification feeds.
- Childcare, babysitter, activity, and sports-club calendars where supported.
- Healthcare connectivity through patient-authorized FHIR interfaces, appointment feeds, and provider booking systems.
- Pharmacy, reminder, and transport services where the user explicitly authorizes them.

Orbit should coordinate logistics and preparation, not make clinical decisions. Information about children, health, and care relationships requires stricter minimization, retention, and authority rules.

## Priority 5 — Airline Operations

- Airline roster systems and crew-management platforms, including operator-specific systems and products in the Jeppesen, NetLine/Crew, and AIMS ecosystem where contractual access exists.
- Training, simulator, qualification, medical-expiry, and recurrent-check systems.
- Crew hotel, positioning, staff-travel, ground-transport, and commute context.
- Authoritative operational weather, airport, and disruption feeds.
- Operator fatigue-risk and safety-reporting systems through controlled, auditable interfaces.

Published operator systems remain authoritative for roster legality, qualifications, duty, rest, and fitness. Orbit may reconcile context, detect risk, prepare options, and reduce administrative work; it must never declare a pilot legally fit or operationally cleared.

## Priority 6 — Ambient Context

- Weather, traffic, public transport, location with explicit permission, and local disruption feeds.
- Public holidays, school terms, daylight changes, and time-zone transitions.
- User-controlled health and recovery signals from Apple Health and Android Health Connect when directly relevant and explicitly authorized.
- Home and vehicle systems only when they can remove a real coordination step.

Ambient context should remain quiet. Orbit should retrieve it for a specific coordination need, not accumulate it speculatively.

## Platform Approach

Orbit should expose a provider-adapter contract with five operations: capabilities, read context, validate action, execute approved action, and reconcile outcome. Adapters should project provider data into Orbit Core without leaking provider-specific concepts into the universal coordination model.

The integration roadmap should follow coordination value, not logo recognition:

1. calendars, contacts, email, and messaging;
2. work commitments and meeting execution;
3. travel, place, and disruption intelligence;
4. family, education, and care;
5. airline operational systems;
6. ambient context and a controlled third-party platform.

The long-term advantage is not the number of connections. It is Orbit's ability to turn authorized context from many systems into one coherent, safe outcome.
