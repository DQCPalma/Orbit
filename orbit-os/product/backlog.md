# MVP Backlog

**Version:** 1.0  
**Status:** Architectural

## Epic 1 — Identity and Account

Create and verify account; establish protected session; recover access; view and revoke sessions; manage profile; disconnect integrations; delete account with defined data lifecycle.

## Epic 2 — Calendar Integration

Authorize primary provider; store minimal encrypted credentials; initial sync; webhook processing; periodic reconciliation; refresh and revoke tokens; surface health and stale state.

## Epic 3 — Availability

Define weekly windows, duration, time zone, minimum notice, and essential buffers; combine rules with busy state; handle daylight-saving transitions; prevent private event exposure.

## Epic 4 — Meeting Types

Create, edit, disable, and share a limited meeting type with title, purpose, duration, availability, location or conferencing, and required invitee fields.

## Epic 5 — Booking

Display valid slots; collect minimal invitee context; revalidate atomically; create commitment and provider event; prevent duplicate submission; confirm consistent state.

## Epic 6 — Changes

Authorize cancellation and rescheduling; preserve context; update every participant and system; handle races and provider failure; provide recovery.

## Epic 7 — Communication

Send host and invitee confirmation, change, cancellation, and essential reminder messages; deduplicate delivery; honor locale and time zone; monitor provider outcomes.

## Epic 8 — Experience

Complete onboarding, mobile booking, keyboard and screen-reader use, loading and errors, saved-state clarity, fast page readiness, and plain-language content.

## Epic 9 — Operations

Create production migrations, environment controls, structured logs, traces, domain metrics, alerts, backup checks, runbooks, support tools, privacy operations, and deployment verification.

## Future Backlog

Team workspaces and routing; group scheduling; more providers; AI-assisted intent and preparation; governed automation; insights; public APIs; enterprise identity and policy; marketplace. Future items require validated user evidence before decomposition.
