# Orbit visual review

Generated: 2026-07-02

## Coverage

- 97 PNG screenshots generated.
- 33 named desktop/mobile product and marketing captures in the review root.
- 64 distinct internal link captures under `all-links/`.
- Authenticated product areas: dashboard, event types, bookings, calls, contacts, availability, team, AI assistant, integrations, extensions, guest page settings, profile, and settings.
- Public booking page captured with populated date, time, guest, meeting-method, and confirmation states.
- Mobile captures: landing, dashboard, availability, booking, and settings.

## Browser results

- Navigation failures: 0.
- Browser console errors: 0.
- Unhandled page errors: 0.

See `manifest.json` for every URL, screenshot, response status, title, and heading. See `console-errors.json` for browser diagnostics.

## Automated verification

- `node --check server.js`: passed.
- `node --check public/app.js`: passed.
- `npm test`: failed.

The first attempts were blocked because OneDrive marked `data/support-requests.json` as online-only and timed out while hydrating it. A clean temporary copy bypassed that storage issue and reached the test suite, which then failed at `tests/e2e.mjs:96`: the Stripe webhook test expected HTTP 200 but received HTTP 400.

This E2E failure is separate from the visual/browser review and should be investigated before presenting the build as fully regression-clean.
