# Coordination Examples

**Version:** 0.1  
**Status:** Model validation

These examples demonstrate a shared coordination shape. Domain rules remain outside Core and are supplied as constraints, policies, resources, and adapter capabilities.

## 1. Schedule a meeting

**User intent:** “Find 30 minutes with Ana next week to review the proposal.”

**Extracted structure:** Actor: proposal owner; participant: Ana; purpose: proposal review; time window: next working week; duration: 30 minutes.

**Constraints:** Both calendars free; working hours; minimum notice; Ana must consent; one video provider available.

**Proposed plan:** Retrieve authorized availability, generate three mutually feasible options, ask Ana or apply an approved booking policy, then confirm the selected slot.

**Execution actions:** Hold slot; create booking; create calendar events; provision meeting link; send confirmations; reconcile provider results.

## 2. Organise dinner with friends

**User intent:** “Arrange dinner for six friends in Lisbon this month.”

**Extracted structure:** Actor: organizer; participants: six friends; resources: restaurant table and shared time; location: Lisbon; window: current month.

**Constraints:** Everyone’s declared unavailable dates; party size; dietary requirements; spending ceiling; venue opening hours.

**Proposed plan:** Collect missing constraints, identify viable evenings, rank venues by fit and travel burden, present two complete options, obtain group confirmation.

**Execution actions:** Poll participants; reserve selected venue with explicit approval; add shared event; distribute address and cancellation policy.

## 3. Plan a family holiday

**User intent:** “Plan a one-week family beach holiday during the school break.”

**Extracted structure:** Two adult decision-makers; two children; time window: school break; resources: transport, accommodation, budget, leave days.

**Constraints:** School dates; passports; maximum budget; room capacity; departure airport; no overnight connections.

**Proposed plan:** Resolve destination preferences, assemble feasible flight-and-stay bundles, compare total cost and travel time, request joint approval.

**Execution actions:** Revalidate prices; obtain payment approval; book transport and lodging through adapters; record references; create itinerary; monitor material changes.

## 4. Book a pediatric appointment

**User intent:** “Book a pediatric appointment for my child this week.”

**Extracted structure:** Parent actor; child participant; clinician resource; urgency and reason require clarification; time window: this week.

**Constraints:** Guardian authority; appropriate specialty; provider eligibility; clinic availability; privacy boundary; urgent symptoms must follow clinical escalation policy.

**Proposed plan:** Ask only required triage and administrative questions, identify eligible appointment options, require guardian selection, avoid diagnosis.

**Execution actions:** Submit minimum necessary patient data with consent; book appointment; store safe reference; send preparation instructions from the clinic.

## 5. Find focus time

**User intent:** “Protect two uninterrupted hours for the quarterly plan before Friday.”

**Extracted structure:** Single actor; resource: personal calendar and attention; duration: two hours; deadline: Friday.

**Constraints:** Existing hard commitments; working hours; minimum uninterrupted duration; events Orbit may not move.

**Proposed plan:** Identify feasible blocks, rank by energy preference and disruption, select automatically only if the actor has granted that authority.

**Execution actions:** Create focus block; decline or move only explicitly eligible holds; adjust notifications; reconcile calendar write.

## 6. Coordinate a pilot roster week

**User intent:** “Build next week’s roster for qualified pilots while keeping every flight covered.”

**Extracted structure:** Operations actor; pilots as participants; flights and aircraft as resources; roster period: next week.

**Constraints:** Certification, currency, legal duty and rest limits, leave, route qualification, coverage, and organizational approval policy.

**Proposed plan:** Load authoritative qualifications and duty state, generate only compliant roster options, compare fairness and resilience, route for dispatcher approval.

**Execution actions:** Publish approved assignments; notify pilots; update roster system; capture acknowledgements; detect conflicts or absences and reopen the affected decision.

## What the examples establish

Every case contains intent, actors, participants, context, hard constraints, preferences, scarce resources, options, an accountable decision, a plan, external actions, and observable results. Core unifies that lifecycle without pretending that restaurant booking, healthcare privacy, and aviation compliance are interchangeable domain logic.
