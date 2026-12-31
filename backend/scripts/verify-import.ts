import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({
    where: { username: 'ci_import' },
    include: {
      sessions: true, pairingCodes: true, devices: {
        include: { locations: true, events: true, consents: true, permissions: true, settings: true, syncLogs: true },
      },
      orders: { include: { license: true } },
      licenses: true,
      supportTickets: true,
    },
  });
  assert.ok(user, 'imported account exists');
  assert.equal(user.passwordResetRequired, false);
  const legacyResetUser = await prisma.user.findUnique({ where: { username: 'legacy_reset' } });
  assert.ok(legacyResetUser, 'legacy account exists');
  assert.equal(legacyResetUser.passwordResetRequired, true, 'legacy password reset requirement is preserved');
  assert.equal(user.sessions.length, 1);
  assert.equal(user.pairingCodes.length, 1);
  assert.equal(user.devices.length, 1);
  assert.equal(user.orders.length, 1);
  assert.equal(user.licenses.length, 1);
  assert.equal(user.supportTickets.length, 1);

  const snapshot = await prisma.workerStateSnapshot.findUnique({
    where: { id: 'safefam-global-state-v1' },
  });
  assert.ok(snapshot, 'PostgreSQL compatibility snapshot exists');
  assert.match(snapshot.checksum, /^[a-f0-9]{64}$/);
  assert.ok((snapshot.state as any).users.ci_import, 'compatibility snapshot preserves the source Worker account map');

  const device = user.devices[0];
  assert.equal(device.locations.length, 1);
  assert.equal(device.events.length, 1);
  assert.equal(device.consents.length, 2);
  assert.equal((device.syncHistory as unknown[]).length, 1);
  assert.ok(device.settings);
  // OS runtime permissions are not present in the Worker snapshot; never enable capture on import.
  assert.equal(device.settings.locationEnabled, false);
  assert.equal(device.settings.activityEnabled, false);
  assert.equal(device.permissions.every((permission) => permission.granted === false), true);
  assert.equal(user.orders[0].license?.id, user.licenses[0].id);
  console.log('OK  Worker snapshot import preserved account, session, pairing, device, event, order, license and support records');
  console.log('OK  unknown Android OS permissions remain disabled after import');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
