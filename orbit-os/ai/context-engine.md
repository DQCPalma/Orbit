# Context Engine

**Version:** 1.0  
**Status:** Architectural

## Purpose

The context engine assembles the smallest sufficient view of people, commitments, workspace, permissions, history, and knowledge for a task.

## Sources

Context comes from authoritative domain state, current interaction, permitted memory, integrations, and retrieved knowledge. Every item retains provenance and freshness.

## Selection

Filter by actor, workspace, intent, permission, relevance, recency, and risk before ranking. Private information is not exposed merely because it could improve an answer.

## Limits

Summarize and structure context within budgets while preserving critical constraints. Detect stale, conflicting, or missing context and surface it explicitly.

## Isolation

Tenant and user boundaries apply before retrieval and again before model use. Context packages are logged by reference, not raw sensitive content where avoidable.
