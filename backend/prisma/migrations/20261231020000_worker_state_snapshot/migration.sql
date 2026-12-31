CREATE TABLE "worker_state_snapshots" (
  "id" TEXT NOT NULL,
  "state" JSONB NOT NULL,
  "checksum" CHAR(64) NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "worker_state_snapshots_pkey" PRIMARY KEY ("id")
);
