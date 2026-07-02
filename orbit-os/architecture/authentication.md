# Authentication

**Version:** 1.0  
**Status:** Architectural

## Identity

Authentication establishes the human or machine actor; it does not determine workspace authority. Orbit maintains a stable internal identity linked to verified provider identities.

## Methods

Begin with secure email-based authentication and selected OAuth providers. Enterprise federation and machine credentials arrive when their user segments require them.

## Sessions

Sessions use short-lived, protected credentials with rotation, revocation, device awareness, and secure defaults. Browser credentials are inaccessible to client scripts where feasible.

## OAuth

Provider tokens remain server-side, encrypted, minimally scoped, refreshable, and revocable. Browser code never receives service credentials or provider refresh tokens.

## Recovery

Account recovery and identity changes require verification proportional to risk, invalidate relevant sessions, and produce audit records.
