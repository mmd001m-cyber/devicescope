#!/usr/bin/env bash
# Runs every phase 2 check against a real PostgreSQL. Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."
exec > >(tee verify-phase2.log) 2>&1
step() { printf '\n=== %s ===\n' "$1"; }
C=deploy/docker-compose.dev.yml

step "1 compose config"; docker compose -f $C config -q
step "2 postgres up"; docker compose -f $C up -d --wait
docker compose -f $C exec -T db psql -U devicescope -c 'select version();'
cd backend
[ -f .env ] || cp .env.example .env
step "3 install"; npm install --no-audit --no-fund
step "4 schema validate"; npx prisma validate
step "5 migration"
if ! ls prisma/migrations/*/migration.sql >/dev/null 2>&1; then
  mkdir -p prisma/migrations/0_init
  npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/0_init/migration.sql
  echo 'provider = "postgresql"' > prisma/migrations/migration_lock.toml
fi
npx prisma migrate deploy
npx prisma migrate status
npx prisma generate
step "6 seed (twice, must stay idempotent)"; npm run db:seed; npm run db:seed
step "7 db:verify"; npm run db:verify
step "8 typecheck"; npm run typecheck
step "ALL CHECKS PASSED"
