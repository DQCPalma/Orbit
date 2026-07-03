# Public Launch Readiness

**Status:** Pre-launch  
**Version:** 1.0  
**Owner:** Product, Engineering, and Operations  
**Last Updated:** 2026-07-03

This document defines the release gates for public access. It records readiness; it does not declare launch approval.

## Pricing Readiness

- Publish a small, understandable plan structure consistent with the pricing philosophy.
- State limits, renewal terms, taxes, refund handling, and any usage allowances plainly.
- Keep the guest booking journey free of paywalls.
- Verify that every claim on the pricing page matches behavior in production.
- Assign an owner for pricing changes and existing-customer commitments.

## Subscription Readiness

Orbit already has bounded Stripe payment infrastructure for paid appointments. Public subscription billing must reuse proven payment boundaries rather than create a second improvised system.

Before enabling subscriptions:

- Confirm the plan and entitlement model.
- Test checkout, success, cancellation, failed payment, renewal, and webhook replay.
- Make webhook processing idempotent and observable.
- Verify customer access follows server-side entitlement state.
- Provide billing history, invoice access, cancellation, and support recovery.
- Complete tax, accounting, and refund decisions for launch markets.

Subscriptions remain disabled until these checks pass. Public launch does not require overbuilt billing if the initial offer is free or manually provisioned.

## Legal and Privacy

- Terms and Privacy links are visible from authentication, marketing, and public product surfaces.
- Published policies describe actual collection, retention, AI usage, subprocessors, deletion, and support behavior.
- Consent and contractual language are reviewed for launch markets.
- Account export and deletion are tested in production configuration.
- Policy versions and effective dates are recorded.

## Support Flow

- Route the support form and private-beta feedback to a monitored inbox or queue.
- Publish response expectations and an escalation path for account, booking, payment, privacy, and security issues.
- Give support safe diagnostic context without exposing secrets or private participant data.
- Maintain reusable responses for common OAuth, calendar, booking, and payment failures.
- Record ownership outside a single individual.

## Monitoring Checklist

- Health, authentication, coordination, booking, calendar, email, payment, and webhook paths have actionable signals.
- Error rate, latency, provider failure, and saturation thresholds have named responders.
- Alerts distinguish user-impacting failure from background noise.
- Logs include request identifiers and exclude credentials, tokens, and unnecessary personal content.
- Backup restoration and rollback are exercised before launch.
- A launch-day dashboard and incident channel are prepared.

## Launch Website Checklist

- Product language consistently presents Orbit as a Coordination Operating System with Scheduling as the first capability.
- Pricing, terms, privacy, support, and sign-up routes are complete and accurate.
- Claims are supported by the product available at launch.
- Desktop and mobile navigation, metadata, social previews, accessibility, and performance are verified.
- Demo content contains no production or private-beta data.
- Every primary call to action reaches a working journey.

## Production Readiness Checklist

- Required Supabase migrations are applied and verified; local JSON tests are not treated as proof.
- Production OAuth callbacks, domains, secrets, scopes, and provider consent screens are correct.
- Actor and workspace authorization is tested for Owner, Admin, Member, and invited users.
- Booking conflict checks, time zones, daylight-saving behavior, cancellation, and rescheduling are verified.
- Orbit Home remains preview-only until confirmed execution is intentionally released.
- Calendar context is read-only unless a user explicitly confirms an execution plan.
- Rate limits, timeout behavior, degraded providers, and user-facing recovery are tested.
- Release, rollback, incident, privacy, and support owners are on duty.

## Launch Decision

Public launch requires explicit approval from Product and Engineering after all critical gates are evidenced. No unresolved issue may threaten authentication, authorization, privacy, booking integrity, payment integrity, or the truthful representation of Orbit actions.

Non-critical gaps require an owner, accepted risk, workaround, and review date. Growth targets do not override launch safety.

## First Week

- Review product events, errors, support, provider health, and booking outcomes daily.
- Expand access gradually and stop rollout when guardrails degrade.
- Prioritize reliability and comprehension over new capability work.
- Convert repeated support and failure patterns into owned product improvements.
