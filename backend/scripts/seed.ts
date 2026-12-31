import { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';

const prisma = new PrismaClient();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
// Deterministic UUID, so running the seed again adds no duplicate events.
const uid = (s: string) => {
  const h = sha(s);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed is for test databases only');
  const user = await prisma.user.upsert({
    where: { username: 'demo_devicescope' },
    update: {},
    create: { username: 'demo_devicescope', email: 'demo@devicescope.test', passwordSalt: '', passwordHash: '!login-disabled', passwordResetRequired: true },
  });
  const deviceId = uid('demo-device');
  await prisma.device.upsert({
    where: { id: deviceId },
    update: {},
    create: {
      id: deviceId, userId: user.id, name: 'Test A11', model: 'SM-A115F',
      androidVersion: '10', tokenHash: sha('demo-token'), settings: { create: {} },
    },
  });
  const apps = [['com.example.browser', 'Browser'], ['com.example.chat', 'Chat']];
  await prisma.app.createMany({
    data: apps.map(([packageName, label]) => ({ deviceId, packageName, label })),
    skipDuplicates: true,
  });
  const today = new Date(new Date().toISOString().slice(0, 10));
  await prisma.appUsage.createMany({
    data: Array.from({ length: 7 }, (_, d) => apps.map(([packageName], i) => ({
      deviceId, packageName, timezone: 'Asia/Tehran',
      usageDate: new Date(today.getTime() - d * 86_400_000),
      foregroundMs: BigInt((20 + d * 3 + i * 10) * 60_000),
    }))).flat(),
    skipDuplicates: true,
  });
  const at = (n: number) => new Date(Date.now() - n * 15 * 60_000);
  await prisma.location.createMany({
    data: Array.from({ length: 8 }, (_, n) => ({
      deviceId, clientEventId: uid(`loc-${n}`), latitude: 35.6892 + n * 0.001,
      longitude: 51.389 + n * 0.001, accuracyM: 20, recordedAt: at(n),
    })),
    skipDuplicates: true,
  });
  await prisma.activityEvent.createMany({
    data: Array.from({ length: 5 }, (_, n) => ({
      deviceId, clientEventId: uid(`evt-${n}`), type: 'sync', payload: { test: true }, occurredAt: at(n),
    })),
    skipDuplicates: true,
  });
  console.log('Seed done');
}

main().finally(() => prisma.$disconnect());
