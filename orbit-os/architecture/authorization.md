# Authorization

**Version:** 1.0  
**Status:** Architectural

## Model

Authorization combines role-based workspace permissions with resource ownership and contextual policy. Owner, admin, member, invited user, service, and agent are distinct principals.

## Enforcement

Every protected operation is authorized on the server at the domain boundary. UI visibility improves usability but never grants or proves access.

## Workspace Context

The authenticated actor and active workspace are separate inputs. Every request validates membership, status, role, resource scope, and action.

## Delegation

Agents and integrations receive explicit, narrow capabilities with expiry and revocation. Delegated authority cannot exceed the granting principal's authority.

## Auditability

Consequential permission, identity, billing, integration, and commitment changes retain actor, workspace, action, target, source, and outcome.
