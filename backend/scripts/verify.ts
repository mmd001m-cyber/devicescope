import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.create({
    data: { email: `verify-${randomUUID()}@devicescope.test`, passwordHash: '!' },
  });
  try {
    const device = await prisma.device.create({
      data: {
        userId: user.id, name: 'tmp', model: 'tmp', androidVersion: '10',
        tokenHash: randomUUID(), settings: { create: {} },
      },
      include: { settings: true },
    });
    const s = device.settings!;
    assert.deepEqual(
      [s.syncIntervalMin, s.locationIntervalMin, s.retentionDays, s.locationEnabled, s.callLogEnabled],
      [240, 15, 30, false, false],
    );
    console.log('OK  default settings');

    const row = { deviceId: device.id, clientEventId: randomUUID(), latitude: 0, longitude: 0, recordedAt: new Date() };
    await prisma.location.create({ data: row });
    await assert.rejects(prisma.location.create({ data: row }), { code: 'P2002' });
    console.log('OK  duplicate event rejected');

    await prisma.consentRecord.create({
      data: { deviceId: device.id, feature: 'location', granted: true, noticeVersion: '1', decidedAt: new Date() },
    });

    await prisma.device.delete({ where: { id: device.id } });
    assert.equal(await prisma.location.count({ where: { deviceId: device.id } }), 0);
    assert.equal(await prisma.consentRecord.count({ where: { deviceId: device.id } }), 0);
    console.log('OK  cascade delete');
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
