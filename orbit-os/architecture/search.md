# Search Architecture

**Version:** 1.0  
**Status:** Architectural

## Purpose

Search provides direct access to known commitments, people, workspaces, meeting types, and actions while respecting context and authority.

## Approach

Begin with database-backed search and structured filters. Adopt a dedicated index only when relevance, scale, latency, or language needs justify operational complexity.

## Indexing

Search views are derived, rebuildable projections updated by durable events. Source records remain authoritative, and indexing lag is visible to the system.

## Security

Results are filtered by current actor and workspace permissions before exposure. Sensitive fields are excluded or tokenized according to need.

## Quality

Measure successful retrieval, latency, zero-result recovery, and permission correctness rather than query volume.
