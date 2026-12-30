# DeviceScope Android Agent (staging)

Native Android companion for the SafeFam staging Worker.

## Build
- Android Studio with JDK 17 and Android SDK 35.
- Open this directory, or run `gradle -p android :app:assembleDebug` with Gradle 8.9+.

The default API URL points to the isolated Cloudflare staging Worker. Update `API_BASE_URL` in `app/build.gradle.kts` before using another environment. HTTPS is mandatory.

## Pairing and consent
1. Sign in to the user panel and create a pairing code.
2. Enter the code in the Android app.
3. Review the disclosure.
4. Grant Android Usage Access in system settings.
5. Explicitly enable activity consent.

Revocation disables local collection immediately and schedules server-side revocation for the next network opportunity. The device token is encrypted using an Android Keystore AES-GCM key.

## Data minimization and limits
Only package identifiers and foreground duration are sent. No message content, notification content, contacts, screenshots, microphone, or camera data is collected. Emergency polling acknowledges receipt only; it does not claim that a location action has happened. Location collection is not implemented in this initial client. Test on physical devices and OEM variants before production; this is not a signed Play Store release.
