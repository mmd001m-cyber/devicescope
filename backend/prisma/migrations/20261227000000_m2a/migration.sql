ALTER TABLE "devices" ADD COLUMN "token_revoked_at" TIMESTAMPTZ(3);
ALTER TABLE "user_settings"
    ADD COLUMN "app_usage_enabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "activity_enabled" BOOLEAN NOT NULL DEFAULT false;
