import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { parseConfig } from './config/env.js';

async function bootstrap(): Promise<void> {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const config = parseConfig(process.env);

  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    bufferLogs: false,
  });
  configureApp(app, config);
  await app.listen(config.PORT, config.HOST);

  // Log the port only; never log connection strings or secrets.
  new Logger('Bootstrap').log(`TraceGH API listening on port ${String(config.PORT)}`);
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup error';
  console.error(`TraceGH API failed to start: ${message}`);
  process.exit(1);
});
