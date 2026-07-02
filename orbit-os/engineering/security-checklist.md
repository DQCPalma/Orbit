# Security Checklist

**Version:** 1.0  
**Status:** Architectural

## Design

Identify actors, assets, boundaries, abuse cases, data classes, and failure consequences. Confirm least privilege and explicit workspace scope.

## Implementation

Validate input, encode output, enforce server authorization, protect sessions, use parameterized queries, secure webhooks, and keep secrets out of code and clients.

## Data

Minimize collection, encrypt sensitive data, define retention and deletion, protect backups, and prevent private data from public responses or logs.

## Dependencies

Review new packages, pin and scan dependencies, verify provenance, and remove unused code and credentials.

## Release

Complete tests, security scans, migration review, configuration review, monitoring, rollback, and incident ownership before exposure.
