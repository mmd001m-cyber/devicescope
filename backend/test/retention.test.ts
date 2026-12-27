import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';
import { RetentionCleanup } from '../src/retention';

test('retention deletes only data older than each device setting', async () => {
  const { app, db } = await createApp();
  await app.init();
  const name = `r_${randomUUID().slice(0, 8)}`;
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  const day = (days: number) => new Date(ago(days).toISOString().slice(0, 10));
  try {
    const user = await db.user.create({ data: { username: name, passwordHash: '!login-disabled' } });
    const make = (settings?: { retentionDays: number }) => db.device.create({
      data: { userId: user.id, name: 'R', model: 'm', androidVersion: '10', tokenHash: randomUUID(), ...(settings && { settings: { create: settings } }) },
    });
    const short = await make({ retentionDays: 7 });
    const fallback = await make(); // no settings row: 30 days
    const long = await make({ retentionDays: 90 });
    for (const { id: deviceId } of [short, fallback, long]) {
      for (const age of [1, 10, 40]) {
        await db.location.create({ data: { deviceId, clientEventId: randomUUID(), latitude: 0, longitude: 0, recordedAt: ago(age) } });
        await db.activityEvent.create({ data: { deviceId, clientEventId: randomUUID(), type: 'boot', payload: {}, occurredAt: ago(age) } });
        await db.appUsage.create({ data: { deviceId, packageName: 'com.example.a', usageDate: day(age), timezone: 'UTC', foregroundMs: 1 } });
        await db.syncLog.create({ data: { deviceId, batchId: randomUUID(), status: 'success', startedAt: ago(age) } });
      }
      await db.consentRecord.create({ data: { deviceId, feature: 'location', granted: true, noticeVersion: '1', decidedAt: ago(100) } });
    }
    await app.get(RetentionCleanup).run();
    for (const [device, kept] of [[short, 1], [fallback, 2], [long, 3]] as const) {
      const where = { deviceId: device.id };
      assert.equal(await db.location.count({ where }), kept);
      assert.equal(await db.activityEvent.count({ where }), kept);
      assert.equal(await db.appUsage.count({ where }), kept);
      assert.equal(await db.syncLog.count({ where }), kept);
      assert.equal(await db.consentRecord.count({ where }), 1);
    }
  } finally {
    await db.user.deleteMany({ where: { username: name } });
    await app.close();
  }
});
