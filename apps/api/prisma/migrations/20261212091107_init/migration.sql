-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'MODERATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "TrackingSessionStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ConsentAction" AS ENUM ('GRANT', 'REVOKE');

-- CreateEnum
CREATE TYPE "FraudReportStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('APPROVE', 'REJECT');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'UPHELD', 'DISMISSED');

-- CreateEnum
CREATE TYPE "LostDeviceStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('SUCCESS', 'FAILURE', 'DENIED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "displayName" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "verifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_identities" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "oauth_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "familyId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "network_providers" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "network_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "number_prefixes" (
    "id" UUID NOT NULL,
    "prefix" TEXT NOT NULL,
    "providerId" UUID NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(3) NOT NULL,
    "effectiveTo" TIMESTAMPTZ(3),
    "sourceUrl" TEXT NOT NULL,
    "datasetVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "number_prefixes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lookup_history" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "maskedNumber" TEXT NOT NULL,
    "originalProvider" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lookup_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registered_devices" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "enrollmentCredentialHash" TEXT,
    "lastSeenAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "registered_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracking_sessions" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "status" "TrackingSessionStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "historyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tracking_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_viewers" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "viewerId" UUID NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "session_viewers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "actorId" UUID,
    "action" "ConsentAction" NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location_points" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracyM" DOUBLE PRECISION NOT NULL,
    "capturedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clientEventId" TEXT NOT NULL,

    CONSTRAINT "location_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lost_device_reports" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "status" "LostDeviceStatus" NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lost_device_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fraud_reports" (
    "id" UUID NOT NULL,
    "reporterId" UUID,
    "numberKey" TEXT NOT NULL,
    "maskedNumber" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "FraudReportStatus" NOT NULL DEFAULT 'PENDING',
    "incidentAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fraud_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fraud_evidence" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "privateStorageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "digest" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fraud_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_reviews" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "moderatorId" UUID,
    "decision" "ReviewDecision" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_disputes" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "requesterId" UUID,
    "reason" TEXT NOT NULL,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "report_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "outcome" "AuditOutcome" NOT NULL,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "safePayload" JSONB NOT NULL,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scenarios" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "seed" INTEGER NOT NULL,
    "configuration" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "simulation_scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulated_devices" (
    "id" UUID NOT NULL,
    "scenarioId" UUID NOT NULL,
    "syntheticLabel" TEXT NOT NULL,
    "syntheticCoordinates" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "simulated_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulated_towers" (
    "id" UUID NOT NULL,
    "scenarioId" UUID NOT NULL,
    "syntheticLabel" TEXT NOT NULL,
    "syntheticCoordinates" JSONB NOT NULL,
    "coverageRadius" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "simulated_towers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "oauth_identities_userId_idx" ON "oauth_identities"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_identities_provider_subject_key" ON "oauth_identities"("provider", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_sessions_tokenHash_key" ON "refresh_sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_sessions_userId_idx" ON "refresh_sessions"("userId");

-- CreateIndex
CREATE INDEX "refresh_sessions_familyId_idx" ON "refresh_sessions"("familyId");

-- CreateIndex
CREATE INDEX "refresh_sessions_expiresAt_idx" ON "refresh_sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "network_providers_code_key" ON "network_providers"("code");

-- CreateIndex
CREATE INDEX "number_prefixes_providerId_idx" ON "number_prefixes"("providerId");

-- CreateIndex
CREATE INDEX "number_prefixes_effectiveFrom_effectiveTo_idx" ON "number_prefixes"("effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "number_prefixes_prefix_effectiveFrom_key" ON "number_prefixes"("prefix", "effectiveFrom");

-- CreateIndex
CREATE INDEX "lookup_history_userId_createdAt_idx" ON "lookup_history"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "lookup_history_createdAt_idx" ON "lookup_history"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "registered_devices_enrollmentCredentialHash_key" ON "registered_devices"("enrollmentCredentialHash");

-- CreateIndex
CREATE INDEX "registered_devices_ownerId_idx" ON "registered_devices"("ownerId");

-- CreateIndex
CREATE INDEX "tracking_sessions_ownerId_idx" ON "tracking_sessions"("ownerId");

-- CreateIndex
CREATE INDEX "tracking_sessions_deviceId_idx" ON "tracking_sessions"("deviceId");

-- CreateIndex
CREATE INDEX "tracking_sessions_status_expiresAt_idx" ON "tracking_sessions"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "session_viewers_viewerId_idx" ON "session_viewers"("viewerId");

-- CreateIndex
CREATE UNIQUE INDEX "session_viewers_sessionId_viewerId_key" ON "session_viewers"("sessionId", "viewerId");

-- CreateIndex
CREATE INDEX "consent_records_sessionId_recordedAt_idx" ON "consent_records"("sessionId", "recordedAt");

-- CreateIndex
CREATE INDEX "consent_records_actorId_idx" ON "consent_records"("actorId");

-- CreateIndex
CREATE INDEX "location_points_sessionId_capturedAt_idx" ON "location_points"("sessionId", "capturedAt");

-- CreateIndex
CREATE INDEX "location_points_deviceId_idx" ON "location_points"("deviceId");

-- CreateIndex
CREATE INDEX "location_points_receivedAt_idx" ON "location_points"("receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "location_points_sessionId_clientEventId_key" ON "location_points"("sessionId", "clientEventId");

-- CreateIndex
CREATE INDEX "lost_device_reports_ownerId_idx" ON "lost_device_reports"("ownerId");

-- CreateIndex
CREATE INDEX "lost_device_reports_deviceId_idx" ON "lost_device_reports"("deviceId");

-- CreateIndex
CREATE INDEX "fraud_reports_reporterId_idx" ON "fraud_reports"("reporterId");

-- CreateIndex
CREATE INDEX "fraud_reports_numberKey_status_idx" ON "fraud_reports"("numberKey", "status");

-- CreateIndex
CREATE INDEX "fraud_reports_status_createdAt_idx" ON "fraud_reports"("status", "createdAt");

-- CreateIndex
CREATE INDEX "fraud_evidence_reportId_idx" ON "fraud_evidence"("reportId");

-- CreateIndex
CREATE INDEX "report_reviews_reportId_idx" ON "report_reviews"("reportId");

-- CreateIndex
CREATE INDEX "report_reviews_moderatorId_idx" ON "report_reviews"("moderatorId");

-- CreateIndex
CREATE INDEX "report_disputes_reportId_idx" ON "report_disputes"("reportId");

-- CreateIndex
CREATE INDEX "report_disputes_requesterId_idx" ON "report_disputes"("requesterId");

-- CreateIndex
CREATE INDEX "report_disputes_status_createdAt_idx" ON "report_disputes"("status", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_idx" ON "audit_logs"("actorId");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_action_createdAt_idx" ON "audit_logs"("action", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "simulation_scenarios_ownerId_idx" ON "simulation_scenarios"("ownerId");

-- CreateIndex
CREATE INDEX "simulated_devices_scenarioId_idx" ON "simulated_devices"("scenarioId");

-- CreateIndex
CREATE INDEX "simulated_towers_scenarioId_idx" ON "simulated_towers"("scenarioId");

-- AddForeignKey
ALTER TABLE "oauth_identities" ADD CONSTRAINT "oauth_identities_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "number_prefixes" ADD CONSTRAINT "number_prefixes_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "network_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lookup_history" ADD CONSTRAINT "lookup_history_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registered_devices" ADD CONSTRAINT "registered_devices_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "registered_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_viewers" ADD CONSTRAINT "session_viewers_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "tracking_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_viewers" ADD CONSTRAINT "session_viewers_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "tracking_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_points" ADD CONSTRAINT "location_points_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "tracking_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_points" ADD CONSTRAINT "location_points_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "registered_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lost_device_reports" ADD CONSTRAINT "lost_device_reports_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lost_device_reports" ADD CONSTRAINT "lost_device_reports_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "registered_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fraud_reports" ADD CONSTRAINT "fraud_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fraud_evidence" ADD CONSTRAINT "fraud_evidence_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "fraud_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_reviews" ADD CONSTRAINT "report_reviews_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "fraud_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_reviews" ADD CONSTRAINT "report_reviews_moderatorId_fkey" FOREIGN KEY ("moderatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_disputes" ADD CONSTRAINT "report_disputes_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "fraud_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_disputes" ADD CONSTRAINT "report_disputes_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scenarios" ADD CONSTRAINT "simulation_scenarios_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulated_devices" ADD CONSTRAINT "simulated_devices_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "simulation_scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulated_towers" ADD CONSTRAINT "simulated_towers_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "simulation_scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================================
-- Constraints Prisma cannot express (IMPLEMENTATION.md §3). Hand-written; keep in sync.
-- =====================================================================================

-- Identity
ALTER TABLE "users" ADD CONSTRAINT "users_email_normalized_chk"
  CHECK ("email" = lower(btrim("email")) AND length("email") BETWEEN 3 AND 254);
ALTER TABLE "users" ADD CONSTRAINT "users_display_name_chk"
  CHECK (length(btrim("displayName")) BETWEEN 1 AND 80);
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_expiry_chk"
  CHECK ("expiresAt" > "createdAt");

-- Number intelligence
ALTER TABLE "number_prefixes" ADD CONSTRAINT "number_prefixes_prefix_digits_chk"
  CHECK ("prefix" ~ '^[0-9]{1,15}$');
ALTER TABLE "number_prefixes" ADD CONSTRAINT "number_prefixes_effective_range_chk"
  CHECK ("effectiveTo" IS NULL OR "effectiveTo" > "effectiveFrom");

-- Sharing: session expiry must follow creation and stay within the 24 h maximum.
ALTER TABLE "tracking_sessions" ADD CONSTRAINT "tracking_sessions_expiry_chk"
  CHECK ("expiresAt" > "createdAt" AND "expiresAt" <= "createdAt" + INTERVAL '24 hours');

-- Location points: valid coordinates and non-negative accuracy.
ALTER TABLE "location_points" ADD CONSTRAINT "location_points_latitude_chk"
  CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "location_points" ADD CONSTRAINT "location_points_longitude_chk"
  CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "location_points" ADD CONSTRAINT "location_points_accuracy_chk"
  CHECK ("accuracyM" >= 0);
ALTER TABLE "location_points" ADD CONSTRAINT "location_points_client_event_chk"
  CHECK (length("clientEventId") BETWEEN 1 AND 128);

-- Fraud evidence
ALTER TABLE "fraud_evidence" ADD CONSTRAINT "fraud_evidence_size_chk" CHECK ("size" > 0);

-- Synthetic lab
ALTER TABLE "simulated_towers" ADD CONSTRAINT "simulated_towers_radius_chk"
  CHECK ("coverageRadius" > 0);

-- Consent records are append-only. The only permitted UPDATE is pseudonymising the actor
-- (actorId -> NULL via ON DELETE SET NULL when an account is deleted).
CREATE FUNCTION "consent_records_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."sessionId" IS DISTINCT FROM OLD."sessionId"
     OR NEW."action" IS DISTINCT FROM OLD."action"
     OR NEW."policyVersion" IS DISTINCT FROM OLD."policyVersion"
     OR NEW."scope" IS DISTINCT FROM OLD."scope"
     OR NEW."recordedAt" IS DISTINCT FROM OLD."recordedAt"
     OR (NEW."actorId" IS DISTINCT FROM OLD."actorId" AND NEW."actorId" IS NOT NULL) THEN
    RAISE EXCEPTION 'consent_records is append-only' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "consent_records_append_only_trg"
  BEFORE UPDATE ON "consent_records"
  FOR EACH ROW EXECUTE FUNCTION "consent_records_append_only"();
