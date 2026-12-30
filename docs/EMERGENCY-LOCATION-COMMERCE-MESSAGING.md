# Emergency location, commerce and messaging integrations

This document describes the implemented staging code and the external configuration still required. Do not treat a successful build as proof of physical-device or provider-account activation.

## 1. Emergency location lifecycle

Location sharing is a separate, explicit opt-in from app-usage reporting.

1. Pair the Android device with the account.
2. On the device itself, the user checks the location-consent box and grants Android coarse or fine location permission plus notification permission.
3. The user starts **Emergency location standby** while DeviceScope is visible. This starts a location foreground service with an ongoing notification. The notification remains visible while the service is armed.
4. In standby, no coordinates are collected or uploaded. The service polls the server for emergency state.
5. When the account owner activates emergency mode, the already-running service begins location updates and uploads them with stable batch/event IDs. The server accepts location records only while both location consent and emergency mode remain active.
6. When the owner stops emergency mode, the service stops location updates on its next settings poll (30 seconds while active). The server rejects further location uploads immediately after the stop operation.
7. The device owner can stop standby from the app or the notification. This stops local collection immediately and queues consent revocation for retry when online. Revoking location consent on the server also clears the emergency command.

The Android app deliberately does not request `ACCESS_BACKGROUND_LOCATION`. A location foreground service started while the app is visible can continue location access while the service remains in the foreground; Android restricts starting a location foreground service from the background. Therefore remote emergency activation works only if the user previously armed the visible, notification-backed standby service. If the service was not armed before the device went missing, a remote command cannot silently start location collection. After a device reboot, the owner must open the app again so it can re-arm the foreground service; the app does not silently launch location tracking from a boot receiver. See the Android platform restrictions: https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start and https://developer.android.com/about/versions/14/changes/fgs-types-required.

No camera, microphone, message contents, notification text, contacts, keystrokes or screenshots are collected. Emergency mode does not bypass Android permissions or consent.

## 2. Commercial workflow

Customer APIs:

- `POST /api/v1/orders`: create a server-side order for `starter`, `professional` or `complete`, 1–50 seats and 30/90/180/365 days. New orders start in `awaiting_quote`.
- `GET /api/v1/orders`: list the authenticated user's orders.
- `POST /api/v1/orders/:id/payment`: submit a bank transaction reference after the admin has quoted the order. The order moves to `pending_review`.
- `GET /api/v1/licenses`: list licenses bound to the account.
- `POST /api/v1/licenses/redeem`: redeem a signed license code.
- `POST /api/v1/support/tickets` and `GET /api/v1/support/tickets`: submit and track support requests.

Admin APIs require the `X-Admin-Token` header:

- `GET /api/v1/admin/orders`
- `POST /api/v1/admin/orders/:id/quote` with `amountMinor` and ISO-4217 `currency`
- `POST /api/v1/admin/orders/:id/approve` after payment review; returns a deterministic HMAC-signed license code without storing its plaintext
- `POST /api/v1/admin/orders/:id/reject`
- `GET /api/v1/admin/support/tickets`
- `POST /api/v1/admin/support/tickets/:id/reply`

The admin UI is `/admin.html`. The admin token is held in page memory only and is not saved to local storage.

Configure these Worker secrets on the staging Worker before using the commercial admin flow:

- `ADMIN_API_TOKEN`: a long random admin credential.
- `LICENSE_SIGNING_SECRET`: at least 32 random bytes, used for HMAC license signatures.

For example, from `cloudflare/safefam-api`:

```sh
npx wrangler secret put ADMIN_API_TOKEN --name safefam-staging
npx wrangler secret put LICENSE_SIGNING_SECRET --name safefam-staging
```

Set `REQUIRE_LICENSE_FOR_PAIRING=true` as a Worker variable only after the account's license purchase, quote, payment and redemption process has been configured and tested. When enabled, production pairing requires an active redeemed license and enforces its seat limit. Demo pairing remains separate.

This release uses manual payment-reference review. It does not claim an automatic bank or card payment gateway. No bank account, payment provider credentials, price list or legal merchant configuration was supplied, so prices are quoted by an authorized admin rather than invented in code.

## 3. Messaging connectors

The Worker has outbound notification adapters for user-submitted support tickets. It sends only the ticket subject, account username and text the user explicitly submitted. It does not log in to personal accounts, scrape inboxes, read message history or collect private chats.

Configure only the providers for which the project owner has created official bot/business accounts:

| Provider | Required Worker secrets |
|---|---|
| Telegram Bot API | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` |
| Bale Bot API | `BALE_BOT_TOKEN`, `BALE_ADMIN_CHAT_ID` |
| Rubika Bot API | `RUBIKA_BOT_TOKEN`, `RUBIKA_ADMIN_CHAT_ID` |
| WhatsApp Business Cloud API | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ADMIN_PHONE` |
| Instagram Messaging API | `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_BUSINESS_ACCOUNT_ID`, `INSTAGRAM_ADMIN_IGSID` |

Optional variable: `META_GRAPH_API_VERSION` (defaults to `v27.0`).

Telegram and Bale bot chats must be initiated by the admin first where the platform requires it. WhatsApp and Instagram require approved Meta business assets, permissions and recipient eligibility; WhatsApp business-initiated notifications may require an approved template outside the customer-service window. Rubika and Bale integrations use bot APIs, not personal-account scraping.

The adapters report `sent`, `failed` or `not_configured` per channel. A failed notification does not discard the persisted support ticket. These are one-way admin notifications in this release; inbound bot commands and full two-way chat synchronization are not enabled.

Official references:
- Telegram Bot API: https://core.telegram.org/bots/api
- WhatsApp Business Platform: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview
- Instagram Messaging: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/
- Rubika Bot API: https://rubika.ir/botapi
- Bale developer docs: https://docs.bale.ai/

## 4. Coordinated deployment and device validation

- Android build, Cloudflare unit tests and Worker dry-run validation run for this feature branch.
- The Cloudflare auth workflow deploys User Manager first, then SafeFam API to the isolated staging Worker.
- The Pages Preview workflow deploys the matching branch after its preview pipeline and runs browser E2E checks.
- No Production deployment is performed by these workflows.
- `.github/workflows/android-real-device-smoke.yml` is an opt-in workflow requiring a self-hosted GitHub Actions runner labelled `android-device` with exactly one authorized physical Android device attached over ADB.

Physical-device validation must still be run on representative OEM devices. Verify: location consent prompts; precise/approximate permission; notification visibility; standby with zero coordinate uploads; emergency activation while standby is armed; uploads only during emergency; stop propagation; local notification stop; revocation while offline and retry after reconnect; service restart after process death; battery impact; and behavior after Android permission revocation. A CI APK build or emulator test does not replace this test.
