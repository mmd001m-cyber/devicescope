-- A deterministic SHA-256 fingerprint enforces global recovery-code uniqueness.
-- The original recovery phrase remains protected by the existing salted scrypt hash.
ALTER TABLE "users" ADD COLUMN "recovery_fingerprint" TEXT;
CREATE UNIQUE INDEX "users_recovery_fingerprint_key" ON "users"("recovery_fingerprint");
