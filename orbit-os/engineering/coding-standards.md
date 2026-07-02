# Coding Standards

**Version:** 1.0  
**Status:** Architectural

## Clarity

Code is written for the next engineer. Prefer explicit control flow, small cohesive units, and names that express domain intent over clever abstraction.

## Architecture

Business rules remain independent of HTTP, storage, vendors, and UI. Dependencies point toward stable domain concepts, and side effects enter through clear interfaces.

## Naming

Use domain language consistently across product, API, database, tests, and documentation. Names describe outcomes and units; booleans read as predicates; abbreviations are rare.

## Style

Automated formatting and linting settle mechanical choices. Avoid premature abstraction, hidden mutation, ambient state, and comments that repeat code.

## Review Standard

Changes should be understandable in isolation, handle failure explicitly, preserve security boundaries, and leave the codebase at least as coherent as before.
