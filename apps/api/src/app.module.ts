import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { JobStatusModule } from './common/job-status.service.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AUTH_RATE_LIMITED_KEY } from './auth/decorators/auth-rate-limit.decorator.js';
import { AuthGuard } from './auth/guards/auth.guard.js';
import { CsrfGuard } from './auth/guards/csrf.guard.js';
import { RolesGuard } from './auth/guards/roles.guard.js';
import { AppThrottlerGuard } from './common/app-throttler.guard.js';
import { ConfigModule } from './config/config.module.js';
import type { AppConfig } from './config/env.js';
import { HealthModule } from './health/health.module.js';
import { LostDevicesModule } from './lost-devices/lost-devices.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { NumbersModule } from './numbers/numbers.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { SimulationModule } from './simulation/simulation.module.js';
import { SharingModule } from './sharing/sharing.module.js';
import { UsersModule } from './users/users.module.js';

const ONE_MINUTE_MS = 60_000;

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        // In-memory throttling is sufficient for the single-instance POC (no Redis).
        ThrottlerModule.forRoot({
          throttlers: [
            { name: 'default', ttl: ONE_MINUTE_MS, limit: config.RATE_LIMIT_PER_MINUTE },
            {
              name: 'auth',
              ttl: ONE_MINUTE_MS,
              limit: config.AUTH_RATE_LIMIT_PER_MINUTE,
              skipIf: (context) =>
                Reflect.getMetadata(AUTH_RATE_LIMITED_KEY, context.getHandler()) !== true,
            },
          ],
        }),
        PrismaModule,
        JobStatusModule,
        AuditModule,
        NotificationsModule,
        AuthModule,
        UsersModule,
        AdminModule,
        NumbersModule,
        SharingModule,
        LostDevicesModule,
        ReportsModule,
        SimulationModule,
        DashboardModule,
        HealthModule,
      ],
      // Guard order: rate limit -> CSRF -> authentication -> role authorization.
      providers: [
        { provide: APP_GUARD, useClass: AppThrottlerGuard },
        { provide: APP_GUARD, useExisting: CsrfGuard },
        { provide: APP_GUARD, useExisting: AuthGuard },
        { provide: APP_GUARD, useExisting: RolesGuard },
      ],
    };
  }
}
