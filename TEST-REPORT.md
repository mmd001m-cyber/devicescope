# Test report (build environment, no network)

| command or check | actual result |
|---|---|
| npm install --package-lock-only (in backend) | FAILED, no registry access; no lockfile produced |
| TypeScript transpileModule on 6 src/test files | passed (syntax only, no types) |
| yaml.safe_load on both workflows | passed |
| byte comparison with devicescope-phase2-v4.zip | Phase 2 schema, migrations, scripts, compose identical |
| npm ci, npm run typecheck, npm run build, npm test | NOT RUN |
| db:seed, db:verify, docker compose | NOT RUN here |

Phase 2 success on GitHub was reported by the owner; its log was not reviewed here.

To run (PostgreSQL up, in backend/): npm ci && npx prisma migrate deploy && npm run db:seed && npm run db:seed && npm run db:verify && npm run typecheck && npm run build && npm test
