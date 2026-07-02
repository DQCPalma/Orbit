# Security Architecture

**Version:** 1.0  
**Status:** Architectural

## Principle

Security is part of every domain contract. Orbit applies least privilege, defense in depth, secure defaults, and verification proportional to consequence.

## Data Protection

Encrypt data in transit and at rest, classify sensitive fields, minimize collection, and separate secrets from application data. Access to production is narrow, logged, and time-bounded.

## Application Security

Validate input, encode output, protect sessions, enforce authorization, rate-limit abuse, and defend against common web, API, webhook, and supply-chain threats.

## Development

Threat modeling accompanies material features. Dependencies and code are scanned, critical findings block release, and security-sensitive changes receive specialist review.

## Response

Maintain tested incident detection, containment, communication, recovery, and learning procedures. Vulnerability reporting has a clear private channel.
