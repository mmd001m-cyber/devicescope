# Test report, candidate v3
| check | result |
|---|---|
| schemas.test.ts against Zod 3.25.76 (baseline uuid() expression substituted) | 4 passed, 0 failed (executed) |
| schemas.test.ts against zod/v4 bundled in 3.25.76 (NOT 4.6.7) | 4 passed, 0 failed (executed) |
| check-lock.cjs (v2 fixtures) | executed earlier: rejects missing, low, wrong |
| npm registry / package-lock update | FAILED (ENOTFOUND); lockfile is still the old one |
| Zod 4.6.7, Prisma overrides, NestJS startup, migrations, seed, typecheck, build, API tests, npm audit | NOT RUN |
