import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Load apps/api/.env for CLI commands (migrate, seed) when present; never committed.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node --enable-source-maps dist/prisma/seed.js',
  },
  // `prisma generate` does not need a database; migrate/seed commands require DATABASE_URL.
  datasource: { url: process.env['DATABASE_URL'] ?? '' },
});
