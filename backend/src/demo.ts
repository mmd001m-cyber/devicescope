import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

export const DEMO_MS = 3 * 60_000; // monitoring window
export const DEMO_UPLOAD_GRACE_MS = 60_000; // late upload of records made inside the window
export const DEMO_KEEP_MS = 60 * 60_000; // results stay visible this long, then are deleted

export const inDemoWindow = (endsAt: Date | null, ms: number) =>
  !!endsAt && ms <= endsAt.getTime() && ms >= endsAt.getTime() - DEMO_MS;

@Injectable()
export class DemoCleanup implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
  async run(now = Date.now()) {
    const device = { demo: true, demoEndsAt: { lt: new Date(now - DEMO_KEEP_MS) } };
    await this.db.$transaction([
      this.db.location.deleteMany({ where: { device } }),
      this.db.activityEvent.deleteMany({ where: { device } }),
      this.db.syncLog.deleteMany({ where: { device } }),
      this.db.userSettings.updateMany({ where: { device }, data: { locationEnabled: false, activityEnabled: false } }),
    ]);
  }
  async onModuleInit() {
    await this.run();
    this.timer = setInterval(() => void this.run().catch(() => console.error('Demo cleanup failed')), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }
}
