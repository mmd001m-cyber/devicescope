CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "refresh_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "ip" INET,
    "user_agent" TEXT,
    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pairing_codes" (
    "code_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    CONSTRAINT "pairing_codes_pkey" PRIMARY KEY ("code_hash")
);

CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "android_version" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "last_seen_at" TIMESTAMPTZ(3),
    "last_sync_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "apps" (
    "device_id" UUID NOT NULL,
    "package_name" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "icon" BYTEA,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "apps_pkey" PRIMARY KEY ("device_id", "package_name")
);

CREATE TABLE "app_usage" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "package_name" TEXT NOT NULL,
    "usage_date" DATE NOT NULL,
    "timezone" TEXT NOT NULL,
    "foreground_ms" BIGINT NOT NULL,
    "last_used_at" TIMESTAMPTZ(3),
    CONSTRAINT "app_usage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "client_event_id" UUID NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracy_m" REAL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "call_logs" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "client_event_id" UUID NOT NULL,
    "number_encrypted" BYTEA NOT NULL,
    "call_type" SMALLINT NOT NULL,
    "duration_s" INTEGER NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "call_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "activity_events" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "client_event_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "activity_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sync_logs" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "accepted" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "pending" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "finished_at" TIMESTAMPTZ(3),
    CONSTRAINT "sync_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_permissions" (
    "device_id" UUID NOT NULL,
    "permission" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT false,
    "enabled_by_owner" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "user_permissions_pkey" PRIMARY KEY ("device_id", "permission")
);

CREATE TABLE "user_settings" (
    "device_id" UUID NOT NULL,
    "sync_interval_min" INTEGER NOT NULL DEFAULT 240,
    "location_interval_min" INTEGER NOT NULL DEFAULT 15,
    "location_enabled" BOOLEAN NOT NULL DEFAULT false,
    "call_log_enabled" BOOLEAN NOT NULL DEFAULT false,
    "sync_paused" BOOLEAN NOT NULL DEFAULT false,
    "retention_days" INTEGER NOT NULL DEFAULT 30,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("device_id")
);

CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" UUID,
    "action" TEXT NOT NULL,
    "ip" INET,
    "meta" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "feature" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "notice_version" TEXT NOT NULL,
    "decided_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE UNIQUE INDEX "sessions_refresh_hash_key" ON "sessions"("refresh_hash");

CREATE UNIQUE INDEX "devices_token_hash_key" ON "devices"("token_hash");

CREATE UNIQUE INDEX "app_usage_device_id_package_name_usage_date_key" ON "app_usage"("device_id", "package_name", "usage_date");

CREATE UNIQUE INDEX "locations_device_id_client_event_id_key" ON "locations"("device_id", "client_event_id");

CREATE UNIQUE INDEX "call_logs_device_id_client_event_id_key" ON "call_logs"("device_id", "client_event_id");

CREATE UNIQUE INDEX "activity_events_device_id_client_event_id_key" ON "activity_events"("device_id", "client_event_id");

CREATE UNIQUE INDEX "sync_logs_device_id_batch_id_key" ON "sync_logs"("device_id", "batch_id");

CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

CREATE INDEX "pairing_codes_user_id_idx" ON "pairing_codes"("user_id");

CREATE INDEX "devices_user_id_idx" ON "devices"("user_id");

CREATE INDEX "app_usage_device_id_usage_date_idx" ON "app_usage"("device_id", "usage_date");

CREATE INDEX "locations_device_id_recorded_at_idx" ON "locations"("device_id", "recorded_at" DESC);

CREATE INDEX "call_logs_device_id_occurred_at_idx" ON "call_logs"("device_id", "occurred_at" DESC);

CREATE INDEX "activity_events_device_id_occurred_at_idx" ON "activity_events"("device_id", "occurred_at" DESC);

CREATE INDEX "activity_events_device_id_type_occurred_at_idx" ON "activity_events"("device_id", "type", "occurred_at");

CREATE INDEX "sync_logs_device_id_started_at_idx" ON "sync_logs"("device_id", "started_at" DESC);

CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at" DESC);

CREATE INDEX "consent_records_device_id_feature_decided_at_idx" ON "consent_records"("device_id", "feature", "decided_at");

ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pairing_codes" ADD CONSTRAINT "pairing_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "apps" ADD CONSTRAINT "apps_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "app_usage" ADD CONSTRAINT "app_usage_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "locations" ADD CONSTRAINT "locations_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "call_logs" ADD CONSTRAINT "call_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
