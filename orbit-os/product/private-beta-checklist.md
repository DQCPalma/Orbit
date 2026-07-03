# Private Beta Checklist

**Status:** Active  
**Version:** 1.0  
**Owner:** Product and Engineering  
**Last Updated:** 2026-07-03

## Entry Criteria

- Authentication, onboarding, Scheduling, booking, and Orbit Home pass the regression suite.
- Production schema and provider configuration are verified independently from local JSON tests.
- Coordination requests fail safely and never imply that preview actions were executed.
- Product events cover coordination start, completion, failure, duration, and feedback submission.
- User-facing errors explain recovery without exposing internal details.

## Operations

- Review structured application errors and failed coordination events daily during beta.
- Confirm feedback can be traced to a beta workspace without storing unnecessary personal context.
- Maintain a tested rollback path for every beta deployment.
- Keep support ownership, response expectations, and escalation paths explicit.
- Review performance on Home, Scheduling, and public booking flows across desktop and mobile.

## Exit Criteria

- No unresolved blocker affects authentication, calendar context, booking integrity, or data isolation.
- Representative testers complete the intent-to-plan experience and core Scheduling journey unaided.
- Recurring errors and feedback themes have owners and dispositions.
- Production monitoring, recovery, privacy, and support checks are complete.
