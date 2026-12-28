-- Encrypt each immutable ordered recovery pair at rest. Keys are supplied outside the database.
ALTER TABLE "users"
  ADD COLUMN "recovery_ciphertext" BYTEA,
  ADD COLUMN "recovery_nonce" BYTEA,
  ADD COLUMN "recovery_auth_tag" BYTEA,
  ADD COLUMN "recovery_key_version" INTEGER;

-- Existing accounts created before this migration have only a one-way verifier.
-- They remain usable for login/recovery but cannot be restored from encrypted storage
-- until the owner completes a verified credential re-enrollment flow.
