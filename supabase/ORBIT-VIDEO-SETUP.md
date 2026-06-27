# Orbit Video setup

Orbit Video owns the complete customer experience. LiveKit is used only as the
server-side realtime media layer and is not exposed as a product or brand.

## Production setup

1. Create a project at `https://cloud.livekit.io/`.
2. Create an API key for the Orbit server.
3. Add these Vercel environment variables for Production and Preview:

   - `LIVEKIT_URL` - the project WebSocket URL, beginning with `wss://`
   - `LIVEKIT_API_KEY` - the server API key
   - `LIVEKIT_API_SECRET` - the server API secret

4. Redeploy Orbit.
5. Open **Calls**, create an Orbit Video test room, and test with two browsers.

## Security model

- The API secret remains server-side.
- Room links contain a signed, expiring Orbit invitation.
- The browser exchanges that invitation for a short-lived, room-scoped token.
- Guests can join without an Orbit account, but cannot enter another room with
  the same token.
- Camera and microphone access is requested only on the Orbit Video page.

Before enabling recording, add explicit consent, retention, deletion, and data
residency controls.
