# DeviceScope — mSpy-style Product Scope and Delivery Contract

**Status:** approved engineering baseline for the redesign branch  
**Target branch:** `work/devicescope-unified-backend-redesign`  
**Distribution:** privately distributed, signed Android APK; Google Play publication is not a requirement.  
**Product target:** broad feature parity with publicly advertised mSpy product categories, implemented as DeviceScope-native modules. This is a product-scope comparison, not a claim to reproduce mSpy's proprietary backend, source code, or undocumented behavior.

## 1. Product principles

1. Preserve and upgrade the existing DeviceScope repository; do not replace it with a greenfield mock-up.
2. PostgreSQL is the durable source of truth. Cloudflare Workers are the API/edge layer. Durable Objects are not the primary database.
3. Every device must be visibly paired with an account/owner. Device-side collection must have clear notice, explicit feature consent, revocation, and an accessible unpair action.
4. Private APK distribution does not remove Android permission, foreground-service, platform security, or applicable legal requirements. No hidden installation, persistence, or permission bypass.
5. All sensitive data is tenant-scoped, encrypted in transit and at rest where appropriate, access-audited, minimized, and subject to configurable retention/deletion.
6. UI modules must show capability state accurately: available, permission required, consent required, unsupported by OS, not implemented, or no data. Never display demo data as real telemetry.

## 2. Feature parity matrix

| Product area | DeviceScope target | Collection / implementation boundary |
|---|---|---|
| Overview dashboard | Device status, last sync, alerts, usage summaries, location snapshot, account plan | Real API data only; empty states are explicit |
| Devices | Multi-device enrollment, pairing, rename, status, revoke, unpair, device details | Owner-authorized pairing; per-device tokens protected by Android Keystore |
| Location | Current location, opt-in location history, map, timestamps, accuracy, export, optional geofence alerts | Runtime location permission, clear on-device disclosure, visible foreground service when background collection is active |
| Geofencing | Owner-created safe zones and enter/exit alerts | OS background-location restrictions apply; user can see and revoke access |
| App usage | Installed-app inventory where supported, foreground duration, daily/weekly reports, app categories | Usage Access must be enabled by the device user; no covert app inventory |
| Web activity | Browser activity only through a transparent, user-authorized integration or supported managed-browser configuration | No interception, TLS bypass, credential capture, or covert browser scraping |
| Calls | Call history only where the OS/version and permissions legally expose it and the device user explicitly enables it | No call recording or microphone access; unsupported Android versions show unsupported state |
| SMS | SMS metadata/content only in a separately authorized, legally permitted deployment where Android role/permission requirements are met | Not silently collected; no OTP interception; default build does not request SMS role |
| Social apps | Per-app usage/time summaries and supported app-open/activity signals | No extraction of private chats, passwords, session cookies, or bypass of app sandbox/encryption |
| Media | User-selected media/file backup with clear Android picker consent | No silent gallery scanning or hidden upload |
| Contacts / calendar | Optional user-selected or explicitly permissioned sync | No address-book exfiltration by default; granular consent and deletion |
| Alerts | Geofence, device offline/online, sync failure, permission revoked, unusual usage thresholds, low battery where available | Explainable rules; no covert surveillance triggers |
| Reports | Daily/weekly/monthly summaries, CSV/PDF export, date filters | Export authorization and audit trail |
| Account & security | Registration, login, sessions, password reset/recovery, MFA/passkeys, active-session revocation | Secure password hashing, rate limits, CSRF/origin controls, short-lived access credentials |
| Subscription & licensing | Plans, seat limits, order history, license issue/redeem/expiry | Payment provider integration only after verified provider and secrets; no fake payment success |
| Support | Ticket creation, replies, status, attachment policy | Tenant isolation and audit |
| Admin | RBAC, MFA, user/device/license/ticket management, audit, health metrics | No static shared admin token as the sole production control |

## 3. Explicit exclusions

The product will not implement stealth mode, hidden installation, keylogging, covert screen capture, covert camera or microphone activation, call recording, credential/session theft, private-chat extraction, bypassing Android sandbox or permission prompts, or collection from devices without authorization. These exclusions apply regardless of private APK distribution.

## 4. Delivery architecture

### Backend
- Introduce a versioned API contract and a PostgreSQL-backed application service.
- Move durable users, sessions, recovery credentials, devices, pairing codes, consents, telemetry, alerts, subscriptions, orders, and audit records into relational storage.
- Enforce tenant ownership in every query and mutation; use database constraints and idempotency keys for device sync.
- Keep Cloudflare Worker handlers thin and validate all inputs at the boundary.
- Treat the current global Durable Object JSON store as a legacy compatibility source during a separately tested migration; do not remove it until parity, reconciliation, rollback, and backup checks pass.

### Android
- Keep device identity and tokens in Android Keystore.
- Add feature-by-feature consent screens and a persistent notification for active background location collection.
- Use WorkManager with bounded retries, exponential backoff, idempotent batches, and explicit sync status.
- Request permissions only when a user enables the corresponding feature.
- Respect revocation immediately and stop collection/service work.

### Web
- Replace the monolithic page script with modular, typed API clients and feature modules.
- Preserve existing account, recovery, device, order, license, support, emergency, and admin workflows while replacing placeholders with real API states.
- Build responsive Persian-first UI with RTL support and accessible controls.
- Add a capability matrix per device/OS so unsupported features are not misrepresented.

## 5. Required delivery gates

A module is complete only when all applicable gates pass:
1. Database schema and forward migration reviewed; rollback/restore approach documented.
2. API contract, validation, authorization, tenant isolation, and audit behavior tested.
3. Unit and integration tests pass; duplicate/retry/error cases covered.
4. Web empty/loading/error/success states are connected to real endpoints.
5. Android permission/consent/revocation flows are tested on supported OS versions.
6. End-to-end test proves the complete owner-authorized workflow.
7. Security review confirms no sensitive values in logs and no cross-tenant access.
8. Documentation lists supported Android versions, required permissions, limitations, retention, and uninstall/unpair behavior.

## 6. Execution order

- **Phase 0 — Baseline:** freeze API/Android/web contracts, inventory all existing routes and data shapes, establish reproducible local CI.
- **Phase 1 — Data foundation:** complete Prisma schema, migrations, repository/service layer, seed/verify scripts, PostgreSQL integration tests.
- **Phase 2 — Unified API and security:** authentication, sessions, recovery, pairing, device auth, sync, consent, audit, rate limiting, admin RBAC.
- **Phase 3 — Existing workflow parity:** connect account, devices, orders, licenses, support, recovery, and admin UI to the unified API.
- **Phase 4 — mSpy-style modules:** location/geofence, usage, supported web activity, supported call/SMS integrations, selected media, contacts/calendar, alerts, reports.
- **Phase 5 — Android reliability:** consent UX, permissions, sync queue, compatibility matrix, instrumentation and physical-device tests.
- **Phase 6 — Release candidate:** security/privacy review, backup/restore rehearsal, migration dry-run, signed APK, reproducible build, release notes.

## 7. Branch and release controls

All work in this effort remains on `work/devicescope-unified-backend-redesign` or a clearly related feature branch. Do not push to `main`, merge, deploy, alter production secrets, run production migrations, or cut over live data without the user's separate explicit approval. A draft pull request may be used for review; it must not be merged automatically.

## 8. Truthful status reporting

Every status report must distinguish:
- **Planned** — documented, not implemented.
- **Implemented** — code committed to the work branch.
- **Tested** — named automated or device tests passed, with links.
- **Released** — explicitly approved and deployed/signed for distribution.

A green CI run does not prove real-device compatibility or production readiness.
