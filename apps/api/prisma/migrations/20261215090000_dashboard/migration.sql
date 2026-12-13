-- Phase 10: account preferences (screen 18) and privacy-safe daily usage counts
-- (screens 05 and 20). Additive only.

-- AlterTable
ALTER TABLE "users"
  ADD COLUMN "historyByDefault" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "saveLookupsByDefault" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "notifyReviews" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notifySharing" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: coarse browser and OS label for the signed-in sessions list (screen 18).
ALTER TABLE "refresh_sessions" ADD COLUMN "platformLabel" TEXT;

-- CreateTable: counts only, never which numbers were checked.
CREATE TABLE "lookup_daily_counts" (
    "userId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "lookups" INTEGER NOT NULL DEFAULT 0,
    "scamChecks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "lookup_daily_counts_pkey" PRIMARY KEY ("userId","day"),
    CONSTRAINT "lookup_daily_counts_counts_check" CHECK ("lookups" >= 0 AND "scamChecks" >= 0)
);

-- CreateIndex
CREATE INDEX "lookup_daily_counts_day_idx" ON "lookup_daily_counts"("day");

-- AddForeignKey
ALTER TABLE "lookup_daily_counts" ADD CONSTRAINT "lookup_daily_counts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
