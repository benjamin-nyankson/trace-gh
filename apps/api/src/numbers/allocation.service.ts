import { Injectable } from '@nestjs/common';
import type { NetworkProviderDto, OriginalAllocationDto } from '@tracegh/types';
import { PrismaService } from '../prisma/prisma.service.js';

/** Every leading substring of the number, longest first: "241234567" -> ["241234567", …, "2"]. */
export function candidatePrefixes(nationalSignificantNumber: string): string[] {
  const candidates: string[] = [];
  for (let length = nationalSignificantNumber.length; length >= 1; length -= 1) {
    candidates.push(nationalSignificantNumber.slice(0, length));
  }
  return candidates;
}

/** Original range allocation from imported, versioned NCA datasets. */
@Injectable()
export class AllocationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Longest applicable prefix in force at `at`. Returns null (UNKNOWN) when no imported
   * dataset covers the number: nothing is guessed.
   */
  async findOriginalAllocation(
    nationalSignificantNumber: string,
    at: Date = new Date(),
  ): Promise<OriginalAllocationDto | null> {
    const rows = await this.prisma.numberPrefix.findMany({
      where: {
        prefix: { in: candidatePrefixes(nationalSignificantNumber) },
        effectiveFrom: { lte: at },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
      },
      include: { provider: { select: { code: true, name: true } } },
    });
    const best = rows.reduce<(typeof rows)[number] | undefined>(
      (current, row) =>
        current === undefined ||
        row.prefix.length > current.prefix.length ||
        (row.prefix.length === current.prefix.length && row.effectiveFrom > current.effectiveFrom)
          ? row
          : current,
      undefined,
    );
    if (!best) {
      return null;
    }
    return {
      providerCode: best.provider.code,
      providerName: best.provider.name,
      prefix: best.prefix,
      sourceUrl: best.sourceUrl,
      datasetVersion: best.datasetVersion,
    };
  }

  /** Version of the dataset currently in force, or null when none has been imported. */
  async currentDatasetVersion(at: Date = new Date()): Promise<string | null> {
    const row = await this.prisma.numberPrefix.findFirst({
      where: {
        effectiveFrom: { lte: at },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
      },
      orderBy: [{ effectiveFrom: 'desc' }, { datasetVersion: 'desc' }],
      select: { datasetVersion: true },
    });
    return row?.datasetVersion ?? null;
  }

  /** Allocation metadata per provider (public NCA data; no subscriber information). */
  async listProviders(): Promise<NetworkProviderDto[]> {
    const providers = await this.prisma.networkProvider.findMany({
      orderBy: { name: 'asc' },
      include: { prefixes: { orderBy: [{ prefix: 'asc' }, { effectiveFrom: 'asc' }] } },
    });
    return providers.map((provider) => ({
      code: provider.code,
      name: provider.name,
      sourceUrl: provider.sourceUrl,
      prefixes: provider.prefixes.map((prefix) => ({
        prefix: prefix.prefix,
        effectiveFrom: prefix.effectiveFrom.toISOString(),
        effectiveTo: prefix.effectiveTo?.toISOString() ?? null,
        datasetVersion: prefix.datasetVersion,
      })),
    }));
  }
}
