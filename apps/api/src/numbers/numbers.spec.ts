import { describe, expect, it } from 'vitest';
import { allocationDatasetSchema, loadAllocationDataset } from './allocation-dataset.js';
import { candidatePrefixes } from './allocation.service.js';
import {
  type CurrentCarrierProvider,
  DisabledCurrentCarrierProvider,
} from './current-carrier.provider.js';
import {
  countingCutoff,
  distinctByReporter,
  numberKey,
  reportLabelFor,
} from './report-signal.service.js';

const DATASET_PATH = 'prisma/allocations/nca-numbering-plan-2021-11.json';

describe('candidatePrefixes', () => {
  it('lists every leading substring, longest first, for longest-prefix matching', () => {
    expect(candidatePrefixes('241234567')).toEqual([
      '241234567',
      '24123456',
      '2412345',
      '241234',
      '24123',
      '2412',
      '241',
      '24',
      '2',
    ]);
  });
});

describe('reportLabelFor', () => {
  it('maps distinct counting reporters to neutral labels only', () => {
    expect(reportLabelFor(0)).toBe('NO_REPORTS');
    expect(reportLabelFor(1)).toBe('LIMITED_REPORTS');
    expect(reportLabelFor(2)).toBe('LIMITED_REPORTS');
    expect(reportLabelFor(3)).toBe('MULTIPLE_MODERATED_REPORTS');
  });
});

describe('distinctByReporter', () => {
  it('keeps one report per reporter, the most recently approved', () => {
    const at = (day: number): Date => new Date(Date.UTC(2026, 10, day));
    const rows = [
      { id: 'a', reporterId: 'u1', category: 'PHISHING', reviewedAt: at(1) },
      { id: 'b', reporterId: 'u1', category: 'MOBILE_MONEY', reviewedAt: at(5) },
      { id: 'c', reporterId: null, category: 'OTHER', reviewedAt: at(2) },
      { id: 'd', reporterId: null, category: 'OTHER', reviewedAt: at(3) },
    ];
    expect(
      distinctByReporter(rows)
        .map((r) => r.id)
        .sort(),
    ).toEqual(['b', 'c', 'd']);
  });
});

describe('countingCutoff', () => {
  it('is 12 months before now', () => {
    expect(countingCutoff(new Date('2026-12-13T00:00:00.000Z')).toISOString()).toBe(
      '2025-12-13T00:00:00.000Z',
    );
  });
});

describe('numberKey', () => {
  it('is keyed: the same number gives different keys under different secrets', () => {
    const a = numberKey('a'.repeat(32), '+233240000001');
    const b = numberKey('b'.repeat(32), '+233240000001');
    expect(a).not.toBe(b);
    expect(a).not.toContain('240000001');
  });
});

describe('DisabledCurrentCarrierProvider', () => {
  it('is disabled and never reports a current carrier', async () => {
    const provider: CurrentCarrierProvider = new DisabledCurrentCarrierProvider();
    expect(provider.enabled).toBe(false);
    await expect(provider.lookup('+233240000001')).resolves.toEqual({
      status: 'UNAVAILABLE',
      currentProvider: null,
    });
  });
});

describe('committed NCA allocation dataset', () => {
  it('matches the assignee rows of section 1.1 of the cited NCA PDF exactly', async () => {
    const dataset = await loadAllocationDataset(DATASET_PATH);
    expect(dataset.sourceUrl).toBe(
      'https://www.nca.org.gh/wp-content/uploads/2021/11/NUMBERING-PLAN-FOR-GHANA.pdf',
    );
    expect(dataset.sourceSha256).toBe(
      '8b081d3465d27f5ded01809346af48e1a46ab7e96d4e5d44fc1662384e5eb7a1',
    );
    const names = new Map(dataset.providers.map((p) => [p.code, p.name]));
    const table = Object.fromEntries(
      dataset.prefixes.map((entry) => [entry.prefix, names.get(entry.providerCode)]),
    );
    expect(table).toEqual({
      '20': 'Ghana Telecom',
      '23': 'GLO Mobile Ghana',
      '24': 'MTN Ghana',
      '26': 'Airtel Ghana Ltd',
      '27': 'Millicom Ghana Ltd.',
      '28': 'Kasapa Telecoms Ltd',
      '29': 'National Security',
      '50': 'Ghana Telecom',
      '54': 'MTN Ghana',
      '55': 'MTN Ghana',
      '56': 'Airtel Ghana Ltd',
      '57': 'Millicom Ghana Ltd.',
    });
  });

  it('contains no rows the source leaves unassigned and no geographic (fixed-line) codes', async () => {
    const dataset = await loadAllocationDataset(DATASET_PATH);
    const prefixes = dataset.prefixes.map((entry) => entry.prefix);
    for (const unassigned of ['21', '22', '25', '51', '52', '53', '58', '59']) {
      expect(prefixes).not.toContain(unassigned);
    }
    expect(prefixes.some((prefix) => prefix.startsWith('3'))).toBe(false);
  });

  it('rejects datasets with unknown providers, duplicate prefixes or non-HTTPS sources', () => {
    const base = {
      datasetVersion: 'SYNTHETIC-1',
      title: 't',
      publisher: 'p',
      sourceUrl: 'https://example.test/source.pdf',
      sourceSha256: 'a'.repeat(64),
      retrievedAt: '2026-12-12',
      effectiveFrom: '2026-01-01',
      notes: [],
      providers: [{ code: 'SYNTHETIC_A', name: 'Synthetic A' }],
      prefixes: [{ prefix: '24', providerCode: 'SYNTHETIC_A' }],
    };
    expect(allocationDatasetSchema.safeParse(base).success).toBe(true);
    expect(
      allocationDatasetSchema.safeParse({
        ...base,
        prefixes: [{ prefix: '24', providerCode: 'MISSING' }],
      }).success,
    ).toBe(false);
    expect(
      allocationDatasetSchema.safeParse({
        ...base,
        prefixes: [...base.prefixes, { prefix: '24', providerCode: 'SYNTHETIC_A' }],
      }).success,
    ).toBe(false);
    expect(
      allocationDatasetSchema.safeParse({ ...base, sourceUrl: 'http://example.test/s.pdf' })
        .success,
    ).toBe(false);
    expect(
      allocationDatasetSchema.safeParse({
        ...base,
        prefixes: [{ prefix: '0241', providerCode: 'SYNTHETIC_A' }],
      }).success,
    ).toBe(false);
  });
});
