# Logging

**Version:** 1.0  
**Status:** Architectural

## Purpose

Logs explain system behavior and support diagnosis without becoming a shadow database. They are structured, correlated, and tied to technical and domain outcomes.

## Content

Record event type, time, severity, component, request or job correlation, safe actor/workspace references, outcome, and error category. Never log secrets, tokens, or unnecessary private content.

## Levels

Use stable severity definitions. Expected user errors are not system failures; actionable degradation and invariant violations receive appropriate prominence.

## Operations

Centralize logs with access control, retention, redaction, and cost limits. Sampling preserves errors and critical workflows.
