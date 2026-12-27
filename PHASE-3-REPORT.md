# Phase 3 — milestone 1 (backend auth and devices)

Not done yet: frontend, dashboard, usage, location, timeline, reports, settings, Docker image, Nginx.

## Endpoints (prefix /api/v1)
POST auth/register (needs ALLOW_REGISTRATION=true), POST auth/login, GET auth/me, POST auth/logout,
GET devices, GET/PATCH/DELETE devices/:id.
Writes need the header `x-requested-with: devicescope`.

## Corrections
- scrypt N=32768 r=8 p=3, strict hash format check, constant work for unknown users (older M1 hashes are not accepted).
- Rate limit: 20 per IP and 5 logins per email per 15 min, in memory, for one backend container only.
- CSRF header plus strict ALLOWED_ORIGINS for CORS and Origin; expired and revoked sessions purged hourly.
- Atomic ownership on update and delete; Prisma shutdown; safe errors and logs; TRUST_PROXY; HOST 0.0.0.0.

Database: unchanged. Phase 2 schema, migrations, seed, verify, scripts and compose are byte-identical to the phase 2 delivery; all Phase 2 workflow steps remain.

## New files
- .github/workflows/lockfile.yml

## Modified files
- .github/workflows/phase2.yml
- PHASE-3-REPORT.md
- TEST-REPORT.md
- backend/.env.example
- backend/src/app.ts
- backend/src/auth.ts
- backend/src/common.ts
- backend/src/devices.ts
- backend/src/main.ts
- backend/test/api.test.ts
- backend/tsconfig.json

Removed: none

# Milestone 2A
Session auth (writes need x-requested-with): POST devices/pairing-code -> {code, expiresAt} (10 min, single use);
POST devices/:id/revoke-token; GET|PATCH devices/:id/settings (features can only be switched off; retentionDays 1-365; syncIntervalMin 60-1440);
GET devices/:id/sync-status.
No auth: POST pairing {code,name,model,androidVersion} -> {deviceId, token}.
Device auth (Authorization: Bearer token): GET agent/settings; POST agent/consent {feature: appUsage|location|activity, granted, noticeVersion};
POST agent/sync {batchId, usage?, locations?, events?} -> {accepted, duplicates, rejected, replayed}; max 200 per list.
Event types: boot, screen_on, screen_off, permission_changed. Disabled features are not stored (counted as rejected).
Database: additive migration 20261227000000_m2a.
Not in 2A: queries, pagination, deletion, CSV, retention cleanup (retentionDays is stored but not enforced), Android app.
Limits: the server cannot prove consent was given on screen; records queued while consent was off are not filtered by time after re-enabling.

# Milestone 2A corrections
- App usage: one row per device, app, date; the client sends the cumulative daily total. A larger total updates the row (accepted); equal or smaller is a duplicate.
- sync_logs.rejected added (migration 20261227010000_m2a_fixes); a repeated batchId returns the original three counts.
- Usage date must be a real IANA-zone date, not in the future, under 365 days old; 0..90,000,000 ms. An invalid item rejects the whole batch (400).
- Consent windows: location and events are stored only if the feature is on now AND was on at the record's timestamp.
  Daily usage needs consent from the start of that day with no revocation during it, so the day consent is first given is never stored.
- Limits: windows use server receipt time against device timestamps (clock skew matters). If the phone revokes while offline, the server learns late, so the Android app must stop collecting immediately and clear queued data.

## Production requirement: HTTPS
HTTPS is mandatory in production. Bearer tokens, pairing codes and session cookies must never travel over plain HTTP.
Terminate TLS at the reverse proxy, keep the backend port private, do not serve the API on port 80 (a redirect cannot protect a token already sent),
set NODE_ENV=production and TRUST_PROXY. The Android app must refuse http URLs. The backend code does not enforce TLS itself.

# Hardening 1
Added: POST auth/password, POST auth/logout-all, audit entries for login, logout, password change, data views and device settings.
Changed: an invalid record in agent/sync no longer rejects the whole batch with 400; it is counted in `rejected` and listed in `invalid`.
Since milestone 2A, the read APIs, pagination and retention cleanup have been implemented (the "Not in 2A" list above is historical).
No database migration.
