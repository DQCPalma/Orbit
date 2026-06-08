# Orbit Authentication Setup

## 1. Run the migration

In Supabase, open **SQL Editor**, paste `auth-expansion-migration.sql`, and
select **Run**.

## 2. Configure Supabase Auth URLs

Open **Authentication > URL Configuration**.

Set the Site URL to:

```text
https://orbit-one-peach.vercel.app
```

Add these Redirect URLs:

```text
https://orbit-one-peach.vercel.app/auth/complete
https://orbit-one-peach.vercel.app/reset-password
http://127.0.0.1:4173/auth/complete
http://127.0.0.1:4173/reset-password
```

## 3. Email authentication

Open **Authentication > Providers > Email** and enable:

- Email and password
- Confirm email
- Secure email change

Magic links and password recovery use the same email provider. Configure a
custom SMTP provider before launch so messages use the Orbit domain.

## 4. Microsoft

Open **Authentication > Providers > Azure (Microsoft)**.

Create an app registration in Microsoft Entra ID and use Supabase's callback:

```text
https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
```

Add the Azure Client ID and Client Secret to Supabase, then enable the provider.

## 5. Apple

Open **Authentication > Providers > Apple**.

Create a Services ID and Sign in with Apple key in Apple Developer. Use:

```text
https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
```

Add the Services ID and generated secret to Supabase, then enable the provider.

## 6. MFA

TOTP authenticator MFA is enabled by Supabase Auth. Orbit exposes enrollment
under **Settings > Account security**.

## 7. Enterprise SSO

Supabase SAML SSO requires a supported Supabase plan. Configure each identity
provider in **Authentication > Enterprise SSO**, including its verified email
domain. Orbit routes company email addresses to the matching SSO provider.

## 8. Vercel variables

Add:

```text
SUPABASE_ANON_KEY=your_publishable_or_anon_key
WEBAUTHN_RP_ID=orbit-one-peach.vercel.app
WEBAUTHN_ORIGIN=https://orbit-one-peach.vercel.app
MICROSOFT_AUTH_ENABLED=true
APPLE_AUTH_ENABLED=true
ENTERPRISE_SSO_ENABLED=true
```

Keep the existing `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`ORBIT_SESSION_SECRET`, and `TOKEN_ENCRYPTION_KEY`.

Redeploy after changing variables.
