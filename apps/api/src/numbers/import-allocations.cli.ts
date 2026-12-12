/**
 * Imports a verified NCA allocation dataset:
 *   pnpm --filter @tracegh/api db:import-allocations [path/to/dataset.json]
 * Defaults to the committed dataset. Safe to re-run (idempotent).
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { importAllocationDataset, loadAllocationDataset } from './allocation-dataset.js';

const DEFAULT_DATASET_PATH = 'prisma/allocations/nca-numbering-plan-2021-11.json';

async function main(): Promise<void> {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const databaseUrl = process.env['DATABASE_URL'];
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  const path = resolve(process.argv[2] ?? DEFAULT_DATASET_PATH);
  const dataset = await loadAllocationDataset(path);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const result = await importAllocationDataset(prisma, dataset);
    console.warn(
      `Imported ${result.datasetVersion}: ${String(result.providers)} providers, ${String(result.prefixes)} prefixes, ${String(result.closedPrevious)} earlier allocations closed.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Import failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exit(1);
});
