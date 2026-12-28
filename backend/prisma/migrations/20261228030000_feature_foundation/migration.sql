ALTER TABLE "user_settings"
  ADD COLUMN "screen_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "microphone_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "camera_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "files_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "gallery_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sms_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "contacts_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "device_info_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "app_inventory_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "notifications_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "device_management_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "device_feature_records" (
  "id" UUID NOT NULL,
  "device_id" UUID NOT NULL,
  "client_event_id" UUID NOT NULL,
  "feature" TEXT NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL,
  "offline" BOOLEAN NOT NULL DEFAULT false,
  "metadata" JSONB NOT NULL,
  CONSTRAINT "device_feature_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "device_feature_records_device_id_client_event_id_key"
  ON "device_feature_records"("device_id", "client_event_id");
CREATE INDEX "device_feature_records_device_id_feature_occurred_at_idx"
  ON "device_feature_records"("device_id", "feature", "occurred_at" DESC);
ALTER TABLE "device_feature_records" ADD CONSTRAINT "device_feature_records_device_id_fkey"
  FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
