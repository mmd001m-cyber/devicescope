# Test report, candidate v3
| check | result |
|---|---|
| schemas.test.ts against Zod 3.25.76 (baseline uuid() expression substituted) | 4 passed, 0 failed (executed) |
| schemas.test.ts against zod/v4 bundled in 3.25.76 (NOT 4.6.7) | 4 passed, 0 failed (executed) |
| check-lock.cjs (v2 fixtures) | executed earlier: rejects missing, low, wrong |
| npm registry / package-lock update | FAILED (ENOTFOUND); lockfile is still the old one |
| Zod 4.6.7, Prisma overrides, NestJS startup, migrations, seed, typecheck, build, API tests, npm audit | NOT RUN |

## Updated results, 2026-12-27 (the table above is kept as history)

Commit tested: `859399e`, branch `security/phase3-m2a-v3-ci`, GitHub Actions on Ubuntu 24.04, Node 22, PostgreSQL 16.

| workflow | result | run |
|---|---|---|
| security-verify (lockfile check, npm ci, Prisma config/validate/generate, migrations, seed, db verify, typecheck, build, pure tests, integration tests, npm audit) | success | https://github.com/mmd001m-cyber/devicescope/actions/runs/52160114295 |
| phase2-verify (includes compose check, seed twice, typecheck, build, API tests) | success | https://github.com/mmd001m-cyber/devicescope/actions/runs/52160114162 |

Earlier local run on Termux (Android ARM64), as recorded in the handover document: `npm test` 16 tests, 4 passed, 12 failed (mainly an incompatible Prisma engine; a SessionCleanup error was also seen). These failures did not occur in the CI runs above.

Not covered by these runs: manual security review, Android app, web dashboard, deployment.
