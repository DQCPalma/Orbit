# Launch Checklist

**Version:** 1.0  
**Status:** Architectural

For the current public release gates, ownership, and launch decision record, use [Public Launch Readiness](public-launch-readiness.md).

## Product

Core journey completes without assistance; public booking is clear on desktop and mobile; time zones are explicit; cancellation and rescheduling work; empty, loading, stale, and failure states have recovery.

## Correctness

Availability is accurate; final conflict checks are atomic; duplicate requests and webhooks are safe; provider reconciliation works; participant state remains consistent; daylight-saving cases are tested.

## Security and Privacy

Server authorization is verified; actor and workspace are distinct; OAuth scope is minimal; credentials and secrets are protected; public responses expose no private integration or team data; deletion and retention work.

## Accessibility

Keyboard journey is complete; focus is visible and managed; semantics and announcements work with screen readers; contrast and zoom are verified; reduced motion is respected; touch targets are reliable.

## Performance and Reliability

Budgets are met on representative mobile networks; queues, retries, timeouts, rate limits, and provider outages are tested; backups restore; capacity and quota assumptions are documented.

## Observability

Core funnel and weekly successful commitments are measurable; domain failures, provider health, latency, saturation, and notification outcomes have dashboards and actionable alerts.

## Operations

Production migrations are applied and verified; runbooks cover common failures; support can diagnose a booking safely; incident roles and communication paths exist; release and rollback are exercised.

## Business and Legal

Plans and limits are accurate; privacy terms and user-facing policies reflect actual behavior; support contact exists; provider branding and platform requirements are satisfied.

## Launch Decision

No unresolved critical security, privacy, data-integrity, authorization, or commitment-lifecycle defect. Remaining issues have severity, owner, workaround, and accepted risk.

## After Launch

Expand access gradually, review metrics and support daily at first, prioritize reliability over roadmap breadth, and stop rollout when guardrails degrade.
