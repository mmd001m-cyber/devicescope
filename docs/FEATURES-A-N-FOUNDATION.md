# DeviceScope A–N Feature Foundation

This document defines the shared feature contract for the Android client, backend API, database, consent ledger, and modular licensing.

## Capability catalog

| Key | Capability | Android access gate | Safe operating boundary |
|---|---|---|---|
| A | Location | Runtime location permission; foreground service; background location restrictions | Visible, time-bounded collection with immediate stop |
| B | Screen sharing | Android MediaProjection system confirmation for every session | Owner-started session; no silent capture |
| C | Microphone | Runtime microphone permission and permitted foreground service | Direct owner action and persistent indicator; no remote covert activation |
| D | Camera | Runtime camera permission and owner interaction | Camera opened by owner; upload only after explicit confirmation |
| E | Files | Storage Access Framework | Only user-selected files or folders |
| F | Gallery | Android Photo Picker | Only selected media; no hidden gallery scan |
| G | SMS | Restricted role/permission or owner-export flow | No policy bypass or silent message harvesting |
| H | Call log | Eligible restricted role/permission or owner-export flow | No policy bypass |
| I | Contacts | Runtime permission or system contact picker | Only selected/necessary fields |
| J | Device information | Public platform APIs | Non-sensitive, minimum required device metadata |
| K | Installed apps | Scoped package queries or user-granted Usage Access | No unjustified QUERY_ALL_PACKAGES |
| L | Notifications | User-enabled Notification Listener special access | Visible setting, revocable, sensitive content minimized |
| M | Activity reporting | Narrow platform events and explicit consent | Only documented event types |
| N | Device management | Owner-mediated actions; Device Owner only in authorized deployments | Every impactful action confirmed; no covert lock/wipe |

## Backend contracts added

- `GET /api/v1/features/catalog`: public, read-only capability catalog and access requirements.
- `GET /api/v1/agent/features`: authenticated device view of license and owner-enabled state.
- `POST /api/v1/agent/features/records`: accepts bounded metadata-only records; requires active consent, owner-enabled setting, and feature entitlement.
- `GET /api/v1/devices/:id/feature-records`: authenticated owner read endpoint with date filtering and cursor pagination.
- `GET /api/v1/license/me`: authenticated account license and subscription status.
- Consent endpoint now recognizes each A–N capability key.
- Existing location, activity and app-usage sync paths also require an active entitlement.

## Data and privacy rules

The generic feature record table stores only bounded operational metadata. It is not an endpoint for raw SMS bodies, contact books, audio/video, screen images, file contents, passwords, tokens, or arbitrary text. Media and document sharing require dedicated, owner-initiated platform flows and separate review before any content storage is introduced.

Consent is recorded per feature. The server checks consent history and the current owner-enabled setting before accepting feature records. Revocation purges feature metadata in the revoked time window; retention cleanup also includes feature metadata.

## Modular licensing

- `Plan` defines a named commercial plan.
- `PlanFeature` defines enabled features and an optional monthly limit.
- `Subscription` assigns a plan to a user for a bounded period.
- `FeatureEntitlement` is a per-user override; an explicit disabled override wins over a plan grant.
- Entitlements deny by default.

The schema stores monthly limits, but quota accounting, payment provider integration, and administrative plan provisioning are not implemented in this foundation and must be completed before commercial launch.

## Android foundation

The app contains an A–N catalog visible to the device owner. This catalog documents each system access gate and does not claim that the capability is already collecting data. API transport requires HTTPS except local development hosts in Debug builds. Each sensitive module must be implemented as an individually permissioned, owner-started flow with a persistent visible state and a reliable stop/revoke path.

## Verification still required

CI must validate Prisma migrations, TypeScript, backend integration tests, schema tests, dependency audit, and Android compilation. Device testing is still required for each supported Android version, especially MediaProjection, foreground service behavior, permission revocation, Photo Picker/SAF, Notification Listener, Usage Access, and offline/reconnect behavior. CI success is not a substitute for real-device verification or platform-policy review.


## Implementation checkpoint

Foundation changes are isolated on `security/full-feature-foundation`. No release branch or `main` changes are included. CI results will be recorded after the current branch workflows complete.
