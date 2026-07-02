# Storage

**Version:** 1.0  
**Status:** Architectural

## Purpose

Object storage holds files, exports, and generated artifacts that do not belong in relational rows. Metadata, ownership, retention, and access policy remain in the primary database.

## Access

Objects are private by default and accessed through short-lived scoped URLs or authorized application streams. Paths never serve as authorization.

## Lifecycle

Uploads are validated by size, type, content, and ownership. Retention, deletion, quarantine, versioning, and regional requirements follow the data class.

## Reliability

Use durable managed storage with encryption, integrity checks, replication, and tested restoration. Derived artifacts can be regenerated; original user data receives stronger protection.
