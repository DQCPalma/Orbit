# MVP Risks

**Version:** 1.0  
**Status:** Execution

Risks are ordered by their ability to prevent a trustworthy launch. Owners and current status should be assigned when implementation begins.

## 1. Calendar State Is Incorrect

**Risk:** Stale synchronization, provider delay, duplicate webhooks, or partial updates produce invalid availability or inconsistent events.

**Mitigation:** Use idempotent processing, durable cursors, webhook verification, periodic reconciliation, explicit stale state, and provider integration tests.

**Launch signal:** Availability accuracy and reconciliation pass representative production scenarios.

## 2. Concurrent Double Booking

**Risk:** Two guests select the same final slot before either booking is visible.

**Mitigation:** Revalidate within the authoritative booking operation, apply concurrency control, use idempotency keys, and test races.

**Launch signal:** Concurrent attempts produce at most one confirmed commitment.

## 3. Time-Zone and Daylight-Saving Errors

**Risk:** Hosts and guests see different or invalid times.

**Mitigation:** Store instants and named time zones appropriately, centralize conversion rules, test DST boundaries, and show time zones at decisions and confirmation.

**Launch signal:** A cross-zone test matrix produces consistent participant and provider state.

## 4. OAuth Approval or Credential Failure

**Risk:** Provider review, scope, refresh, revocation, or token storage blocks launch or silently degrades service.

**Mitigation:** Begin provider review early, request minimum scopes, encrypt tokens, monitor refresh, provide reconnect and disconnect, and maintain a manual test account matrix.

**Launch signal:** Authorization, refresh, expiry, revocation, and reconnect work in production configuration.

## 5. Booking Lifecycle Diverges

**Risk:** Orbit, calendar provider, host, guest, and email communicate different booking states after creation or change.

**Mitigation:** Keep Orbit booking state authoritative, use durable events and idempotent effects, record pending external state, reconcile, and expose operational recovery.

**Launch signal:** Create, cancel, reschedule, retry, and partial-failure tests converge.

## 6. Email Is Delayed or Undelivered

**Risk:** Participants do not understand whether a commitment exists.

**Mitigation:** Separate booking truth from delivery, authenticate the sending domain, monitor outcomes, retry safely, and show confirmation in the booking flow.

**Launch signal:** Delivery health is visible and communication retries never duplicate bookings.

## 7. Scope Expansion Prevents Launch

**Risk:** Team, AI, integration, analytics, or customization requests displace core reliability.

**Mitigation:** Treat the cutline as binding, require displacement for additions, review scope weekly, and narrow launch access before adding features.

**Launch signal:** Every active item maps to a launch criterion.

## 8. Small-Team Operational Load

**Risk:** Provider incidents, support, and manual data repair consume development capacity.

**Mitigation:** Prefer managed services, build safe diagnostics and reconciliation, create runbooks, limit providers, and automate only frequent recovery.

**Launch signal:** Common failures can be diagnosed without direct database editing.

## 9. Security or Privacy Failure

**Risk:** Credentials, private calendar information, guest data, or workspace authority are exposed incorrectly.

**Mitigation:** Threat-model critical flows, enforce server authorization, minimize public responses and scopes, redact logs, scan dependencies, and test deletion.

**Launch signal:** Security checklist and focused review have no unresolved critical finding.

## 10. Core Journey Is Not Accessible or Mobile-Ready

**Risk:** Guests cannot complete booking with common devices or assistive technology.

**Mitigation:** Build semantic and responsive behavior from the first slice, test keyboard and screen readers, verify zoom, contrast, focus, and touch targets.

**Launch signal:** Critical journeys pass manual desktop, mobile, keyboard, and assistive-technology review.

## 11. Insufficient Product Learning

**Risk:** Orbit launches but cannot determine activation, value, failure, or retention.

**Mitigation:** Define events with the domain, measure successful coordinated commitments, and pair quantitative funnels with direct user observation.

**Launch signal:** The team can explain where users fail and whether activated hosts return.

## 12. Existing Production and Test Providers Diverge

**Risk:** Local JSON tests pass while production database schema, migration, or policy is missing.

**Mitigation:** Treat production migrations as deliverables, test the production provider path, and verify schema and authorization before release.

**Launch signal:** Production-like deployment and migration checks pass independently of local E2E tests.
