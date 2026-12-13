import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Role } from '@tracegh/constants';
import type {
  DisputeDto,
  FraudReportDto,
  NotificationDto,
  RegionAggregatesDto,
  ScamCheckResultDto,
} from '@tracegh/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { numberKey } from '../src/numbers/report-signal.service.js';
import { ReportsCleanupService } from '../src/reports/reports-cleanup.service.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';

// Synthetic numbers and text only; no real personal numbers or reports.
const HMAC_KEY = 'test-only-number-hmac-key-fraud-0123456789abcdef';
const DAY = 24 * 60 * 60_000;
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const DESCRIPTION = 'They said I had received money by mistake and asked for my PIN to reverse it.';

interface Account {
  client: TestClient;
  id: string;
  email: string;
}

let numberCounter = 0;
/** A fresh synthetic Ghana number per call (MTN 024 range, placeholder digits). */
function nextNumber(): string {
  numberCounter += 1;
  return `024${String(Date.now() % 10_000).padStart(4, '0')}${String(numberCounter % 1000).padStart(3, '0')}`;
}

function e164(local: string): string {
  return `+233${local.slice(1)}`;
}

describe('fraud intelligence (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;

  async function account(
    options: { name?: string; verified?: boolean; role?: Role } = {},
  ): Promise<Account> {
    const client = await TestClient.create(app);
    const email = uniqueEmail('fraud');
    const { id } = await client.register(email, options.name ?? 'Test User');
    await prisma.user.update({
      where: { id },
      data: {
        verifiedAt: options.verified === false ? null : new Date(),
        role: options.role ?? 'USER',
      },
    });
    return { client, id, email };
  }

  async function submit(
    reporter: Account,
    number: string,
    overrides: Record<string, unknown> = {},
  ): Promise<FraudReportDto> {
    const res = await reporter.client.post('/v1/reports', {
      number,
      category: 'MOBILE_MONEY',
      description: DESCRIPTION,
      confirm: true,
      ...overrides,
    });
    expect(res.status).toBe(201);
    return res.body.data as FraudReportDto;
  }

  async function decide(
    moderator: Account,
    reportId: string,
    decision: 'APPROVE' | 'REJECT',
    reason = 'Credible and follows the reporting rules.',
  ): Promise<void> {
    const res = await moderator.client.post(`/v1/moderation/reports/${reportId}/review`, {
      decision,
      reason,
    });
    expect(res.status).toBe(200);
  }

  async function check(client: TestClient, number: string): Promise<ScamCheckResultDto> {
    const res = await client.post('/v1/reports/check', { number });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    return res.body.data as ScamCheckResultDto;
  }

  async function notifications(client: TestClient, query = ''): Promise<NotificationDto[]> {
    const res = await client.get(`/v1/notifications${query}`);
    expect(res.status).toBe(200);
    return res.body.data as NotificationDto[];
  }

  let moderator: Account;
  let moderator2: Account;

  beforeAll(async () => {
    app = await integrationApp({
      NUMBER_HMAC_KEY: HMAC_KEY,
      LOOKUP_RATE_LIMIT_PER_MINUTE: '1000',
      LOOKUP_RATE_LIMIT_PER_DAY: '10000',
      REPORTS_CLEANUP_INTERVAL_SECONDS: '0',
      SHARING_CLEANUP_INTERVAL_SECONDS: '0',
    });
    prisma = prismaOf(app);
    moderator = await account({ name: 'Moderator One', role: 'MODERATOR' });
    moderator2 = await account({ name: 'Moderator Two', role: 'MODERATOR' });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('submitting reports', () => {
    it('needs a verified email, a confirmation and one Ghana number, and removes numbers from text', async () => {
      const unverified = await account({ verified: false });
      const refused = await unverified.client.post('/v1/reports', {
        number: nextNumber(),
        category: 'MOBILE_MONEY',
        description: DESCRIPTION,
        confirm: true,
      });
      expect(refused.status).toBe(403);
      expect(refused.body.code).toBe('EMAIL_NOT_VERIFIED');

      const reporter = await account();
      const base = { number: nextNumber(), category: 'MOBILE_MONEY', description: DESCRIPTION };
      expect((await reporter.client.post('/v1/reports', base)).status).toBe(400);
      expect(
        (await reporter.client.post('/v1/reports', { ...base, confirm: true, reporterName: 'x' }))
          .status,
      ).toBe(400);
      const foreign = await reporter.client.post('/v1/reports', {
        ...base,
        number: '+14155550100',
        confirm: true,
      });
      expect(foreign.status).toBe(400);
      expect(foreign.body.code).toBe('INVALID_PHONE_NUMBER');
      expect(
        (await reporter.client.post('/v1/reports', { ...base, category: 'SCAMMER', confirm: true }))
          .status,
      ).toBe(400);

      const created = await submit(reporter, base.number, {
        description: 'They called and told me to call back on 020 000 0001 to collect a prize.',
      });
      expect(created).toMatchObject({
        status: 'PENDING',
        counting: false,
        redactedNumberCount: 1,
        canCorrect: true,
        canWithdraw: true,
        canRequestReview: false,
      });
      expect(created.reference).toMatch(/^RPT-[2-9A-Z]{4}-\d{2}$/);
      expect(created.maskedNumber).toMatch(/^\+233 24 \*\*\* \*\*\d\d$/);
      expect(created.description).toContain('[number removed]');
      const row = await prisma.fraudReport.findUniqueOrThrow({ where: { id: created.id } });
      expect(row.description).not.toMatch(/0200000001|020 000 0001/);
      expect(JSON.stringify(row)).not.toContain(base.number.slice(1));
    });

    it('allows one pending report per number and five reports a day', async () => {
      const reporter = await account();
      const number = nextNumber();
      const first = await submit(reporter, number);
      const duplicate = await reporter.client.post('/v1/reports', {
        number,
        category: 'OTHER',
        description: DESCRIPTION,
        confirm: true,
      });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.details).toMatchObject({
        reason: 'PENDING_REPORT_EXISTS',
        reportId: first.id,
        reference: first.reference,
      });

      for (let i = 0; i < 4; i += 1) {
        await submit(reporter, nextNumber());
      }
      const sixth = await reporter.client.post('/v1/reports', {
        number: nextNumber(),
        category: 'OTHER',
        description: DESCRIPTION,
        confirm: true,
      });
      expect(sixth.status).toBe(429);
      expect(sixth.body.code).toBe('RATE_LIMITED');
    });
  });

  describe('community signal', () => {
    it('counts only approved reports, one per reporter, for 12 months', async () => {
      const checker = await account();
      const number = nextNumber();
      const [a, b, c, d] = await Promise.all([account(), account(), account(), account()]);

      const first = await submit(a, number, { category: 'PHISHING' });
      expect(await check(checker.client, number)).toMatchObject({
        label: 'NO_REPORTS',
        categories: [],
        mostRecentApprovedMonth: null,
      });

      await decide(moderator, first.id, 'APPROVE');
      const limited = await check(checker.client, number);
      expect(limited).toMatchObject({
        label: 'LIMITED_REPORTS',
        disputeUnderReview: false,
        categories: [{ category: 'PHISHING', share: null }],
      });
      expect(limited.mostRecentApprovedMonth).toMatch(/^\d{4}-\d{2}$/);

      // A second approved report from the same reporter doesn't add to the count.
      const again = await submit(a, number, { category: 'MOBILE_MONEY' });
      await decide(moderator, again.id, 'APPROVE');
      // A rejected report never counts.
      const rejected = await submit(b, number);
      await decide(moderator, rejected.id, 'REJECT', 'Not enough detail to follow the rules.');
      expect((await check(checker.client, number)).label).toBe('LIMITED_REPORTS');

      for (const reporter of [c, d]) {
        const r = await submit(reporter, number);
        await decide(moderator, r.id, 'APPROVE');
      }
      const multiple = await check(checker.client, number);
      expect(multiple.label).toBe('MULTIPLE_MODERATED_REPORTS');
      expect(multiple.categories).toEqual([{ category: 'MOBILE_MONEY', share: 'MOST' }]);
      const body = JSON.stringify(multiple);
      expect(body).not.toMatch(/reporter|description|RPT-|@example|Test User|Count/);
      expect(body).not.toContain(DESCRIPTION);

      // Approvals older than 12 months stop counting.
      await prisma.fraudReport.updateMany({
        where: { numberKey: numberKey(HMAC_KEY, e164(number)), reporterId: { in: [c.id, d.id] } },
        data: { reviewedAt: new Date(Date.now() - 400 * DAY) },
      });
      expect((await check(checker.client, number)).label).toBe('LIMITED_REPORTS');

      // Withdrawing an approved report removes it from the count.
      await a.client.post(`/v1/reports/${first.id}/withdraw`, { confirm: true });
      await a.client.post(`/v1/reports/${again.id}/withdraw`, { confirm: true });
      expect((await check(checker.client, number)).label).toBe('NO_REPORTS');

      const lookup = await checker.client.post('/v1/numbers/lookup', { number });
      expect(lookup.body.data.reportSummary).toEqual({
        label: 'NO_REPORTS',
        disputeUnderReview: false,
      });
    });

    it('saves scam checks to lookup history only when asked, masked', async () => {
      const checker = await account();
      const number = nextNumber();
      await checker.client.post('/v1/reports/check', { number });
      expect(await prisma.lookupHistory.count({ where: { userId: checker.id } })).toBe(0);
      const saved = await checker.client.post('/v1/reports/check', { number, saveToHistory: true });
      expect(saved.body.data.savedToHistory).toBe(true);
      const history = await checker.client.get('/v1/lookups');
      expect(history.body.data[0]).toMatchObject({
        kind: 'SCAM_CHECK',
        reportLabel: 'NO_REPORTS',
        originalProvider: null,
      });
      expect(JSON.stringify(history.body)).not.toContain(number.slice(1));
    });

    it('shows region totals only from given regions and hides small totals', async () => {
      const viewer = await account();
      const now = new Date();
      let n = 0;
      const row = (regionCode: string, reporterId: string | null) => {
        n += 1;
        return {
          reference: `RPT-RGN${String(n).padStart(1, '0')}-${String(n % 100).padStart(2, '0')}`,
          reporterId,
          numberKey: `synthetic-region-key-${String(n)}`,
          maskedNumber: '+233 24 *** **00',
          category: 'OTHER',
          description: 'Synthetic regional report text',
          regionCode,
          status: 'APPROVED' as const,
          reviewedAt: now,
        };
      };
      const sameReporter = await account();
      await prisma.fraudReport.createMany({
        data: [
          ...Array.from({ length: 10 }, () => row('GH-UE', null)),
          ...Array.from({ length: 9 }, () => row('GH-UW', null)),
          // Eleven reports from one reporter count once.
          ...Array.from({ length: 11 }, () => row('GH-SV', sameReporter.id)),
        ],
      });
      const res = await viewer.client.get('/v1/reports/regions');
      expect(res.status).toBe(200);
      const data = res.body.data as RegionAggregatesDto;
      expect(data).toMatchObject({ threshold: 10, windowMonths: 12 });
      expect(data.regions).toHaveLength(16);
      const region = (code: string) => data.regions.find((r) => r.regionCode === code);
      expect(region('GH-UE')).toMatchObject({ suppressed: false, name: 'Upper East' });
      expect(region('GH-UE')?.reportCount).toBeGreaterThanOrEqual(10);
      expect(region('GH-UW')).toMatchObject({ suppressed: true, reportCount: null });
      expect(region('GH-SV')).toMatchObject({ suppressed: true, reportCount: null });
      expect(JSON.stringify(data)).not.toMatch(/Synthetic regional|reporter/);
    });
  });

  describe('moderation', () => {
    it('requires the moderator or admin role', async () => {
      const user = await account();
      for (const path of [
        '/v1/moderation/summary',
        '/v1/moderation/reports',
        '/v1/moderation/disputes',
      ]) {
        expect((await user.client.get(path)).status).toBe(403);
      }
      const report = await submit(await account(), nextNumber());
      const forbidden = await user.client.post(`/v1/moderation/reports/${report.id}/review`, {
        decision: 'APPROVE',
        reason: 'Trying to approve without the role.',
      });
      expect(forbidden.status).toBe(403);

      const admin = await account({ role: 'ADMIN' });
      expect((await admin.client.get('/v1/moderation/summary')).status).toBe(200);
      const detail = await admin.client.get(`/v1/moderation/reports/${report.id}`);
      expect(detail.status).toBe(200);
      expect(detail.headers['cache-control']).toBe('no-store');
    });

    it('hides reporters and never lets moderators decide their own reports', async () => {
      const own = await submit(moderator, nextNumber(), {
        description: 'Caller asked me to send money to 0550000001 to unlock my account.',
      });
      const queue = await moderator.client.get('/v1/moderation/reports?limit=100&sort=newest');
      expect(queue.status).toBe(200);
      expect((queue.body.data as { id: string }[]).map((r) => r.id)).not.toContain(own.id);
      expect((await moderator.client.get(`/v1/moderation/reports/${own.id}`)).status).toBe(404);
      const self = await moderator.client.post(`/v1/moderation/reports/${own.id}/review`, {
        decision: 'APPROVE',
        reason: 'Approving my own report should fail.',
      });
      expect(self.status).toBe(404);

      const other = await moderator2.client.get(`/v1/moderation/reports/${own.id}`);
      expect(other.status).toBe(200);
      expect(other.body.data).toMatchObject({
        reference: own.reference,
        redactedNumberCount: 1,
        reReview: false,
        previousReview: null,
        numberContext: { label: 'NO_REPORTS', pendingReports: 1, openDisputes: 0 },
      });
      const body = JSON.stringify(other.body);
      expect(body).not.toContain(moderator.id);
      expect(body).not.toContain(moderator.email);
      expect(body).not.toMatch(/Moderator One|reporterId|0550000001/);
    });

    it('needs a reason, decides once, audits and notifies the reporter', async () => {
      const reporter = await account();
      const report = await submit(reporter, nextNumber());
      const short = await moderator.client.post(`/v1/moderation/reports/${report.id}/review`, {
        decision: 'REJECT',
        reason: 'short',
      });
      expect(short.status).toBe(400);

      const reason = 'The description names another person. Please report again without it.';
      await decide(moderator, report.id, 'REJECT', reason);
      const twice = await moderator2.client.post(`/v1/moderation/reports/${report.id}/review`, {
        decision: 'APPROVE',
        reason: 'Second decision should be refused.',
      });
      expect(twice.status).toBe(409);

      const audit = await prisma.auditLog.findFirst({
        where: { action: 'REPORT_REJECTED', resourceId: report.id },
      });
      expect(audit?.actorId).toBe(moderator.id);

      const notes = await notifications(reporter.client);
      const reviewed = notes.find((n) => n.type === 'REPORT_REVIEWED');
      expect(reviewed?.payload).toEqual({
        type: 'REPORT_REVIEWED',
        reportId: report.id,
        reference: report.reference,
        decision: 'REJECT',
      });
      expect(JSON.stringify(notes)).not.toContain(moderator.id);

      const view = await reporter.client.get(`/v1/reports/${report.id}`);
      expect(view.body.data).toMatchObject({ status: 'REJECTED', canRequestReview: true });
      const entry = (view.body.data as FraudReportDto).timeline.find((t) => t.type === 'REVIEWED');
      expect(entry).toMatchObject({ decision: 'REJECT', reason });

      const approvedReport = await submit(reporter, nextNumber());
      await decide(
        moderator,
        approvedReport.id,
        'APPROVE',
        'Credible report that follows the rules.',
      );
      const approvedView = await reporter.client.get(`/v1/reports/${approvedReport.id}`);
      const approvedEntry = (approvedView.body.data as FraudReportDto).timeline.find(
        (t) => t.type === 'REVIEWED',
      );
      // Reporters see the moderator's reason only when a report isn't approved.
      expect(approvedEntry).toMatchObject({ decision: 'APPROVE', reason: null });
      expect(approvedView.body.data.counting).toBe(true);
    });

    it('allows one re-review, decided by a different moderator', async () => {
      const reporter = await account();
      const report = await submit(reporter, nextNumber());
      await decide(moderator, report.id, 'REJECT', 'Not enough detail to be credible.');

      const requested = await reporter.client.post(`/v1/reports/${report.id}/review-request`);
      expect(requested.status).toBe(200);
      expect(requested.body.data).toMatchObject({ status: 'PENDING', canRequestReview: false });
      expect((await reporter.client.post(`/v1/reports/${report.id}/review-request`)).status).toBe(
        409,
      );

      expect((await moderator.client.get(`/v1/moderation/reports/${report.id}`)).status).toBe(404);
      const second = await moderator2.client.get(`/v1/moderation/reports/${report.id}`);
      expect(second.body.data).toMatchObject({
        reReview: true,
        previousReview: { decision: 'REJECT', reason: 'Not enough detail to be credible.' },
      });
      await decide(moderator2, report.id, 'APPROVE', 'On second review the detail is enough.');
      const view = await reporter.client.get(`/v1/reports/${report.id}`);
      expect(view.body.data).toMatchObject({ status: 'APPROVED', counting: true });
    });
  });

  describe('reporter control', () => {
    it('corrects pending reports, withdraws at any stage and keeps reports private', async () => {
      const reporter = await account();
      const stranger = await account({ role: 'ADMIN' });
      const report = await submit(reporter, nextNumber());

      const corrected = await reporter.client.patch(`/v1/reports/${report.id}`, {
        category: 'IMPERSONATION',
        description: `${DESCRIPTION} They called again the next morning.`,
        regionCode: 'GH-AA',
      });
      expect(corrected.status).toBe(200);
      expect(corrected.body.data).toMatchObject({ category: 'IMPERSONATION', regionCode: 'GH-AA' });
      expect((corrected.body.data as FraudReportDto).timeline.map((t) => t.type)).toContain(
        'CORRECTED',
      );
      expect(
        (await reporter.client.patch(`/v1/reports/${report.id}`, { number: '0240000000' })).status,
      ).toBe(400);

      for (const res of [
        await stranger.client.get(`/v1/reports/${report.id}`),
        await stranger.client.patch(`/v1/reports/${report.id}`, { category: 'OTHER' }),
        await stranger.client.post(`/v1/reports/${report.id}/withdraw`, { confirm: true }),
      ]) {
        expect(res.status).toBe(404);
      }
      const mine = await stranger.client.get('/v1/reports/mine');
      expect((mine.body.data as { id: string }[]).map((r) => r.id)).not.toContain(report.id);

      await decide(moderator, report.id, 'APPROVE');
      expect(
        (await reporter.client.patch(`/v1/reports/${report.id}`, { category: 'OTHER' })).status,
      ).toBe(409);

      const withdrawn = await reporter.client.post(`/v1/reports/${report.id}/withdraw`, {
        confirm: true,
      });
      expect(withdrawn.status).toBe(200);
      expect(withdrawn.body.data).toMatchObject({
        status: 'WITHDRAWN',
        description: null,
        counting: false,
        canWithdraw: false,
      });
      const row = await prisma.fraudReport.findUniqueOrThrow({ where: { id: report.id } });
      expect(row.description).toBeNull();
      expect(
        (await reporter.client.post(`/v1/reports/${report.id}/withdraw`, { confirm: true })).status,
      ).toBe(409);
    });

    it('deletes not-approved text 30 days after review', async () => {
      const reporter = await account();
      const report = await submit(reporter, nextNumber());
      await decide(moderator, report.id, 'REJECT', 'Not a scam based on the description.');
      await prisma.fraudReport.update({
        where: { id: report.id },
        data: { reviewedAt: new Date(Date.now() - 31 * DAY) },
      });
      const view = await reporter.client.get(`/v1/reports/${report.id}`);
      expect(view.body.data).toMatchObject({ description: null, canRequestReview: false });
      expect((await reporter.client.post(`/v1/reports/${report.id}/review-request`)).status).toBe(
        409,
      );

      const result = await app.get(ReportsCleanupService).runOnce();
      expect(result?.purgedReportTexts).toBeGreaterThanOrEqual(1);
      const row = await prisma.fraudReport.findUniqueOrThrow({ where: { id: report.id } });
      expect(row.description).toBeNull();
      expect(row.status).toBe('REJECTED');
    });
  });

  describe('disputes', () => {
    it('marks the number under review and, when upheld, stops counting only the listed reports', async () => {
      const number = nextNumber();
      const requester = await account();
      const checker = await account();
      const reporters = await Promise.all([account(), account(), account()]);
      const reports: FraudReportDto[] = [];
      for (const reporter of reporters) {
        const r = await submit(reporter, number, { category: 'IMPERSONATION' });
        await decide(moderator2, r.id, 'APPROVE');
        reports.push(r);
      }
      // A report by moderator (approved by moderator2) makes the dispute moderator's own.
      const modReport = await submit(moderator, number);
      await decide(moderator2, modReport.id, 'APPROVE');
      expect((await check(checker.client, number)).label).toBe('MULTIPLE_MODERATED_REPORTS');

      const nothing = await requester.client.post('/v1/disputes', {
        number: nextNumber(),
        statement: 'I got this number recently and the reports are not about me.',
        confirm: true,
      });
      expect(nothing.status).toBe(409);
      expect(nothing.body.details.reason).toBe('NOTHING_TO_DISPUTE');

      const opened = await requester.client.post('/v1/disputes', {
        number,
        statement: 'I got this number from the network in September. Call 0240000099 to check.',
        confirm: true,
      });
      expect(opened.status).toBe(201);
      const dispute = opened.body.data as DisputeDto;
      expect(dispute).toMatchObject({ status: 'OPEN', reportCount: 4, decisionReason: null });
      expect(dispute.reference).toMatch(/^DSP-/);
      expect(dispute.statement).toContain('[number removed]');
      const again = await requester.client.post('/v1/disputes', {
        number,
        statement: 'Second dispute about the same number.',
        confirm: true,
      });
      expect(again.status).toBe(409);
      expect(again.body.details.reason).toBe('DISPUTE_OPEN');

      expect((await check(checker.client, number)).disputeUnderReview).toBe(true);
      const lookup = await checker.client.post('/v1/numbers/lookup', { number });
      expect(lookup.body.data.reportSummary.disputeUnderReview).toBe(true);

      // A report approved after the dispute opened is not covered by it.
      const late = await submit(await account(), number, { category: 'PHISHING' });
      await decide(moderator2, late.id, 'APPROVE');

      // moderator wrote one of the covered reports, so can't see or decide the dispute.
      expect((await moderator.client.get(`/v1/moderation/disputes/${dispute.id}`)).status).toBe(
        404,
      );
      const listed = await moderator.client.get('/v1/moderation/disputes');
      expect((listed.body.data as { id: string }[]).map((d) => d.id)).not.toContain(dispute.id);
      // The requester (made a moderator) can't decide their own dispute either.
      await prisma.user.update({ where: { id: requester.id }, data: { role: 'MODERATOR' } });
      expect((await requester.client.get(`/v1/moderation/disputes/${dispute.id}`)).status).toBe(
        404,
      );
      await prisma.user.update({ where: { id: requester.id }, data: { role: 'USER' } });

      const detail = await moderator2.client.get(`/v1/moderation/disputes/${dispute.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.data).toMatchObject({ reportCount: 4, statement: dispute.statement });
      const detailBody = JSON.stringify(detail.body);
      expect(detailBody).not.toContain(requester.id);
      expect(detailBody).not.toContain(requester.email);

      const reason = 'All covered reports are from before the person received the number.';
      const upheld = await moderator2.client.post(`/v1/moderation/disputes/${dispute.id}/review`, {
        decision: 'UPHOLD',
        reason,
      });
      expect(upheld.status).toBe(200);
      expect(upheld.body.data.status).toBe('UPHELD');
      expect(
        (
          await moderator2.client.post(`/v1/moderation/disputes/${dispute.id}/review`, {
            decision: 'DISMISS',
            reason: 'Second decision should be refused.',
          })
        ).status,
      ).toBe(409);

      // Only the late report still counts; covered reports are kept, not deleted.
      const after = await check(checker.client, number);
      expect(after).toMatchObject({ label: 'LIMITED_REPORTS', disputeUnderReview: false });
      expect(
        await prisma.fraudReport.count({ where: { id: { in: reports.map((r) => r.id) } } }),
      ).toBe(3);
      const firstReporter = reporters[0];
      const firstReport = reports.at(0);
      if (!firstReport) {
        throw new Error('fixture missing');
      }
      const reporterView = await firstReporter.client.get(`/v1/reports/${firstReport.id}`);
      expect(reporterView.body.data).toMatchObject({ status: 'APPROVED', counting: false });
      expect((reporterView.body.data as FraudReportDto).timeline.map((t) => t.type)).toContain(
        'SET_ASIDE',
      );

      const mine = await requester.client.get('/v1/disputes/mine');
      expect(mine.body.data[0]).toMatchObject({
        id: dispute.id,
        status: 'UPHELD',
        decisionReason: reason,
      });
      const notes = await notifications(requester.client);
      expect(notes.find((n) => n.type === 'DISPUTE_REVIEWED')?.payload).toEqual({
        type: 'DISPUTE_REVIEWED',
        disputeId: dispute.id,
        reference: dispute.reference,
        decision: 'UPHOLD',
      });
      expect(
        await prisma.auditLog.count({
          where: { action: 'DISPUTE_UPHELD', resourceId: dispute.id },
        }),
      ).toBe(1);
    });

    it('keeps reports counting when a dispute is dismissed', async () => {
      const number = nextNumber();
      const reporter = await account();
      const r = await submit(reporter, number);
      await decide(moderator, r.id, 'APPROVE');
      const requester = await account();
      const opened = await requester.client.post('/v1/disputes', {
        number,
        statement: 'These reports are wrong, I never called anyone.',
        confirm: true,
      });
      expect(opened.status).toBe(201);
      const dismissed = await moderator2.client.post(
        `/v1/moderation/disputes/${opened.body.data.id as string}/review`,
        { decision: 'DISMISS', reason: 'The reports are recent and consistent with each other.' },
      );
      expect(dismissed.status).toBe(200);
      expect((await check(requester.client, number)).label).toBe('LIMITED_REPORTS');
    });
  });

  describe('notifications', () => {
    it('lists, counts and marks your own notifications; sign-ins show only a coarse label', async () => {
      const user = await account();
      const other = await account();
      const login = await user.client.post(
        '/v1/auth/login',
        { email: user.email, password: PASSWORD },
        { 'User-Agent': CHROME_ANDROID },
      );
      expect(login.status).toBe(200);
      const list = await user.client.get('/v1/notifications');
      expect(list.status).toBe(200);
      expect(list.headers['cache-control']).toBe('no-store');
      const signIn = (list.body.data as NotificationDto[]).find((n) => n.type === 'NEW_SIGN_IN');
      if (!signIn) {
        throw new Error('sign-in notification missing');
      }
      expect(signIn.payload).toEqual({
        type: 'NEW_SIGN_IN',
        platformLabel: 'Chrome on Android',
        method: 'PASSWORD',
      });
      expect(list.body.meta.unreadCount).toBeGreaterThanOrEqual(1);
      expect(JSON.stringify(list.body)).not.toMatch(/Mozilla|AppleWebKit|127\.0\.0\.1/);

      expect((await other.client.post(`/v1/notifications/${signIn.id}/read`)).status).toBe(404);
      const read = await user.client.post(`/v1/notifications/${signIn.id}/read`);
      expect(read.status).toBe(200);
      expect(read.body.data.readAt).not.toBeNull();
      expect((await notifications(user.client, '?unreadOnly=true')).map((n) => n.id)).not.toContain(
        signIn.id,
      );

      await prisma.notification.create({
        data: {
          userId: user.id,
          type: 'SHARE_DECLINED',
          safePayload: {
            type: 'SHARE_DECLINED',
            sessionId: '00000000-0000-4000-8000-000000000000',
          },
          createdAt: new Date(Date.now() - 31 * DAY),
        },
      });
      const all = await user.client.post('/v1/notifications/read-all');
      expect(all.status).toBe(200);
      const after = await user.client.get('/v1/notifications');
      expect(after.body.meta.unreadCount).toBe(0);
      // Older than 30 days: never listed, then removed by the sweep.
      expect((after.body.data as NotificationDto[]).some((n) => n.type === 'SHARE_DECLINED')).toBe(
        false,
      );
      await app.get(ReportsCleanupService).runOnce();
      expect(
        await prisma.notification.count({ where: { userId: user.id, type: 'SHARE_DECLINED' } }),
      ).toBe(0);
    });

    it('tells people about invitations, declines and ended shares, never with a location', async () => {
      const owner = await account({ name: 'Kofi Owner' });
      const viewer = await account({ name: 'Ama Viewer' });
      const start = await owner.client.post('/v1/devices', { label: 'Synthetic phone' });
      const deviceId: string = start.body.data.device.id;
      await owner.client.post(`/v1/devices/${deviceId}/enroll`, { code: start.body.data.code });

      const share = async (): Promise<string> => {
        const res = await owner.client.post('/v1/sessions', {
          deviceId,
          viewerEmail: viewer.email,
          durationMinutes: 60,
          historyEnabled: false,
        });
        expect(res.status).toBe(201);
        return res.body.data.id as string;
      };

      const declinedId = await share();
      const invite = (await notifications(viewer.client)).find(
        (n) => n.type === 'SHARE_INVITATION',
      );
      expect(invite?.payload).toMatchObject({
        type: 'SHARE_INVITATION',
        sessionId: declinedId,
        ownerName: 'Kofi Owner',
        durationMinutes: 60,
        historyEnabled: false,
      });
      expect((await viewer.client.post(`/v1/sessions/${declinedId}/revoke`)).status).toBe(200);
      const declined = (await notifications(owner.client)).find((n) => n.type === 'SHARE_DECLINED');
      // A decline names no one.
      expect(declined?.payload).toEqual({ type: 'SHARE_DECLINED', sessionId: declinedId });

      const activeId = await share();
      await owner.client.post(`/v1/sessions/${activeId}/grant`, { confirm: true });
      await viewer.client.post(`/v1/sessions/${activeId}/accept`, { confirmScope: true });
      await owner.client.post(`/v1/sessions/${activeId}/points`, {
        latitude: 5.6037,
        longitude: -0.187,
        accuracyM: 25,
        capturedAt: new Date().toISOString(),
        clientEventId: `fraud-${String(Date.now())}`,
      });
      expect((await owner.client.post(`/v1/sessions/${activeId}/revoke`)).status).toBe(200);

      const viewerNotes = await notifications(viewer.client);
      expect(viewerNotes.find((n) => n.type === 'SHARE_ENDED')?.payload).toEqual({
        type: 'SHARE_ENDED',
        sessionId: activeId,
        reason: 'OWNER_STOPPED',
        otherName: 'Kofi Owner',
        deviceLabel: null,
        role: 'VIEWER',
      });
      // The person who ended it isn't notified.
      const ownerNotes = await notifications(owner.client);
      expect(ownerNotes.some((n) => n.type === 'SHARE_ENDED')).toBe(false);
      const everything = JSON.stringify([...viewerNotes, ...ownerNotes]);
      expect(everything).not.toMatch(/5\.6037|-0\.187|latitude|longitude|accuracy/);
      expect(everything).not.toContain(viewer.email);
    });
  });

  it('includes your own reports and disputes in the account export', async () => {
    const user = await account();
    const report = await submit(user, nextNumber());
    const res = await user.client.post('/v1/me/export', { password: PASSWORD });
    expect(res.status).toBe(200);
    const exported = res.body.data as {
      fraudReports: { id: string; reference: string }[];
      reportDisputes: unknown[];
    };
    expect(exported.fraudReports.map((r) => r.reference)).toContain(report.reference);
    expect(Array.isArray(exported.reportDisputes)).toBe(true);
  });
});
