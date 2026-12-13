-- Phase 8: fraud intelligence (reports, moderation, disputes, notifications).
-- Existing rows are kept: references are backfilled, disputes move to a dispute-report
-- link table, and lifecycle timestamps are filled from updatedAt.

-- ---------------------------------------------------------------- fraud_reports
ALTER TABLE "fraud_reports"
  ADD COLUMN "reference" TEXT,
  ADD COLUMN "regionCode" TEXT,
  ADD COLUMN "redactedNumberCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "correctedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reviewedAt" TIMESTAMPTZ(3),
  ADD COLUMN "reReviewRequestedAt" TIMESTAMPTZ(3),
  ADD COLUMN "withdrawnAt" TIMESTAMPTZ(3),
  ADD COLUMN "setAsideAt" TIMESTAMPTZ(3),
  ALTER COLUMN "description" DROP NOT NULL;

UPDATE "fraud_reports"
SET "reference" = 'RPT-' || upper(substr(md5("id"::text), 1, 4)) || '-' || upper(substr(md5("id"::text), 5, 2));

UPDATE "fraud_reports" SET "category" = 'OTHER'
WHERE "category" NOT IN ('MOBILE_MONEY', 'IMPERSONATION', 'FAKE_PRIZE', 'INVESTMENT', 'PHISHING', 'OTHER');

UPDATE "fraud_reports" SET "reviewedAt" = "updatedAt"
WHERE "status" IN ('APPROVED', 'REJECTED') AND "reviewedAt" IS NULL;

UPDATE "fraud_reports" SET "withdrawnAt" = "updatedAt", "description" = NULL
WHERE "status" = 'WITHDRAWN';

ALTER TABLE "fraud_reports" ALTER COLUMN "reference" SET NOT NULL;
CREATE UNIQUE INDEX "fraud_reports_reference_key" ON "fraud_reports"("reference");

ALTER TABLE "fraud_reports" ADD CONSTRAINT "fraud_reports_category_chk"
  CHECK ("category" IN ('MOBILE_MONEY', 'IMPERSONATION', 'FAKE_PRIZE', 'INVESTMENT', 'PHISHING', 'OTHER'));
ALTER TABLE "fraud_reports" ADD CONSTRAINT "fraud_reports_region_chk"
  CHECK ("regionCode" IS NULL OR "regionCode" IN (
    'GH-AA', 'GH-AF', 'GH-AH', 'GH-BE', 'GH-BO', 'GH-CP', 'GH-EP', 'GH-NE',
    'GH-NP', 'GH-OT', 'GH-SV', 'GH-TV', 'GH-UE', 'GH-UW', 'GH-WN', 'GH-WP'));
-- 1,000 characters typed; removed numbers are replaced by a fixed marker, so allow headroom.
ALTER TABLE "fraud_reports" ADD CONSTRAINT "fraud_reports_description_chk"
  CHECK ("description" IS NULL OR char_length("description") BETWEEN 1 AND 1500);
ALTER TABLE "fraud_reports" ADD CONSTRAINT "fraud_reports_redacted_chk"
  CHECK ("redactedNumberCount" >= 0);
ALTER TABLE "fraud_reports" ADD CONSTRAINT "fraud_reports_lifecycle_chk"
  CHECK (
    ("status" = 'WITHDRAWN') = ("withdrawnAt" IS NOT NULL)
    AND ("status" <> 'WITHDRAWN' OR "description" IS NULL)
    AND ("status" NOT IN ('PENDING', 'APPROVED') OR "description" IS NOT NULL)
    AND ("status" NOT IN ('APPROVED', 'REJECTED') OR "reviewedAt" IS NOT NULL)
  );
-- One pending report per number per reporter (approved screen 15).
CREATE UNIQUE INDEX "fraud_reports_one_pending_per_number"
  ON "fraud_reports"("reporterId", "numberKey")
  WHERE "status" = 'PENDING' AND "reporterId" IS NOT NULL;

-- ---------------------------------------------------------------- report_reviews
ALTER TABLE "report_reviews" ADD CONSTRAINT "report_reviews_reason_chk"
  CHECK (char_length("reason") BETWEEN 1 AND 500);

-- ---------------------------------------------------------------- report_disputes
CREATE TABLE "report_dispute_items" (
    "disputeId" UUID NOT NULL,
    "reportId" UUID NOT NULL,

    CONSTRAINT "report_dispute_items_pkey" PRIMARY KEY ("disputeId","reportId")
);
CREATE INDEX "report_dispute_items_reportId_idx" ON "report_dispute_items"("reportId");

ALTER TABLE "report_disputes"
  ADD COLUMN "reference" TEXT,
  ADD COLUMN "numberKey" TEXT,
  ADD COLUMN "maskedNumber" TEXT,
  ADD COLUMN "moderatorId" UUID,
  ADD COLUMN "decisionReason" TEXT;

UPDATE "report_disputes" d
SET "reference" = 'DSP-' || upper(substr(md5(d."id"::text), 1, 4)) || '-' || upper(substr(md5(d."id"::text), 5, 2)),
    "numberKey" = r."numberKey",
    "maskedNumber" = r."maskedNumber"
FROM "fraud_reports" r
WHERE r."id" = d."reportId";

UPDATE "report_disputes"
SET "resolvedAt" = COALESCE("resolvedAt", "updatedAt"),
    "decisionReason" = COALESCE("decisionReason", 'Decided before decision reasons were recorded.')
WHERE "status" <> 'OPEN';

INSERT INTO "report_dispute_items" ("disputeId", "reportId")
SELECT "id", "reportId" FROM "report_disputes";

ALTER TABLE "report_disputes" DROP CONSTRAINT "report_disputes_reportId_fkey";
DROP INDEX "report_disputes_reportId_idx";
ALTER TABLE "report_disputes" DROP COLUMN "reportId";

ALTER TABLE "report_disputes"
  ALTER COLUMN "reference" SET NOT NULL,
  ALTER COLUMN "numberKey" SET NOT NULL,
  ALTER COLUMN "maskedNumber" SET NOT NULL;

CREATE UNIQUE INDEX "report_disputes_reference_key" ON "report_disputes"("reference");
CREATE INDEX "report_disputes_numberKey_status_idx" ON "report_disputes"("numberKey", "status");
-- One open dispute per number per requester.
CREATE UNIQUE INDEX "report_disputes_one_open_per_number"
  ON "report_disputes"("requesterId", "numberKey")
  WHERE "status" = 'OPEN' AND "requesterId" IS NOT NULL;

ALTER TABLE "report_disputes" ADD CONSTRAINT "report_disputes_reason_chk"
  CHECK (char_length("reason") BETWEEN 1 AND 1500);
ALTER TABLE "report_disputes" ADD CONSTRAINT "report_disputes_decision_reason_chk"
  CHECK ("decisionReason" IS NULL OR char_length("decisionReason") BETWEEN 1 AND 500);
ALTER TABLE "report_disputes" ADD CONSTRAINT "report_disputes_resolution_chk"
  CHECK (
    ("status" = 'OPEN') = ("resolvedAt" IS NULL)
    AND ("status" = 'OPEN') = ("decisionReason" IS NULL)
  );

ALTER TABLE "report_disputes" ADD CONSTRAINT "report_disputes_moderatorId_fkey"
  FOREIGN KEY ("moderatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "report_dispute_items" ADD CONSTRAINT "report_dispute_items_disputeId_fkey"
  FOREIGN KEY ("disputeId") REFERENCES "report_disputes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "report_dispute_items" ADD CONSTRAINT "report_dispute_items_reportId_fkey"
  FOREIGN KEY ("reportId") REFERENCES "fraud_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------- lookup_history
ALTER TABLE "lookup_history"
  ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'LOOKUP',
  ADD COLUMN "reportLabel" TEXT;
ALTER TABLE "lookup_history" ADD CONSTRAINT "lookup_history_kind_chk"
  CHECK ("kind" IN ('LOOKUP', 'SCAM_CHECK'));
ALTER TABLE "lookup_history" ADD CONSTRAINT "lookup_history_report_label_chk"
  CHECK ("reportLabel" IS NULL OR "reportLabel" IN
    ('NO_REPORTS', 'LIMITED_REPORTS', 'MULTIPLE_MODERATED_REPORTS', 'UNAVAILABLE'));

-- ---------------------------------------------------------------- notifications
CREATE INDEX "notifications_createdAt_idx" ON "notifications"("createdAt");
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_type_chk"
  CHECK ("type" IN ('REPORT_REVIEWED', 'DISPUTE_REVIEWED', 'SHARE_INVITATION',
                    'SHARE_ENDED', 'SHARE_DECLINED', 'NEW_SIGN_IN')) NOT VALID;
