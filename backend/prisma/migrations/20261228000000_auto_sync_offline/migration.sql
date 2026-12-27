ALTER TABLE "user_settings" DROP COLUMN "sync_paused", ALTER COLUMN "sync_interval_min" SET DEFAULT 60;
UPDATE "user_settings" SET "sync_interval_min" = 60 WHERE "sync_interval_min" = 240;
ALTER TABLE "app_usage" ADD COLUMN "offline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "locations" ADD COLUMN "offline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "activity_events" ADD COLUMN "offline" BOOLEAN NOT NULL DEFAULT false;
