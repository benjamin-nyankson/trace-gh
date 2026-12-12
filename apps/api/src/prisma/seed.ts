/**
 * Synthetic development seed. Creates demo accounts on the reserved `.test` domain only.
 * - Refuses to run when NODE_ENV=production.
 * - The demo password comes from SEED_USER_PASSWORD (never committed); there is no default.
 * - Does NOT seed number-allocation data: NCA allocations come only from the verified dataset
 *   via `pnpm --filter @tracegh/api db:import-allocations` (no fabricated allocation table).
 * Idempotent: re-running updates the same accounts.
 */
import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { ACCOUNT_LIMITS } from '@tracegh/constants';
import { PasswordService } from '../auth/password.service.js';
import { PrismaClient, type Role } from '../generated/prisma/client.js';

const DEMO_USERS: { email: string; displayName: string; role: Role }[] = [
  { email: 'admin@tracegh.test', displayName: 'Demo Admin', role: 'ADMIN' },
  { email: 'moderator@tracegh.test', displayName: 'Demo Moderator', role: 'MODERATOR' },
  { email: 'ama@tracegh.test', displayName: 'Ama (demo)', role: 'USER' },
  { email: 'kofi@tracegh.test', displayName: 'Kofi (demo)', role: 'USER' },
];

async function main(): Promise<void> {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('Refusing to seed synthetic accounts in production');
  }
  const databaseUrl = process.env['DATABASE_URL'];
  const password = process.env['SEED_USER_PASSWORD'];
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  if (!password || password.length < ACCOUNT_LIMITS.passwordMinLength) {
    throw new Error(
      `SEED_USER_PASSWORD is required (at least ${String(ACCOUNT_LIMITS.passwordMinLength)} characters)`,
    );
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const passwordHash = await new PasswordService().hash(password);
    for (const user of DEMO_USERS) {
      await prisma.user.upsert({
        where: { email: user.email },
        create: { ...user, passwordHash, verifiedAt: new Date() },
        update: { displayName: user.displayName, role: user.role, passwordHash, status: 'ACTIVE' },
      });
    }
    console.warn(`Seeded ${String(DEMO_USERS.length)} synthetic demo accounts (*.tracegh.test).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Seed failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exit(1);
});
