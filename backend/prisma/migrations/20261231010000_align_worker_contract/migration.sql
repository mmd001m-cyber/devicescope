-- Bring the normalized PostgreSQL model into parity with the current Cloudflare Worker contract.
-- Existing email-only test accounts receive non-login legacy usernames and must be reset
-- before any production cutover; this migration never enables those accounts for sign-in.

ALTER TABLE "users"
  ALTER COLUMN "email" DROP NOT NULL,
  ADD COLUMN "username" TEXT,
  ADD COLUMN "password_salt" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "demo_used_at" TIMESTAMPTZ(3),
  ADD COLUMN "password_reset_required" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users"
SET "username" = 'legacy_' || substr(replace("id"::text, '-', ''), 1, 20),
    "password_reset_required" = true
WHERE "username" IS NULL;

ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "password_salt" DROP DEFAULT;
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

ALTER TABLE "pairing_codes"
  ADD COLUMN "demo" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "devices"
  ADD COLUMN "owner" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "demo" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "license_id" UUID,
  ADD COLUMN "demo_started_at" TIMESTAMPTZ(3),
  ADD COLUMN "demo_ends_at" TIMESTAMPTZ(3),
  ADD COLUMN "emergency_mode" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emergency_requested_at" TIMESTAMPTZ(3),
  ADD COLUMN "emergency_command_id" UUID,
  ADD COLUMN "emergency_acknowledged_at" TIMESTAMPTZ(3),
  ADD COLUMN "consents" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "records" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "seen_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "batches" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "sync_history" JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE "orders" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "username" TEXT NOT NULL,
  "plan_id" TEXT NOT NULL,
  "seats" INTEGER NOT NULL,
  "term_days" INTEGER NOT NULL,
  "amount_minor" BIGINT,
  "currency" TEXT,
  "status" TEXT NOT NULL,
  "payment_reference" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "licenses" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "plan_id" TEXT NOT NULL,
  "seats" INTEGER NOT NULL,
  "term_days" INTEGER NOT NULL,
  "issued_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "redeemed_at" TIMESTAMPTZ(3),
  "redeemed_by_user_id" UUID,
  CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_tickets" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "username" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "reply" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recovery_operations" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "username" TEXT NOT NULL,
  "password_fingerprint" TEXT NOT NULL,
  "recovery_code_fingerprint" TEXT NOT NULL,
  "recovery_codes" JSONB NOT NULL,
  "status" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "recovery_operations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "rate_limit_buckets" (
  "key" TEXT NOT NULL,
  "user_id" UUID,
  "timestamps" JSONB NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key")
);

CREATE UNIQUE INDEX "licenses_order_id_key" ON "licenses"("order_id");
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at" DESC);
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at");
CREATE INDEX "licenses_user_id_expires_at_idx" ON "licenses"("user_id", "expires_at");
CREATE INDEX "licenses_redeemed_by_user_id_idx" ON "licenses"("redeemed_by_user_id");
CREATE INDEX "support_tickets_user_id_created_at_idx" ON "support_tickets"("user_id", "created_at" DESC);
CREATE INDEX "support_tickets_status_updated_at_idx" ON "support_tickets"("status", "updated_at");
CREATE INDEX "recovery_operations_user_id_created_at_idx" ON "recovery_operations"("user_id", "created_at");
CREATE INDEX "recovery_operations_status_created_at_idx" ON "recovery_operations"("status", "created_at");
CREATE INDEX "rate_limit_buckets_user_id_idx" ON "rate_limit_buckets"("user_id");
CREATE INDEX "rate_limit_buckets_updated_at_idx" ON "rate_limit_buckets"("updated_at");
CREATE INDEX "devices_license_id_idx" ON "devices"("license_id");

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "licenses"
  ADD CONSTRAINT "licenses_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "licenses_redeemed_by_user_id_fkey"
  FOREIGN KEY ("redeemed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "licenses_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "devices"
  ADD CONSTRAINT "devices_license_id_fkey"
  FOREIGN KEY ("license_id") REFERENCES "licenses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "support_tickets"
  ADD CONSTRAINT "support_tickets_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "recovery_operations"
  ADD CONSTRAINT "recovery_operations_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "rate_limit_buckets"
  ADD CONSTRAINT "rate_limit_buckets_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill the denormalized owner label from the owning account where possible.
UPDATE "devices" AS d
SET "owner" = u."username"
FROM "users" AS u
WHERE d."user_id" = u."id" AND d."owner" = '';

ALTER TABLE "devices" ALTER COLUMN "owner" DROP DEFAULT;
