# Dependency Management

**Version:** 1.0  
**Status:** Architectural

## Principle

Every dependency adds capability, risk, maintenance, and supply-chain exposure. Add one only when its durable value exceeds the cost of owning or implementing the required behavior.

## Selection

Evaluate maintenance, security history, license, size, transitive graph, portability, API stability, and replaceability. Prefer platform capabilities and focused libraries.

## Control

Declare and lock versions reproducibly. Automated updates create reviewable changes, and critical security fixes follow an expedited but tested path.

## Lifecycle

Track ownership, remove unused dependencies, avoid duplicate solutions, and document high-impact vendor or runtime constraints.
