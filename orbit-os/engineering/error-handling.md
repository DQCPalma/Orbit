# Error Handling

**Version:** 1.0  
**Status:** Architectural

## Taxonomy

Distinguish validation, authentication, authorization, conflict, unavailable dependency, timeout, rate limit, and unexpected failure. Stable categories guide product response and operations.

## User Experience

Messages state what happened, what was preserved, and how to proceed without exposing internals or blaming users.

## Code

Errors carry causal context and remain intact across boundaries. Catch only to recover, translate, add context, or release resources; never silently discard failure.

## Distributed Work

External calls use deadlines, bounded retries with jitter, idempotency, and circuit breaking. Permanent and transient failures are handled differently.

## Learning

Unexpected errors are correlated, monitored, assigned, and converted into regression protection.
