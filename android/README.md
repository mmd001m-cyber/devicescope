# DeviceScope Android Agent (staging)

Native Android companion for the SafeFam staging Worker.

## Build and smoke test
- Android Studio with JDK 17 and Android SDK 35.
- CI builds a Debug APK with Gradle 8.9 and runs an API 35 emulator install/launch smoke test.
- The CI emulator test is not a substitute for physical-device testing or Play policy review.

The default API URL points to the isolated Cloudflare staging Worker. Update `API_BASE_URL` in `app/build.gradle.kts` before using another environment. HTTPS is mandatory.

## Pairing and activity consent
1. Sign in to the user panel and create a pairing code.
2. Enter the code in the Android app.
3. Review the disclosure.
4. Grant Android Usage Access in system settings.
5. Explicitly enable activity consent on the device.

Revocation disables local collection immediately and schedules server-side revocation for the next network opportunity. The device token is encrypted using an Android Keystore AES-GCM key.

## Emergency location
Location reporting is a separate, optional consent from activity reporting:
1. The device owner reads the on-device disclosure and checks the location-consent box.
2. The owner grants foreground location permission and, on Android 10+, background location permission using Android system UI. Android 11+ requires the user to select **Allow all the time** in app settings.
3. The owner explicitly submits the location consent to the server.
4. The client obtains and uploads one current location only while the account owner has enabled emergency mode, server-side location consent remains active, local consent remains active, and OS permissions remain granted.
5. The periodic WorkManager job is inexact and has a 15-minute minimum interval. It is not a real-time tracker. Location acquisition is bounded to 25 seconds; stale locations older than 20 minutes and accuracy worse than 10 km are discarded.
6. Revoking consent locally immediately disables uploads and queues server revocation. Stopping emergency mode on the server causes the next successful settings poll to stop location uploads.

Android background execution limits, disabled location providers, battery restrictions, network loss, and OEM power management can delay or prevent a location report. The panel must display last-seen and last-location timestamps and must never imply that a queued command or acknowledgement proves location delivery.

## Data minimization and limits
Only package identifiers and foreground duration are sent for activity reports. Emergency location records contain coordinates, accuracy, and timestamp. No message content, notification content, contacts, screenshots, microphone, or camera data is collected. Location is not collected during normal operation or merely because the app is paired.

This build is staging-only. Test consent, revocation, offline behavior, background permission, battery optimization, reboot recovery, and location accuracy on physical devices and OEM variants before production. A signed production release and distribution review are separate release gates.
