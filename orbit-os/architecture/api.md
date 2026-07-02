# API Architecture

**Version:** 1.0  
**Status:** Architectural

## Philosophy

Orbit is API-first: product surfaces, integrations, and future agents use stable domain contracts rather than privileged internal behavior.

## Style

Use resource-oriented synchronous APIs for direct interaction and events for asynchronous change. Commands express consequential intent clearly; responses distinguish accepted work from completed work.

## Contracts

APIs are versioned, documented, validated, and consistent in pagination, filtering, time representation, identifiers, and error format. Breaking changes require migration paths.

## Safety

Authentication, authorization, rate limits, idempotency, replay protection, and input limits apply by risk. Public booking responses expose only information required to coordinate.

## Evolution

Internal and external contracts share semantics but may differ in exposure. A public API is stabilized only after the underlying domain model proves durable.
