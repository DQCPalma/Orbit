# Prompt System

**Version:** 1.0  
**Status:** Architectural

## Architecture

Prompts are versioned application assets composed from role, task, policy, context schema, tool contract, and output contract. Product behavior must not depend on informal hidden prose alone.

## Hierarchy

System safety and domain policy outrank workspace instruction, user request, retrieved content, and tool output. Untrusted content is clearly delimited and cannot grant authority.

## Design

Prompts state the objective, constraints, uncertainty behavior, and completion criteria. Structured outputs are preferred when downstream systems act.

## Change

Prompt changes receive review, evaluation, staged rollout, and rollback like code. Versions are linked to outcomes without logging unnecessary private content.

## Portability

Separate durable task semantics from model-specific adaptation so model changes do not redefine Orbit behavior.
