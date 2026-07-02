# Reasoning

**Version:** 1.0  
**Status:** Architectural

## Purpose

Reasoning helps interpret ambiguous intent, compare constraints, and select actions. It supports decisions but does not override domain rules.

## Boundaries

Use deterministic validation and policy for permissions, financial effects, time calculations, and invariants. Models may propose; authoritative systems decide.

## Transparency

Expose conclusions, material assumptions, uncertainty, and evidence needed for user judgment. Internal reasoning traces are not presented as proof.

## Verification

Risk determines verification: schema checks, retrieval citations, simulation, independent validation, or human approval. High confidence language never replaces evidence.

## Efficiency

Use the least complex reasoning process capable of a dependable result. Cost, latency, and environmental impact are design constraints.
