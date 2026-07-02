# Repository Structure

**Version:** 1.0  
**Status:** Architectural

## Principle

The repository should make product boundaries and ownership visible. Organize by deployable application and domain, with shared code limited to stable, genuinely reused contracts.

## Current Shape

The existing Node server, browser application, styles, migrations, and end-to-end tests remain the production baseline. Restructure incrementally when it improves boundaries without delaying validated product work.

## Boundaries

Domain modules own rules and data access; adapters own providers and infrastructure; delivery layers own HTTP and UI. Tests and documentation live close enough to evolve with their subject.

## Growth

Prefer one repository and modular monolith while the team is small. Split repositories only for independent lifecycle, access, or ownership needs.
