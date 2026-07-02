# System Overview

**Version:** 1.0  
**Status:** Architectural

## Purpose

Orbit is a coordination platform for time, people, workspaces, integrations, and intelligent systems. Its architecture must preserve shared context, explicit authority, and reliable commitments while allowing each capability to evolve.

## Architectural Shape

Orbit begins as a modular monolith with strict domain boundaries and asynchronous workers. This minimizes operational overhead for a small team while preserving extraction paths when scale, ownership, or failure isolation justifies services.

## Core Domains

Identity, workspaces, scheduling, availability, commitments, notifications, integrations, intelligence, and billing are separate modules with owned data and contracts. Cross-domain access occurs through application interfaces or events, never incidental table coupling.

## System Flow

Clients use a versioned API. The application validates identity and authority, performs transactional domain work, records durable events, and delegates slow or external work to background processing.

## Evolution

Services may be extracted only with evidence: independent scaling, distinct reliability needs, security isolation, or autonomous ownership. Distribution is a consequence of proven boundaries, not an initial goal.
