# Scalability

**Version:** 1.0  
**Status:** Architectural

## Philosophy

Scale architecture in response to measured constraints while preserving correctness. Prefer simple systems with clear limits over premature distribution.

## Application

Stateless API instances scale horizontally. Partition background work by tenant or resource where ordering matters, and apply backpressure before overload spreads.

## Data

Optimize queries and indexes first, then add read replicas, partitioning, archival, or domain extraction. Tenant boundaries support future sharding without defining the initial product.

## Caching

Cache derived or frequently read data only with explicit ownership, freshness, invalidation, and fallback. Authorization and commitment correctness never depend on an unverifiable cache.

## Protection

Use quotas, rate limits, circuit breakers, concurrency controls, and load shedding by priority. No single workspace should exhaust shared capacity.
