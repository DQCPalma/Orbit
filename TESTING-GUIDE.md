# Orbit release testing

Use the production URL:

`https://orbit-one-peach.vercel.app`

## Host workflow

1. Sign up or log in.
2. Complete onboarding and save the profile.
3. Change working hours and add a date override.
4. Create one free event and one paid event.
5. Connect and test the available integrations.
6. Copy the public booking link.
7. Confirm that Settings survive a refresh and a second login.

## Guest workflow

Open the public booking link in a private/incognito window:

1. Select an event, date, and available time.
2. Complete every required booking question.
3. Confirm the booking.
4. Verify the confirmation screen and email.
5. Use the guest management link to reschedule.
6. Use it again to cancel.
7. Confirm the host dashboard reflects every change.

## Mobile and tablet

1. Open Orbit in Chrome on Android or Safari on iPhone/iPad.
2. Install it with **Add to Home screen**.
3. Launch Orbit from the home-screen icon.
4. Test all five bottom navigation items and the More menu.
5. Rotate the device and verify forms remain usable.
6. Temporarily disable the network and verify the offline screen appears.

## Account and privacy

1. Open Settings and download the workspace JSON export.
2. Confirm it contains bookings and settings but no OAuth tokens or secrets.
3. Use a disposable test account to verify permanent account deletion.
4. Confirm the deleted account can no longer log in or expose its booking page.

## Release gate

Do not release when authentication, availability, booking confirmation,
rescheduling, cancellation, payments, email, or account deletion has a known
failure. Record lower-severity visual issues separately for the next patch.
