import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.js';

const providerCode = z.string().regex(/^[A-Z][A-Z0-9_]{1,63}$/);
const isoDate = z.iso.date();

/**
 * A versioned allocation dataset transcribed from a verified official source.
 * Each dataset is a full snapshot: importing it closes every still-open allocation that
 * started before its effectiveFrom date.
 */
export const allocationDatasetSchema = z
  .object({
    datasetVersion: z.string().regex(/^[A-Z0-9][A-Z0-9._-]{2,63}$/),
    title: z.string().min(1),
    publisher: z.string().min(1),
    sourceUrl: z.url({ protocol: /^https$/ }),
    sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
    retrievedAt: isoDate,
    effectiveFrom: isoDate,
    notes: z.array(z.string()),
    providers: z.array(z.object({ code: providerCode, name: z.string().min(1).max(120) })).min(1),
    prefixes: z
      .array(
        z.object({
          // Leading digits of the 9-digit national significant number.
          prefix: z.string().regex(/^[1-9][0-9]{0,8}$/),
          providerCode,
        }),
      )
      .min(1),
  })
  .superRefine((dataset, ctx) => {
    const codes = new Set<string>();
    for (const provider of dataset.providers) {
      if (codes.has(provider.code)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate provider ${provider.code}` });
      }
      codes.add(provider.code);
    }
    const prefixes = new Set<string>();
    for (const entry of dataset.prefixes) {
      if (!codes.has(entry.providerCode)) {
        ctx.addIssue({ code: 'custom', message: `Unknown provider ${entry.providerCode}` });
      }
      if (prefixes.has(entry.prefix)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate prefix ${entry.prefix}` });
      }
      prefixes.add(entry.prefix);
    }
  });

export type AllocationDataset = z.infer<typeof allocationDatasetSchema>;

export async function loadAllocationDataset(path: string): Promise<AllocationDataset> {
  const raw: unknown = JSON.parse(await readFile(path, 'utf8'));
  const result = allocationDatasetSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid allocation dataset: ${issues}`);
  }
  return result.data;
}

export interface AllocationImportResult {
  datasetVersion: string;
  providers: number;
  prefixes: number;
  closedPrevious: number;
}

/**
 * Imports a dataset in one transaction. Idempotent: re-importing the same dataset updates
 * the same rows. Providers are upserted by code, prefixes by (prefix, effectiveFrom).
 */
export async function importAllocationDataset(
  prisma: PrismaClient,
  dataset: AllocationDataset,
): Promise<AllocationImportResult> {
  const effectiveFrom = new Date(`${dataset.effectiveFrom}T00:00:00.000Z`);

  return prisma.$transaction(async (tx) => {
    const providerIds = new Map<string, string>();
    for (const provider of dataset.providers) {
      const row = await tx.networkProvider.upsert({
        where: { code: provider.code },
        create: { code: provider.code, name: provider.name, sourceUrl: dataset.sourceUrl },
        update: { name: provider.name, sourceUrl: dataset.sourceUrl },
        select: { id: true },
      });
      providerIds.set(provider.code, row.id);
    }

    // Full snapshot: allocations still open from an older dataset end where this one starts.
    const closed = await tx.numberPrefix.updateMany({
      where: { effectiveTo: null, effectiveFrom: { lt: effectiveFrom } },
      data: { effectiveTo: effectiveFrom },
    });

    for (const entry of dataset.prefixes) {
      const providerId = providerIds.get(entry.providerCode);
      if (providerId === undefined) {
        throw new Error(`Unknown provider ${entry.providerCode}`);
      }
      const data = {
        providerId,
        sourceUrl: dataset.sourceUrl,
        datasetVersion: dataset.datasetVersion,
        effectiveTo: null,
      };
      await tx.numberPrefix.upsert({
        where: { prefix_effectiveFrom: { prefix: entry.prefix, effectiveFrom } },
        create: { prefix: entry.prefix, effectiveFrom, ...data },
        update: data,
      });
    }

    return {
      datasetVersion: dataset.datasetVersion,
      providers: dataset.providers.length,
      prefixes: dataset.prefixes.length,
      closedPrevious: closed.count,
    };
  });
}
