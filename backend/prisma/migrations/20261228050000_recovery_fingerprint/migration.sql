-- A deterministic SHA-256 fingerprint enforces global recovery-code uniqueness.
-- The original recovery phrase remains protected by the existing salted scrypt hash.
ALTER TABLE "users" ADD COLUMN "recovery_fingerprint" TEXT;
CREATE UNIQUE INDEX "users_recovery_fingerprint_key" ON "users"("recovery_fingerprint");

-- Keep every fingerprint ever issued, even after a code is rotated or an account is removed.
-- This makes "never issue the same recovery code twice" a durable database invariant.
CREATE TABLE "recovery_code_fingerprints" (
  "fingerprint" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "recovery_code_fingerprints_pkey" PRIMARY KEY ("fingerprint")
);
INSERT INTO "recovery_code_fingerprints" ("fingerprint")
SELECT "recovery_fingerprint" FROM "users"
WHERE "recovery_fingerprint" IS NOT NULL
ON CONFLICT ("fingerprint") DO NOTHING;
