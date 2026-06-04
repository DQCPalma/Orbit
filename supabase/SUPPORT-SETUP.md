# Orbit Support Contact Setup

The `/contact` page posts to `POST /api/support/contact`.

In local development, every request is saved to `data/support-requests.json`. That file is ignored by Git.

For production email delivery, set these Vercel environment variables:

- `RESEND_API_KEY`
- `EMAIL_FROM`
- `SUPPORT_EMAIL`
- `PUBLIC_APP_URL`

Behavior:

- If Resend is configured, Orbit sends the contact request to `SUPPORT_EMAIL`.
- If Resend is not configured, Orbit still accepts and stores the request, and returns a clear skipped-email message.
- Contact form fields are `name`, `email`, `topic`, and `message`.

Before launch, replace placeholder support addresses on marketing pages with your real support inbox and add a monitored process for urgent security reports.
