import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  ConsentRequiredError,
  listOwnedDevices,
  recordConsentedLocation,
  recordConsentDecision,
} from '../src/services/device-access';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.create({
    data: { username: `verify_${randomUUID().replace(/-/g, '').slice(0, 16)}`, email: `verify-${randomUUID()}@devicescope.test`, passwordSalt: '', passwordHash: '!', passwordResetRequired: true },
  });
  const otherUser = await prisma.user.create({
    data: { username: `verifyother_${randomUUID().replace(/-/g, '').slice(0, 15)}`, email: `verify-other-${randomUUID()}@devicescope.test`, passwordSalt: '', passwordHash: '!' },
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
      [s.syncIntervalMin, s.locationIntervalMin, s.retentionDays, s.locationEnabled, s.activityEnabled, s.callLogEnabled],
      [240, 15, 30, false, false, false],
    );
    console.log('OK  default settings');

    const owned = await listOwnedDevices(prisma, user.id);
    assert.equal(owned.length, 1);
    assert.equal('tokenHash' in owned[0], false);
    assert.equal((await listOwnedDevices(prisma, otherUser.id)).length, 0);
    console.log('OK  tenant-scoped device listing without token disclosure');

    const event = {
      ownerUserId: user.id,
      deviceId: device.id,
      clientEventId: randomUUID(),
      latitude: 35.6892,
      longitude: 51.389,
      accuracyM: 15,
      recordedAt: new Date(),
    };
    await assert.rejects(recordConsentedLocation(prisma, event), ConsentRequiredError);
    console.log('OK  location denied without explicit consent');

    const sameDecisionTime = new Date(Date.now() + 1000);
    const granted = await recordConsentDecision(prisma, {
      ownerUserId: user.id, deviceId: device.id, feature: 'location',
      granted: true, osPermissionGranted: true, noticeVersion: '1',
      decidedAt: sameDecisionTime,
    });
    assert.equal(granted.effective, true);
    await assert.rejects(recordConsentedLocation(prisma, event), ConsentRequiredError);
    const consentedEvent = { ...event, clientEventId: randomUUID(), recordedAt: new Date(sameDecisionTime.getTime() + 1) };
    const first = await recordConsentedLocation(prisma, consentedEvent);
    const duplicate = await recordConsentedLocation(prisma, consentedEvent);
    assert.equal(first.created, true);
    assert.equal(duplicate.created, false);
    assert.equal(await prisma.location.count({ where: { deviceId: device.id } }), 1);
    console.log('OK  consent and OS permission required; duplicate location event is idempotent');

    const revoked = await recordConsentDecision(prisma, {
      ownerUserId: user.id, deviceId: device.id, feature: 'location',
      granted: false, osPermissionGranted: true, noticeVersion: '1',
      decidedAt: sameDecisionTime,
    });
    assert.equal(revoked.effective, false);
    assert.ok(revoked.consent.decidedAt.getTime() > sameDecisionTime.getTime());
    const latestConsent = await prisma.consentRecord.findFirstOrThrow({
      where: { deviceId: device.id, feature: 'location' },
      orderBy: { decidedAt: 'desc' },
    });
    assert.equal(latestConsent.granted, false);
    await assert.rejects(recordConsentedLocation(prisma, {
      ...event, clientEventId: randomUUID(), recordedAt: new Date(),
    }), ConsentRequiredError);
    console.log('OK  consent withdrawal immediately disables location writes');

    await assert.rejects(recordConsentDecision(prisma, {
      ownerUserId: otherUser.id, deviceId: device.id, feature: 'location',
      granted: true, osPermissionGranted: true, noticeVersion: '1',
    }), { name: 'DeviceAccessError' });
    console.log('OK  cross-account consent mutation rejected');

    const concurrentDecisionTime = new Date(Date.now() + 2000);
    const concurrentDecisions = await Promise.all([
      recordConsentDecision(prisma, {
        ownerUserId: user.id, deviceId: device.id, feature: 'activity',
        granted: true, osPermissionGranted: true, noticeVersion: '1',
        decidedAt: concurrentDecisionTime,
      }),
      recordConsentDecision(prisma, {
        ownerUserId: user.id, deviceId: device.id, feature: 'activity',
        granted: false, osPermissionGranted: true, noticeVersion: '1',
        decidedAt: concurrentDecisionTime,
      }),
    ]);
    const latestConcurrentDecision = await prisma.consentRecord.findFirstOrThrow({
      where: { deviceId: device.id, feature: 'activity' },
      orderBy: { decidedAt: 'desc' },
    });
    const laterResult = concurrentDecisions[0].consent.decidedAt > concurrentDecisions[1].consent.decidedAt
      ? concurrentDecisions[0]
      : concurrentDecisions[1];
    assert.equal(latestConcurrentDecision.id, laterResult.consent.id);
    assert.equal(
      (await prisma.userSettings.findUniqueOrThrow({ where: { deviceId: device.id } })).activityEnabled,
      laterResult.effective,
    );
    console.log('OK  concurrent consent decisions serialize with deterministic latest state');

    const activityGranted = await recordConsentDecision(prisma, {
      ownerUserId: user.id, deviceId: device.id, feature: 'activity',
      granted: true, osPermissionGranted: true, noticeVersion: '1',
    });
    assert.equal(activityGranted.effective, true);
    assert.equal((await prisma.userSettings.findUniqueOrThrow({ where: { deviceId: device.id } })).activityEnabled, true);
    const activityRevoked = await recordConsentDecision(prisma, {
      ownerUserId: user.id, deviceId: device.id, feature: 'activity',
      granted: false, osPermissionGranted: true, noticeVersion: '1',
    });
    assert.equal(activityRevoked.effective, false);
    assert.equal((await prisma.userSettings.findUniqueOrThrow({ where: { deviceId: device.id } })).activityEnabled, false);
    console.log('OK  app activity collection requires and respects explicit consent');

    await prisma.device.delete({ where: { id: device.id } });
    assert.equal(await prisma.location.count({ where: { deviceId: device.id } }), 0);
    assert.equal(await prisma.consentRecord.count({ where: { deviceId: device.id } }), 0);
    console.log('OK  cascade delete');
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.user.delete({ where: { id: otherUser.id } });
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
