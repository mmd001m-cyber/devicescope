import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const DAY = 86_400_000;
const DEFAULT_DAYS = 30; // same as the schema default

// Deletes collected data older than each device's retentionDays. Consent and audit records are kept.
@Injectable()
export class RetentionCleanup implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  async run(now = Date.now()) {
    const groups = await this.db.userSettings.findMany({ distinct: ['retentionDays'], select: { retentionDays: true } });
    await this.purge({ settings: { is: null } }, DEFAULT_DAYS, now);
    for (const { retentionDays } of groups) await this.purge({ settings: { is: { retentionDays } } }, retentionDays, now);
  }

  private async purge(device: { settings: { is: null | { retentionDays: number } } }, days: number, now: number) {
    const before = new Date(now - days * DAY);
    // usageDate is a calendar date, so compare whole days.
    const beforeDay = new Date(before.toISOString().slice(0, 10));
    await this.db.$transaction([
      this.db.location.deleteMany({ where: { device, recordedAt: { lt: before } } }),
      this.db.activityEvent.deleteMany({ where: { device, occurredAt: { lt: before } } }),
      this.db.appUsage.deleteMany({ where: { device, usageDate: { lt: beforeDay } } }),
      this.db.callLog.deleteMany({ where: { device, occurredAt: { lt: before } } }),
      this.db.syncLog.deleteMany({ where: { device, startedAt: { lt: before } } }),
      this.db.deviceFeatureRecord.deleteMany({ where: { device, occurredAt: { lt: before } } }),
    ]);
  }

  async onModuleInit() {
    await this.run();
    this.timer = setInterval(() => void this.run().catch(() => console.error('Retention cleanup failed')), 3_600_000);
    this.timer.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }
}
