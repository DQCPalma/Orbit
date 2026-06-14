# Orbit mobile applications

Orbit ships first as an installable Progressive Web App. The Capacitor
configuration in this directory prepares the same production application for
Android and iOS without duplicating the scheduling UI.

## Before generating native projects

1. Replace the production URL in `capacitor.config.json` if Orbit moves to a
   custom domain.
2. Confirm `/api/health` returns HTTP 200 in production.
3. Create an Apple Developer account and a Google Play Console account.
4. Install a current LTS release of Node.js, Android Studio, and Xcode on a Mac
   for iOS.

## Generate Android and iOS projects

Run these commands from the Orbit project root:

```powershell
npm install @capacitor/core @capacitor/cli
npx cap add android
npx cap add ios
Copy-Item mobile\capacitor.config.json capacitor.config.json
npx cap sync
```

Open the native projects:

```powershell
npx cap open android
npx cap open ios
```

The iOS command and App Store build must run on macOS with Xcode. Android can
be built on Windows with Android Studio.

## Native value before App Store submission

The first native release should include push booking reminders, native share,
deep links, and biometric/passkey sign-in. These features make the mobile
release useful beyond being a simple website wrapper and improve App Review
readiness.

Do not put OAuth client secrets, Supabase service keys, Stripe secret keys, or
Resend keys in either native project. They remain server-side in Vercel.
