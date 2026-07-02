# Private Beta Checklist

## Product

- [x] MVP navigation is distinct from future product scope.
- [x] Dashboard communicates scheduling health without mock business metrics.
- [x] Create flow exposes only launchable event types.
- [x] Empty booking states explain the next action.
- [x] Public booking page remains reachable and clear.
- [x] Desktop, tablet, and mobile layouts have no horizontal overflow.

## Core flows

- [x] Sign-up, login, onboarding, event creation, availability, booking, rescheduling, and cancellation pass E2E.
- [x] Calendar and email failure paths return user-facing messages.
- [ ] Verify Google login and calendar connection in production.
- [ ] Verify all transactional emails in production.
- [ ] Complete a real-account timezone and daylight-saving test matrix.

## Accessibility and quality

- [x] Visible focus treatment is consistent.
- [x] Reduced-motion preferences are respected.
- [x] Reviewed images have alternative text.
- [x] Browser review recorded no console errors.
- [x] Full E2E suite passes.
- [ ] Run screen-reader smoke tests on onboarding and public booking.

## Operations

- [ ] Confirm Supabase migrations in production.
- [ ] Configure monitoring, alerts, and incident ownership.
- [ ] Verify backups and rollback.
- [ ] Confirm support and privacy inbox ownership.
- [ ] Prepare tester invitation, feedback form, and known-limitations note.
- [ ] Select a small first cohort and define daily review ownership.

## Launch decision

Invite external testers only when every unchecked production and operations item above has named evidence and an owner.
