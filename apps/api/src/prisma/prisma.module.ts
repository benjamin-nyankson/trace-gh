import { Global, Module } from '@nestjs/common';
import { DATABASE_HEALTH } from '../database/database-health.js';
import { PrismaDatabaseHealth } from './prisma-database-health.js';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService, { provide: DATABASE_HEALTH, useClass: PrismaDatabaseHealth }],
  exports: [PrismaService, DATABASE_HEALTH],
})
export class PrismaModule {}
