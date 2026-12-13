-- Phase 7: device recovery (platform label, kept-point time, lost-device incidents).

-- AlterTable
ALTER TABLE "registered_devices" ADD COLUMN     "lastKeptPointAt" TIMESTAMPTZ(3),
ADD COLUMN     "platformLabel" TEXT;

-- AlterTable
ALTER TABLE "lost_device_reports" ADD COLUMN     "resolutionNote" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMPTZ(3);

-- Existing resolved incidents (none expected) get a resolution time.
UPDATE "lost_device_reports" SET "resolvedAt" = "updatedAt"
  WHERE "status" = 'RESOLVED' AND "resolvedAt" IS NULL;

-- Constraints Prisma cannot express.
ALTER TABLE "registered_devices" ADD CONSTRAINT "registered_devices_platform_label_chk"
  CHECK ("platformLabel" IS NULL OR length("platformLabel") BETWEEN 1 AND 40);

ALTER TABLE "lost_device_reports" ADD CONSTRAINT "lost_device_reports_notes_chk"
  CHECK ("notes" IS NULL OR length("notes") BETWEEN 1 AND 1000);
ALTER TABLE "lost_device_reports" ADD CONSTRAINT "lost_device_reports_resolution_note_chk"
  CHECK ("resolutionNote" IS NULL OR length("resolutionNote") BETWEEN 1 AND 200);
-- A resolved incident records when; an open one has no resolution.
ALTER TABLE "lost_device_reports" ADD CONSTRAINT "lost_device_reports_resolution_chk"
  CHECK (
    ("status" = 'RESOLVED' AND "resolvedAt" IS NOT NULL)
    OR ("status" = 'OPEN' AND "resolvedAt" IS NULL AND "resolutionNote" IS NULL)
  );

-- At most one open incident per device.
CREATE UNIQUE INDEX "lost_device_reports_one_open_per_device"
  ON "lost_device_reports"("deviceId") WHERE "status" = 'OPEN';
