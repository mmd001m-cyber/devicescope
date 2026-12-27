# Test report, Milestone 2A corrections
| command or check | actual result |
|---|---|
| npm ci | FAILED: no network in the build environment |
| TypeScript transpileModule (device, consent-time, agent.test) | passed, syntax only |
| consent-time.ts day-window assertions, run with Node | passed (6 cases) |
| earlier migrations and M1 api.test.ts unchanged since M2A | confirmed by git diff |
| prisma validate, generate, migrate, db:seed, db:verify, typecheck, build, npm test | NOT RUN |

Status: not verified. In backend/, with PostgreSQL running:
npm ci && npx prisma validate && npx prisma generate && npx prisma migrate deploy && npm run db:seed && npm run db:verify && npm run typecheck && npm run build && npm test
