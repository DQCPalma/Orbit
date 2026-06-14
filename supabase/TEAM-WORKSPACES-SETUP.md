# Shared workspace migration

Before enabling genuine teammate logins, run
`team-workspaces-migration.sql` in the Supabase SQL Editor.

The migration creates:

- the `orbit_users.auth_user_id` prerequisite when it is missing
- `workspace_members` for active admin/member access
- `workspace_invitations` for hashed, expiring invitations
- indexes and Row Level Security policies

The current managed-host and round-robin feature remains operational before
this migration. Shared teammate authentication must not be enabled until the
migration has been applied and tested with two separate accounts.
