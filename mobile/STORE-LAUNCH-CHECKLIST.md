# Store launch checklist

## Shared

- Use a permanent production domain and support email.
- Publish working Privacy Policy, Terms, Support, and account-deletion pages.
- Test account creation, login, booking, rescheduling, cancellation, and
  calendar integration on physical devices.
- Prepare phone and tablet screenshots with real product screens.
- Add crash reporting, uptime monitoring, and a documented support process.
- Keep every provider secret in Vercel only.

## Apple App Store

- Enroll in the Apple Developer Program.
- Register bundle ID `com.orbitscheduling.app`.
- Configure Universal Links and associated domains.
- Complete App Privacy answers and provide a review demo account.
- Build and sign with the current App Store-supported Xcode version.
- Include native push reminders, sharing, deep links, and passkey/biometric
  value before review.

## Google Play

- Create the app in Google Play Console.
- Register package `com.orbitscheduling.app`.
- Target the current required Android API level.
- Complete Data safety, content rating, ads, and account-deletion declarations.
- Upload a signed Android App Bundle through internal testing first.
- Configure Android App Links and the production signing certificate.

## Release gates

- No P0 or P1 defects in authentication, availability, booking, or payments.
- Automated tests pass against the release candidate.
- Mobile layouts pass at 390x844, 430x932, 768x1024, and 834x1194.
- OAuth redirects use the final production domain.
- Database backups and restore procedure are verified.
