ALTER TABLE "users" RENAME COLUMN "email" TO "username";
ALTER INDEX "users_email_key" RENAME TO "users_username_key";
ALTER TABLE "users" ADD COLUMN "recovery_hash" TEXT NOT NULL DEFAULT '';
