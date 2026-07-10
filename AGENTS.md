# Orbit Development Guide

## Product direction

Orbit is a production scheduling platform. Keep the experience simple, fast,
clean, accessible, and responsive. Prefer quiet operational UI over decorative
marketing patterns inside the authenticated application.

## Architecture

- `server.js`: thin HTTP entry point — security headers, shared request
  context (auth, workspace), ordered router dispatch, and static serving.
- `src/server/`: domain modules — `config.js` (env), `seed.js` (default data),
  `data.js` (JSON/Supabase providers, workspaces, profile), `session.js`
  (cookies, tokens, encryption), `supabase.js` (REST client), `email.js`
  (Resend templates), `time.js`, `util.js`, `http.js`, `stripe.js`,
  `google.js` (Calendar/OAuth), `meetings.js` (Zoom/Teams/integration OAuth),
  `ai.js`, `livekit.js`, `scheduling.js` (bookings, slots), `coordination.js`
  (orbit-core glue), `readiness.js`.
- `src/server/routes/`: per-domain routers dispatched by `api` in order —
  `orbit-core.js`, `public.js`, `auth.js`, `payments.js`, `misc.js`
  (health, video, cron, AI, readiness, support), `integrations.js`,
  `workspace.js`. Each exports an `async (ctx) => boolean`: it returns `true`
  once it has handled and responded to the request, `false` to fall through
  to the next router. `ctx` carries `{ req, res, url, method, db, userId,
  actorUserId }`. New API routes go in the matching router (or a new one),
  never inline in `server.js`.
- `public/app.js`: browser application and UI behavior.
- `public/styles.css`: shared marketing, dashboard, booking, and mobile styles.
- `supabase/`: production schema and migrations.
- `tests/e2e.mjs`: primary end-to-end regression suite.
- `vercel.json`: Vercel deployment and scheduled reminder configuration.

## Required verification

Run these before committing application changes:

```powershell
node --check server.js
node --check public/app.js
npm test
```

After frontend changes, inspect the relevant desktop and mobile views in a
browser and check the browser console for errors.

## Data and security

- Never commit `.env` files, OAuth secrets, Supabase service-role keys, Stripe
  secrets, Resend keys, session secrets, or access/refresh tokens.
- Browser code must never receive service-role keys or provider refresh tokens.
- Preserve the distinction between the authenticated actor and the active
  workspace. `orbit_actor` identifies the person; `orbit_session` identifies
  the workspace.
- Enforce permissions on the server. UI visibility is only a convenience.
- Public booking responses must not expose team email addresses or private
  integration data.

## Team permissions

- Owner: full workspace and account control.
- Admin: workspace configuration and operational control, excluding owner
  identity and account-security changes.
- Member: shared schedule access and booking management only.
- Invited users are not active routing hosts until they authenticate with the
  invited email address.

## Deployment

The production branch is `main`. GitHub pushes deploy through Vercel.
Production uses Supabase, while the E2E suite uses the local JSON provider.
Do not assume a passing JSON test proves a Supabase migration exists; verify
required migrations under `supabase/`.
