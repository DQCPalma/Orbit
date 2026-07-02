# AI Guardrails

**Version:** 1.0  
**Status:** Architectural

## Principle

Guardrails combine product design, authorization, deterministic policy, constrained tools, model behavior, monitoring, and human review. No single prompt is a safety boundary.

## Risk

Classify tasks by reversibility, sensitivity, external impact, authority, uncertainty, and scale. Controls increase with consequence.

## Action

Validate identity, workspace, scope, input, policy, and current state immediately before action. Use previews, confirmations, limits, idempotency, and rollback where possible.

## Content

Defend against prompt injection, data exfiltration, unsafe instruction, fabricated claims, and manipulation. Retrieved and tool-provided content remains untrusted.

## Oversight

Users can interrupt, inspect, correct, and appeal. Incidents suspend affected capability, preserve evidence safely, and feed evaluation and policy improvement.
