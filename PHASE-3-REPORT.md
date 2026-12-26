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
