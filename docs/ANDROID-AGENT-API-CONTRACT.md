# Android Agent ↔ SafeFam API Contract

Status: backend contract for the Android integration; not evidence that an Android client has shipped.

Base path: `/api/v1`. All traffic must use HTTPS. Device-authenticated requests use
`Authorization: Bearer <device-token>`. Every non-GET request must also send
`X-Requested-With: devicescope` and `Content-Type: application/json`.

## Pairing

1. An authenticated user requests `POST /devices/pairing-code`.
2. The user enters the 12-character, 10-minute pairing code in the Android app.
3. Android sends `POST /pairing` with `code`, `name`, `model`, and `androidVersion`.
4. The response returns `deviceId`, `token`, `demo`, and `owner`. Store the device token in Android Keystore-backed encrypted storage; never log it.

## Device settings and consent

- `GET /agent/settings` returns the current demo, consent, and emergency state.
- `POST /agent/consent` records an explicit on-device decision. Required JSON:
  `{ "feature": "activity" | "location", "granted": true | false, "noticeVersion": "2026-12-30", "source": "on_device" }`.
- The Android UI must explain what is collected, purpose, frequency, and retention before the user accepts. Do not send `granted: true` until the user has made that choice on the device.
- For activity reporting, also require the OS Usage Access permission (Android Settings → Usage access). For location, require the applicable Android runtime/background location permissions. API consent does not grant Android OS permissions.
- If either the in-app consent or the corresponding OS permission is revoked, stop collection and uploads immediately and send `granted: false` when network is available. The API rejects subsequent uploads without active consent.
- Revoking activity consent immediately stops collection and blocks subsequent uploads. Previously collected records remain available under the 30-day retention policy; provide a separate explicit deletion workflow when users request erasure.

## Activity reporting

Use `UsageStatsManager` to aggregate foreground time by package in hourly windows. Do not collect message contents, notification text, contacts, keystrokes, screenshots, or private app content.

Send `POST /agent/sync` with a unique `batchId` and up to 200 events per batch. An app-usage event has this shape:

```json
{
  "clientEventId": "523e4567-e89b-42d3-a456-426614174000",
  "type": "app_usage",
  "packageName": "com.example.reader",
  "foregroundMs": 120000,
  "intervalStartAt": "2026-12-30T10:00:00.000Z",
  "intervalEndAt": "2026-12-30T11:00:00.000Z",
  "occurredAt": "2026-12-30T11:00:00.000Z"
}
```

The server validates package-name format, duration (0–3,600,000 ms), interval length (at most one hour), timestamp bounds, batch/event IDs, and active activity consent. The authenticated user panel can read aggregated data from `GET /devices/:id/usage-report` (optional ISO-8601 `from` and `to`; defaults to the last seven days; maximum 30-day range). It returns per-package foreground totals and interval counts, not app content. Use a persistent local queue and stable IDs so retries are idempotent. Upload at most hourly, subject to Android background execution limits.

Existing event types `screen_on`, `screen_off`, `boot`, and `permission_changed` remain supported. Location records use the existing `locations` array and require active location consent; do not infer consent from emergency mode.

## Emergency command polling

- The user initiates emergency mode from the authenticated user panel: `POST /devices/:id/emergency`.
- Android polls `GET /agent/commands` using its device token. An unacknowledged emergency request is returned as `type: "emergency_mode"`, with a unique command `id` and `locationAllowed`.
- `locationAllowed` is true only when location consent is still active. Emergency mode must never bypass revoked consent or Android OS permission checks.
- After receiving and persisting the command locally, Android acknowledges it using `POST /agent/commands/ack` with `{ "commandId": "<id>" }`. Acknowledgement means received, not that location collection or any other operation has completed.
- To disconnect a device, send `POST /agent/unpair` with the device token. The server marks it revoked, invalidates the token, clears active consent, and cancels pending emergency state. The Android client must stop local collection immediately and retry server revocation while offline until it succeeds.\n- The client should use WorkManager with network constraints and bounded backoff. Do not implement covert camera, microphone, screen capture, or messaging access.

## Current implementation boundaries

The SafeFam Worker now accepts consented `app_usage` events, exposes per-package usage summaries to the user panel, and supports emergency command polling/acknowledgement. This repository branch still does not contain an Android application, UsageStatsManager collector, WorkManager scheduler, or on-device consent UI. Those are separate implementation and device-validation tasks. Staging CI is not a production release.
