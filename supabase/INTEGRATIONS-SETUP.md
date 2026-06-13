# Orbit integration setup

Run `integration-connections-migration.sql` in the Supabase SQL Editor first.

## Google Calendar and Google Meet

Google Meet is created through the connected Google Calendar. Keep the existing
Google OAuth client and add this production callback:

`https://YOUR-DOMAIN/api/integrations/google-calendar/callback`

## Zoom

Create a Zoom OAuth app and add:

`https://YOUR-DOMAIN/api/integrations/zoom/callback`

Set `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, and `ZOOM_REDIRECT_URI` in Vercel.
The app needs permission to read the current user and create meetings.

## Microsoft Teams

Create a Microsoft Entra app registration and add:

`https://YOUR-DOMAIN/api/integrations/teams/callback`

Add delegated Microsoft Graph permissions `User.Read` and
`OnlineMeetings.ReadWrite`, then set the Microsoft integration variables in
Vercel. Creating Teams online meetings requires a supported Microsoft 365
work or school account and license.

## Stripe

Set `STRIPE_SECRET_KEY` for platform payments. For per-host Stripe Connect,
also create a Stripe Connect platform, add:

`https://YOUR-DOMAIN/api/integrations/stripe/callback`

and set `STRIPE_CONNECT_CLIENT_ID` and `STRIPE_CONNECT_REDIRECT_URI`.

After changing Vercel environment variables, redeploy the latest production
deployment. Use each integration card's Test button before accepting bookings.
