# Observability

**Version:** 1.0  
**Status:** Architectural

## Outcomes

Observability must answer whether coordination succeeded, not merely whether servers responded. Technical signals connect to domain events such as booking, reschedule, notification, and synchronization.

## Metrics

Track latency, traffic, errors, saturation, queues, provider health, and domain success rates. Service-level objectives focus on user-visible reliability.

## Logs

Use structured, correlated logs with actor and workspace identifiers only where safe. Redact secrets and sensitive content; retention follows operational need.

## Tracing

Trace requests, jobs, events, and external calls across boundaries. Sampling preserves errors and high-risk flows while controlling cost.

## Errors

Errors use stable categories, causal context, ownership, and severity. Alerts must be actionable, routed, and reviewed for noise.
