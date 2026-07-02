# Branching

**Version:** 1.0  
**Status:** Architectural

## Model

Use trunk-based development with a protected main branch and short-lived feature or fix branches. Integration happens frequently to reduce divergence.

## Naming

Branches use the repository prefix and concise intent, such as codex/booking-reschedule. Names do not encode long-lived project management state.

## Lifetime

Branches should represent one reviewable outcome and close promptly. Large work is divided behind compatible interfaces or feature controls.

## Release Branches

Avoid permanent release branches while continuous delivery is viable. Create temporary stabilization branches only when product distribution genuinely requires them.
