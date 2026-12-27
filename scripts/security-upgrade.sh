#!/usr/bin/env bash
# lock: update lockfile and fail on audit findings.
# verify: run full verification on a supported Linux environment.
set -euo pipefail
cd "$(dirname "$0")/../backend"

check() {
  node ../scripts/check-lock.cjs .
}

audit() {
  local rc=0
  npm audit --package-lock-only --json > ../audit-after.json || rc=$?

  node -e '
    const a = require("../audit-after.json");
    if (!a.metadata || !a.metadata.vulnerabilities) {
      console.error("Invalid or incomplete npm audit report");
      process.exit(1);
    }
    console.log("Vulnerabilities:", a.metadata.vulnerabilities);
  '

  if [ "$rc" -ne 0 ]; then
    echo "npm audit failed. See ../audit-after.json"
    return "$rc"
  fi
}

case "${1:-}" in
  lock)
    npm install --package-lock-only --ignore-scripts --no-audit
    check
    audit
    ;;
  verify)
    [ "$(uname -o 2>/dev/null || true)" != Android ] || {
      echo "NOT RUN: Prisma engines are not supported in Android/Termux. Use Linux CI."
      exit 1
    }

    [ -f .env ] || {
      echo "Create backend/.env for a disposable test database"
      exit 1
    }

    check
    npm ci

    [ ! -e prisma.config.ts ] || {
      echo "prisma.config.ts already exists"
      exit 1
    }

    trap 'rm -f prisma.config.ts' EXIT
    printf "import { defineConfig } from 'prisma/config';\nexport default defineConfig({ schema: 'prisma/schema.prisma' });\n" > prisma.config.ts

    DATABASE_URL=postgresql://x:x@127.0.0.1:1/x npx prisma validate --config prisma.config.ts
    rm prisma.config.ts
    trap - EXIT

    npx prisma validate
    npx prisma generate
    npx prisma migrate deploy
    npx prisma migrate status
    npm run db:seed
    npm run db:verify
    npm run typecheck
    npm run build
    npm test
    audit
    ;;
  *)
    echo "usage: $0 lock|verify"
    exit 2
    ;;
esac
