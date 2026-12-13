import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type AllocationDataset,
  importAllocationDataset,
  loadAllocationDataset,
} from '../src/numbers/allocation-dataset.js';
import { numberKey } from '../src/numbers/report-signal.service.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { NetworkProviderDto, NumberLookupResultDto } from '@tracegh/types';
import { TEST_APP_ORIGIN } from './create-test-app.js';
import { integrationApp, prismaOf, TestClient } from './integration/test-client.js';

// Synthetic placeholder numbers only; no real personal numbers.
const SYNTHETIC_MTN_RANGE = '0240000001';
const HMAC_KEY = 'test-only-number-hmac-key-0123456789abcdefghij';
const NCA_DATASET = 'prisma/allocations/nca-numbering-plan-2021-11.json';

async function signedInClient(app: NestExpressApplication): Promise<TestClient> {
  const client = await TestClient.create(app);
  await client.register();
  return client;
}

describe('number intelligence (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let dataset: AllocationDataset;

  beforeAll(async () => {
    app = await integrationApp({ NUMBER_HMAC_KEY: HMAC_KEY, LOOKUP_RATE_LIMIT_PER_MINUTE: '1000' });
    prisma = prismaOf(app);
    dataset = await loadAllocationDataset(NCA_DATASET);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('before any dataset is imported', () => {
    it('returns allocation UNKNOWN and no dataset version instead of guessing', async () => {
      const client = await signedInClient(app);
      const res = await client.post('/v1/numbers/lookup', { number: SYNTHETIC_MTN_RANGE });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        allocationStatus: 'UNKNOWN',
        originalProvider: null,
        datasetVersion: null,
        currentProvider: null,
        currentProviderStatus: 'UNAVAILABLE',
      });
    });
  });

  describe('dataset import', () => {
    it('imports the verified NCA dataset and is idempotent', async () => {
      const first = await importAllocationDataset(prisma, dataset);
      expect(first).toEqual({
        datasetVersion: 'NCA-NNP-2021-11',
        providers: 7,
        prefixes: 12,
        closedPrevious: 0,
      });
      const second = await importAllocationDataset(prisma, dataset);
      expect(second.closedPrevious).toBe(0);
      expect(await prisma.numberPrefix.count()).toBe(12);
      expect(await prisma.networkProvider.count()).toBe(7);
    });
  });

  describe('POST /v1/numbers/lookup', () => {
    let client: TestClient;

    beforeAll(async () => {
      client = await signedInClient(app);
    });

    it('gives the same result for local and international forms of one number', async () => {
      const forms = [SYNTHETIC_MTN_RANGE, '+233240000001', '233 24 000 0001', '00233240000001'];
      const bodies: NumberLookupResultDto[] = [];
      for (const number of forms) {
        const res = await client.post('/v1/numbers/lookup', { number });
        expect(res.status).toBe(200);
        expect(res.headers['cache-control']).toBe('no-store');
        bodies.push(res.body.data as NumberLookupResultDto);
      }
      for (const body of bodies) {
        expect(body).toEqual(bodies[0]);
      }
      expect(bodies[0]).toMatchObject({
        normalized: '+233240000001',
        nationalFormat: '024 000 0001',
        maskedNumber: '+233 24 *** **01',
        validFormat: true,
        possibleFormat: true,
        numberType: 'MOBILE',
        allocationStatus: 'FOUND',
        originalProvider: {
          providerCode: 'MTN_GHANA',
          providerName: 'MTN Ghana',
          prefix: '24',
          sourceUrl: dataset.sourceUrl,
          datasetVersion: 'NCA-NNP-2021-11',
        },
        currentProvider: null,
        currentProviderStatus: 'UNAVAILABLE',
        reportSummary: { label: 'NO_REPORTS', disputeUnderReview: false },
        datasetVersion: 'NCA-NNP-2021-11',
        savedToHistory: false,
      });
      expect(bodies[0]?.disclaimers.join(' ')).toMatch(/ported/);
    });

    it('returns UNKNOWN for ranges the source does not assign, without guessing a carrier', async () => {
      // 059 and 053: no assignee in the cited NCA table. 030: fixed-line, deliberately excluded.
      for (const number of ['0590000001', '0530000001', '0302000001']) {
        const res = await client.post('/v1/numbers/lookup', { number });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({
          allocationStatus: 'UNKNOWN',
          originalProvider: null,
          currentProvider: null,
          datasetVersion: 'NCA-NNP-2021-11',
        });
      }
    });

    it('never returns a current carrier, identity or location field', async () => {
      const res = await client.post('/v1/numbers/lookup', { number: '0200000001' });
      expect(res.body.data.originalProvider.providerName).toBe('Ghana Telecom');
      expect(res.body.data.currentProvider).toBeNull();
      // Exact field list: nothing about the subscriber, the holder or any place.
      expect(Object.keys(res.body.data).sort()).toEqual(
        [
          'allocationStatus',
          'currentProvider',
          'currentProviderStatus',
          'datasetVersion',
          'disclaimers',
          'maskedNumber',
          'nationalFormat',
          'normalized',
          'numberType',
          'originalProvider',
          'possibleFormat',
          'reportSummary',
          'savedToHistory',
          'validFormat',
        ].sort(),
      );
      expect(Object.keys(res.body.data.originalProvider).sort()).toEqual(
        ['datasetVersion', 'prefix', 'providerCode', 'providerName', 'sourceUrl'].sort(),
      );
    });

    it('rejects non-Ghana and malformed numbers with INVALID_PHONE_NUMBER', async () => {
      const cases: [string, string][] = [
        ['+447700900001', 'NOT_GHANA'],
        ['not a number', 'MALFORMED'],
        ['0240000001 ext 2', 'MALFORMED'],
        ['024000000', 'INVALID_LENGTH'],
      ];
      for (const [number, reason] of cases) {
        const res = await client.post('/v1/numbers/lookup', { number });
        expect(res.status).toBe(400);
        expect(res.body).toMatchObject({ code: 'INVALID_PHONE_NUMBER', details: { reason } });
        expect(JSON.stringify(res.body)).not.toContain(number);
      }
    });

    it('refuses bulk input: arrays, extra fields and over-long strings', async () => {
      const bulk = await client.post('/v1/numbers/lookup', {
        number: [SYNTHETIC_MTN_RANGE, '0240000002'],
      });
      expect(bulk.status).toBe(400);
      const extra = await client.post('/v1/numbers/lookup', {
        number: SYNTHETIC_MTN_RANGE,
        numbers: ['0240000002'],
      });
      expect(extra.status).toBe(400);
      const long = await client.post('/v1/numbers/lookup', { number: '0'.repeat(33) });
      expect(long.status).toBe(400);
    });

    it('requires authentication and a CSRF token', async () => {
      const anonymous = await request(app.getHttpServer())
        .post('/v1/numbers/lookup')
        .set('Origin', TEST_APP_ORIGIN)
        .send({ number: SYNTHETIC_MTN_RANGE });
      expect([401, 403]).toContain(anonymous.status);

      const noCsrf = await client.agent
        .post('/v1/numbers/lookup')
        .set('Origin', TEST_APP_ORIGIN)
        .send({ number: SYNTHETIC_MTN_RANGE });
      expect(noCsrf.status).toBe(403);
      expect(noCsrf.body.code).toBe('CSRF_INVALID');

      const anonymousProviders = await request(app.getHttpServer()).get('/v1/numbers/providers');
      expect(anonymousProviders.status).toBe(401);
    });

    it('counts only APPROVED reports in the neutral community signal', async () => {
      const number = '+233240000077';
      const key = numberKey(HMAC_KEY, number);
      let n = 0;
      const report = (status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN') => {
        n += 1;
        return {
          reference: `RPT-NUMS-${String(n).padStart(2, '0')}`,
          numberKey: key,
          maskedNumber: '+233 24 *** **77',
          category: 'OTHER',
          description: status === 'WITHDRAWN' ? null : 'Synthetic test report',
          status,
          reviewedAt: status === 'APPROVED' || status === 'REJECTED' ? new Date() : null,
          withdrawnAt: status === 'WITHDRAWN' ? new Date() : null,
        };
      };
      await prisma.fraudReport.createMany({
        data: [report('APPROVED'), report('PENDING'), report('REJECTED'), report('WITHDRAWN')],
      });
      const limited = await client.post('/v1/numbers/lookup', { number });
      expect(limited.body.data.reportSummary).toEqual({
        label: 'LIMITED_REPORTS',
        disputeUnderReview: false,
      });

      await prisma.fraudReport.createMany({ data: [report('APPROVED'), report('APPROVED')] });
      const multiple = await client.post('/v1/numbers/lookup', { number });
      expect(multiple.body.data.reportSummary).toEqual({
        label: 'MULTIPLE_MODERATED_REPORTS',
        disputeUnderReview: false,
      });
      expect(JSON.stringify(multiple.body)).not.toMatch(/Synthetic test report|reporter|Count/);
    });
  });

  describe('GET /v1/numbers/providers', () => {
    it('lists allocation metadata with source and dataset version', async () => {
      const client = await signedInClient(app);
      const res = await client.get('/v1/numbers/providers');
      expect(res.status).toBe(200);
      const providers = res.body.data as NetworkProviderDto[];
      const mtn = providers.find((p) => p.code === 'MTN_GHANA');
      expect(mtn).toMatchObject({ name: 'MTN Ghana', sourceUrl: dataset.sourceUrl });
      expect(mtn?.prefixes.map((p) => p.prefix)).toEqual(['24', '54', '55']);
      expect(mtn?.prefixes[0]).toMatchObject({
        effectiveFrom: '2021-11-01T00:00:00.000Z',
        effectiveTo: null,
        datasetVersion: 'NCA-NNP-2021-11',
      });
    });
  });

  describe('lookup history (/v1/lookups)', () => {
    it('stores nothing unless the user opts in, and then only a masked number', async () => {
      const client = await signedInClient(app);
      const me = await client.get('/v1/me');
      const userId: string = me.body.data.id;

      await client.post('/v1/numbers/lookup', { number: '0240000011' });
      expect(await prisma.lookupHistory.count({ where: { userId } })).toBe(0);

      const saved = await client.post('/v1/numbers/lookup', {
        number: '0240000011',
        saveToHistory: true,
      });
      expect(saved.body.data.savedToHistory).toBe(true);
      const rows = await prisma.lookupHistory.findMany({ where: { userId } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        kind: 'LOOKUP',
        maskedNumber: '+233 24 *** **11',
        originalProvider: 'MTN Ghana',
        reportLabel: 'NO_REPORTS',
      });
      expect(JSON.stringify(rows)).not.toMatch(/240000011|0240000011/);

      const list = await client.get('/v1/lookups');
      expect(list.status).toBe(200);
      expect(list.headers['cache-control']).toBe('no-store');
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].maskedNumber).toBe('+233 24 *** **11');
      expect(list.body.meta).toEqual({ nextCursor: null, limit: 20 });
    });

    it('scopes history to its owner, including cursors', async () => {
      const owner = await signedInClient(app);
      const other = await signedInClient(app);
      await owner.post('/v1/numbers/lookup', { number: '0240000021', saveToHistory: true });
      await owner.post('/v1/numbers/lookup', { number: '0240000022', saveToHistory: true });

      const ownerPage = await owner.get('/v1/lookups?limit=1');
      expect(ownerPage.body.data).toHaveLength(1);
      const cursor: string = ownerPage.body.meta.nextCursor;
      expect(cursor).toBeTruthy();
      const ownerNext = await owner.get(`/v1/lookups?limit=1&cursor=${cursor}`);
      expect(ownerNext.body.data).toHaveLength(1);
      expect(ownerNext.body.data[0].id).not.toBe(ownerPage.body.data[0].id);

      const otherList = await other.get('/v1/lookups');
      expect(otherList.body.data).toEqual([]);
      const stolenCursor = await other.get(`/v1/lookups?cursor=${cursor}`);
      expect(stolenCursor.status).toBe(400);

      // Clearing someone else's history is impossible: DELETE only ever targets the caller.
      const cleared = await other.delete('/v1/lookups');
      expect(cleared.status).toBe(204);
      expect((await owner.get('/v1/lookups')).body.data).toHaveLength(2);
      expect((await owner.delete('/v1/lookups')).status).toBe(204);
      expect((await owner.get('/v1/lookups')).body.data).toEqual([]);
    });

    it('drops entries older than the 7-day retention window', async () => {
      const client = await signedInClient(app);
      const me = await client.get('/v1/me');
      const userId: string = me.body.data.id;
      await prisma.lookupHistory.create({
        data: {
          userId,
          maskedNumber: '+233 24 *** **31',
          originalProvider: 'MTN Ghana',
          createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
        },
      });
      const list = await client.get('/v1/lookups');
      expect(list.body.data).toEqual([]);
      expect(await prisma.lookupHistory.count({ where: { userId } })).toBe(0);
    });

    it('includes masked history in the account export', async () => {
      const client = await signedInClient(app);
      await client.post('/v1/numbers/lookup', { number: '0240000041', saveToHistory: true });
      const exported = await client.post('/v1/me/export', {
        password: 'correct horse battery staple',
      });
      expect(exported.status).toBe(200);
      expect(JSON.stringify(exported.body)).toContain('+233 24 *** **41');
      expect(JSON.stringify(exported.body)).not.toContain('240000041');
    });
  });

  describe('longest-prefix matching and dataset versioning (synthetic dataset)', () => {
    it('prefers the longest prefix and closes allocations superseded by a newer snapshot', async () => {
      const synthetic: AllocationDataset = {
        ...dataset,
        datasetVersion: 'SYNTHETIC-TEST-2026',
        title: 'Synthetic test dataset (not an NCA publication)',
        publisher: 'TraceGH automated tests',
        sourceUrl: 'https://example.test/synthetic-allocations.json',
        effectiveFrom: '2026-01-01',
        providers: [
          ...dataset.providers,
          { code: 'SYNTHETIC_RANGE_HOLDER', name: 'Synthetic Range Holder' },
        ],
        prefixes: [
          ...dataset.prefixes.filter((entry) => entry.prefix !== '28'),
          { prefix: '2400', providerCode: 'SYNTHETIC_RANGE_HOLDER' },
        ],
      };
      const result = await importAllocationDataset(prisma, synthetic);
      expect(result.closedPrevious).toBe(12);

      const client = await signedInClient(app);
      const longer = await client.post('/v1/numbers/lookup', { number: '0240000001' });
      expect(longer.body.data.originalProvider).toMatchObject({
        providerCode: 'SYNTHETIC_RANGE_HOLDER',
        prefix: '2400',
        datasetVersion: 'SYNTHETIC-TEST-2026',
      });
      const shorter = await client.post('/v1/numbers/lookup', { number: '0241000001' });
      expect(shorter.body.data.originalProvider).toMatchObject({
        providerCode: 'MTN_GHANA',
        prefix: '24',
        datasetVersion: 'SYNTHETIC-TEST-2026',
      });
      // Dropped from the newer snapshot: no longer in force, so UNKNOWN rather than stale.
      const dropped = await client.post('/v1/numbers/lookup', { number: '0280000001' });
      expect(dropped.body.data.allocationStatus).toBe('UNKNOWN');
      expect(dropped.body.data.datasetVersion).toBe('SYNTHETIC-TEST-2026');
    });
  });
});

describe('lookup rate limits (integration)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp({ LOOKUP_RATE_LIMIT_PER_MINUTE: '3' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('limits each account separately and counts malformed attempts', async () => {
    const first = await signedInClient(app);
    const second = await signedInClient(app);

    expect((await first.post('/v1/numbers/lookup', { number: 'garbage' })).status).toBe(400);
    expect((await first.post('/v1/numbers/lookup', { number: '0240000001' })).status).toBe(200);
    expect((await first.post('/v1/numbers/lookup', { number: '0240000002' })).status).toBe(200);
    const limited = await first.post('/v1/numbers/lookup', { number: '0240000003' });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);

    // Same IP, different account: unaffected.
    expect((await second.post('/v1/numbers/lookup', { number: '0240000004' })).status).toBe(200);
  });

  it('enforces the per-day window', async () => {
    const dayApp = await integrationApp({
      LOOKUP_RATE_LIMIT_PER_MINUTE: '100',
      LOOKUP_RATE_LIMIT_PER_DAY: '2',
    });
    try {
      const client = await signedInClient(dayApp);
      expect((await client.post('/v1/numbers/lookup', { number: '0240000001' })).status).toBe(200);
      expect((await client.post('/v1/numbers/lookup', { number: '0240000002' })).status).toBe(200);
      expect((await client.post('/v1/numbers/lookup', { number: '0240000003' })).status).toBe(429);
    } finally {
      await dayApp.close();
    }
  });
});
