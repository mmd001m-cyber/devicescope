# Current API and Client Contract — Baseline Snapshot

**Snapshot ref:** `d555830c86ae5969fe8c0f338ab17171cdf5d7ea` (scope commit; source files unchanged)  
**Purpose:** record the actual deployed-shape contract before replacing storage or reorganizing routes. This is an inventory, not a statement that all endpoints are production-ready.

## Common transport behavior

- API prefix: `/api/v1`.
- JSON success envelope: `{ "data": ... }`.
- Error body: `{ "message": "..." }`.
- Non-GET browser/API requests are rejected unless header `X-Requested-With: devicescope` is present.
- Browser authentication uses a Secure, HttpOnly, SameSite=Strict cookie named `ds_session`.
- Agent authentication uses `Authorization: Bearer <64-hex-token>`.
- Current API is a Cloudflare Worker backed by a single named Durable Object state store. This is the legacy implementation and must be treated as a migration source, not the destination architecture.
- Current Android build constant points at the staging Worker URL. This must become environment/build-variant configuration before any release artifact is produced.

## Current route inventory

| Method | Route | Current purpose | Authentication |
|---|---|---|---|
| GET | `/health` | API and User Manager health | Public |
| POST | `/auth/register` | Create account and issue recovery credential | Public, rate limited |
| POST | `/auth/login` | Create browser session | Public, rate limited |
| GET | `/auth/me` | Current account | Browser session |
| POST | `/auth/recover` | Recovery credential rotation and password reset | Recovery proof, rate limited |
| POST | `/auth/logout` | Revoke current session | Browser session if present |
| POST | `/auth/logout-all` | Revoke all account sessions | Browser session |
| GET | `/devices` | List owned devices and connection state | Browser session |
| POST | `/devices/pairing-code` | Issue short-lived pairing code | Browser session |
| POST | `/pairing` | Pair Android agent and issue device token | One-time pairing code |
| GET | `/devices/:id/permissions` | View recorded device permissions/consents | Browser session + ownership |
| GET | `/devices/:id/sync-status` | Recent sync status | Browser session + ownership |
| GET | `/devices/:id/usage-report` | App usage report | Browser session + ownership |
| GET | `/devices/:id/emergency-report` | Emergency/location report | Browser session + ownership |
| POST | `/devices/:id/emergency` | Request emergency mode | Browser session + ownership |
| POST | `/devices/:id/emergency/stop` | Stop emergency mode | Browser session + ownership |
| POST | `/orders` | Create order | Browser session |
| GET | `/orders` | List own orders | Browser session |
| POST | `/orders/:id/payment-reference` | Submit payment reference | Browser session + ownership |
| GET | `/licenses` | List own licenses | Browser session |
| POST | `/licenses/redeem` | Redeem license | Browser session |
| POST | `/support/tickets` | Create support ticket | Browser session |
| GET | `/support/tickets` | List own tickets | Browser session |
| GET | `/admin/orders` | List orders for admin review | Admin token (legacy) |
| POST | `/admin/orders/:id/quote` | Set order quote | Admin token (legacy) |
| POST | `/admin/orders/:id/approve` | Approve order / issue license | Admin token (legacy) |
| POST | `/admin/orders/:id/reject` | Reject order | Admin token (legacy) |
| GET | `/admin/support/tickets` | List support tickets | Admin token (legacy) |
| POST | `/admin/support/tickets/:id/reply` | Reply to support ticket | Admin token (legacy) |
| POST | `/agent/unpair` | Revoke paired device | Agent bearer token |
| GET | `/agent/commands` | Poll owner-authorized commands | Agent bearer token |
| POST | `/agent/commands/ack` | Acknowledge command receipt | Agent bearer token |
| GET | `/agent/settings` | Read feature/sync settings | Agent bearer token |
| POST | `/agent/consent` | Record grant/revocation | Agent bearer token |
| POST | `/agent/sos-test` | Submit SOS test event | Agent bearer token |
| POST | `/agent/sync` | Upload idempotent telemetry batch | Agent bearer token |

Dynamic route details and response fields are implemented in `cloudflare/safefam-api/src/index.ts`; update this contract alongside every route change.

## Existing Android client contract

- Pairing: `POST /pairing` with `code`, `name`, `model`, `androidVersion`; response supplies device identity and bearer token.
- Device token is stored via `SecureStore`; do not move it to plain preferences or logs.
- Agent sync currently uploads app-usage events and location batches through `/agent/sync`.
- Consent updates use `feature`, `granted`, `noticeVersion`, and `source: "on_device"`.
- Agent polls `/agent/commands`, acknowledges command receipt separately, and honors unpair by clearing local credentials and stopping service/work.
- WorkManager retries exceptions; future sync work must preserve batch IDs and client event IDs across retries.

## Known gaps and migration risks

1. Runtime user/device/order/telemetry state is still held in Durable Object JSON, while Prisma defines PostgreSQL models but no complete runtime data-access service is wired into the Worker.
2. User Manager remains a separate Worker/DO dependency for recovery credential lifecycle.
3. Admin authorization is a configured shared token, not production RBAC/MFA.
4. API and Android client are coupled to the current field names and response envelopes; any schema move must preserve a compatibility adapter until both clients are migrated.
5. Browser code is a monolithic script and must be split only after endpoint contracts and tests are frozen.
6. Existing Prisma schema includes call-log and other data structures that do not mean the Android client currently collects those categories.

## Compatibility rules for the migration

- Do not change a route's meaning or response shape without a contract test and coordinated web/Android update.
- Every device route must verify both authenticated principal and device ownership; never trust a device ID supplied by the caller alone.
- Every telemetry write must be idempotent by device + client event ID and scoped to the authenticated device.
- Consent withdrawal must stop collection locally and be persisted server-side; retries must not reactivate a withdrawn feature.
- Do not migrate demo/test telemetry into production user accounts.
- Keep the legacy Worker available for controlled rollback until reconciliation and backup restore have been exercised.
