-- Phase 6: device enrollment codes and consent-based sharing sessions.

-- CreateEnum
CREATE TYPE "SessionEndReason" AS ENUM ('OWNER_STOPPED', 'VIEWER_LEFT', 'DECLINED', 'EXPIRED', 'INVITATION_EXPIRED', 'DEVICE_REVOKED');

-- AlterTable
ALTER TABLE "registered_devices" ADD COLUMN     "enrolledAt" TIMESTAMPTZ(3),
ADD COLUMN     "enrollmentAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "enrollmentCodeExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "enrollmentCodeHash" TEXT;

-- AlterTable (inviteExpiresAt is backfilled before it becomes NOT NULL)
ALTER TABLE "tracking_sessions" ADD COLUMN     "endReason" "SessionEndReason",
ADD COLUMN     "endedAt" TIMESTAMPTZ(3),
ADD COLUMN     "grantedAt" TIMESTAMPTZ(3),
ADD COLUMN     "inviteExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "inviteeEmail" TEXT;

UPDATE "tracking_sessions"
  SET "inviteExpiresAt" = LEAST("createdAt" + INTERVAL '15 minutes', "expiresAt")
  WHERE "inviteExpiresAt" IS NULL;

ALTER TABLE "tracking_sessions" ALTER COLUMN "inviteExpiresAt" SET NOT NULL;

-- Constraints Prisma cannot express.
ALTER TABLE "registered_devices" ADD CONSTRAINT "registered_devices_label_chk"
  CHECK (length(btrim("label")) BETWEEN 1 AND 40);
ALTER TABLE "registered_devices" ADD CONSTRAINT "registered_devices_attempts_chk"
  CHECK ("enrollmentAttempts" >= 0);
-- A pending code always has an expiry.
ALTER TABLE "registered_devices" ADD CONSTRAINT "registered_devices_code_expiry_chk"
  CHECK ("enrollmentCodeHash" IS NULL OR "enrollmentCodeExpiresAt" IS NOT NULL);

ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_invite_expiry_chk"
  CHECK ("inviteExpiresAt" > "createdAt" AND "inviteExpiresAt" <= "expiresAt");
ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_invitee_email_chk"
  CHECK ("inviteeEmail" IS NULL OR ("inviteeEmail" = lower(btrim("inviteeEmail")) AND length("inviteeEmail") BETWEEN 3 AND 254));
-- An ended session records when and why; an open one records neither.
ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_end_chk"
  CHECK (
    ("status" IN ('PENDING', 'ACTIVE') AND "endedAt" IS NULL AND "endReason" IS NULL)
    OR ("status" IN ('REVOKED', 'EXPIRED') AND "endedAt" IS NOT NULL AND "endReason" IS NOT NULL)
  );
-- Only a granted session can be active.
ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_active_granted_chk"
  CHECK ("status" <> 'ACTIVE' OR "grantedAt" IS NOT NULL);
