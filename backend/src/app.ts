import 'reflect-metadata';
import { Module, OnApplicationShutdown } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { allowedOrigins, AuthController, AuthGuard, SessionCleanup } from './auth';
import { Envelope, Errors } from './common';
import { AgentController, DeviceGuard, DeviceSettingsController, PairingController } from './device';
import { DeviceDataController } from './data';
import { DeviceFeatureDataController, FeatureCatalogController, AgentFeatureController } from './features';
import { LicenseController } from './licensing-api';
import { DevicesController } from './devices';
import { DemoCleanup } from './demo';
import { RetentionCleanup } from './retention';

class PrismaShutdown implements OnApplicationShutdown {
  constructor(private db: PrismaClient) {}
  async onApplicationShutdown() { await this.db.$disconnect(); }
}

export async function createApp() {
  const db = new PrismaClient();
  @Module({
    controllers: [AuthController, DevicesController, DeviceDataController, DeviceFeatureDataController, FeatureCatalogController, AgentFeatureController, LicenseController, PairingController, DeviceSettingsController, AgentController],
    providers: [
      { provide: PrismaClient, useValue: db }, AuthGuard, DeviceGuard, SessionCleanup, RetentionCleanup, DemoCleanup,
      { provide: PrismaShutdown, useFactory: () => new PrismaShutdown(db) },
    ],
  })
  class AppModule {}

  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'], abortOnError: false });
  const proxies = process.env.TRUST_PROXY; // explicit IPs or CIDRs of the reverse proxy
  if (proxies) app.getHttpAdapter().getInstance().set('trust proxy', proxies.split(',').map((p) => p.trim()));
  app.enableCors({ origin: allowedOrigins(), credentials: true, allowedHeaders: ['content-type', 'x-requested-with'] });
  app.setGlobalPrefix('api/v1');
  app.useGlobalInterceptors(new Envelope());
  app.useGlobalFilters(new Errors());
  return { app, db };
}
