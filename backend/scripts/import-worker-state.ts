import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

type Row = Record<string, any>;
type Snapshot = {
  format?: string;
  exportedAt?: string;
  users: Record<string, Row>;
  sessions?: Record<string, Row>;
  pairCodes?: Record<string, Row>;
  devices?: Record<string, Row>;
  rates?: Record<string, number[]>;
  recoveryOperations?: Record<string, Row>;
  supportTickets?: Record<string, Row>;
  orders?: Record<string, Row>;
  licenses?: Record<string, Row>;
};

const prisma = new PrismaClient();
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const date = (value: unknown, fallback?: Date): Date => {
  const parsed = typeof value === 'number' ? new Date(value) : new Date(String(value ?? ''));
  if (Number.isFinite(parsed.getTime())) return parsed;
  if (fallback) return fallback;
  throw new Error('Snapshot contains an invalid timestamp');
};
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const entries = (value: unknown): [string, Row][] =>
  Object.entries(object(value)).map(([key, item]) => [key, object(item)]);
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === 'object') {
    const record = value as Row;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
const ensureRefs = (snapshot: Snapshot) => {
  const userRows = Object.entries(snapshot.users);
  const users = new Set(userRows.map(([, u]) => u.id));
  if (users.size !== userRows.length) throw new Error('Snapshot contains duplicate account ids');
  for (const [key, user] of userRows) {
    if (!uuid(user.id) || user.username !== key || !/^[a-z][a-z0-9_.]{3,29}$/.test(key) || typeof user.salt !== 'string' || typeof user.passwordHash !== 'string' || (user.passwordResetRequired !== undefined && typeof user.passwordResetRequired !== 'boolean'))
      throw new Error(`Account ${key} has an invalid identity or password record`);
  }
  const orders = new Set(Object.values(snapshot.orders ?? {}).map((o) => o.id));
  const licenses = new Set(Object.values(snapshot.licenses ?? {}).map((l) => l.id));
  for (const [key, session] of entries(snapshot.sessions)) {
    if (!/^[a-f0-9]{64}$/i.test(key) || !users.has(session.userId)) throw new Error(`Session ${key} has an invalid hash or references a missing account`);
  }
  for (const [key, pairing] of entries(snapshot.pairCodes)) {
    if (!/^[a-f0-9]{64}$/i.test(key) || !users.has(pairing.userId)) throw new Error(`Pairing code ${key} has an invalid hash or references a missing account`);
  }
  for (const [key, device] of entries(snapshot.devices)) {
    if (!uuid(device.id) || device.id !== key || !/^[a-f0-9]{64}$/i.test(device.tokenHash) || !users.has(device.userId)) throw new Error(`Device ${key} has an invalid id, token hash or owner`);
    if (device.licenseId && !licenses.has(device.licenseId)) throw new Error(`Device ${key} references a missing license`);
  }
  for (const [key, order] of entries(snapshot.orders)) {
    if (!uuid(order.id) || order.id !== key || !users.has(order.userId)) throw new Error(`Order ${key} has an invalid id or references a missing account`);
    if (order.licenseId && !licenses.has(order.licenseId)) throw new Error(`Order ${key} references a missing license`);
  }
  for (const [key, license] of entries(snapshot.licenses)) {
    if (!uuid(license.id) || license.id !== key || !users.has(license.userId) || !orders.has(license.orderId)) throw new Error(`License ${key} has an invalid id or missing account/order`);
    if (license.redeemedByUserId && !users.has(license.redeemedByUserId)) throw new Error(`License ${key} references a missing redeemer`);
  }
  for (const [key, ticket] of entries(snapshot.supportTickets)) {
    if (!uuid(ticket.id) || ticket.id !== key || !users.has(ticket.userId)) throw new Error(`Support ticket ${key} has an invalid id or references a missing account`);
  }
};

async function main() {
  const file = process.argv[2];
  const apply = process.argv.includes('--apply');
  if (!file) throw new Error('Usage: npm run db:import-worker-state -- <snapshot.json> [--apply]');
  if (process.env.NODE_ENV === 'production') throw new Error('This import utility is disabled in production');
  const raw = await readFile(file);
  const checksum = createHash('sha256').update(raw).digest('hex');
  const snapshot = JSON.parse(raw.toString('utf8')) as Snapshot;
  if (!snapshot || snapshot.format !== 'devicescope-worker-state-v1' || !snapshot.users || typeof snapshot.users !== 'object' || Array.isArray(snapshot.users))
    throw new Error('Snapshot is not a supported DeviceScope Worker state export');
  snapshot.sessions ??= {};
  snapshot.pairCodes ??= {};
  snapshot.devices ??= {};
  snapshot.rates ??= {};
  snapshot.recoveryOperations ??= {};
  snapshot.supportTickets ??= {};
  snapshot.orders ??= {};
  snapshot.licenses ??= {};
  const { format: _format, exportedAt: _exportedAt, ...workerState } = snapshot;

  // Recovery retry records temporarily contain the newly-issued raw recovery code.
  // Never copy that short-lived plaintext into the relational database.
  if (Object.keys(snapshot.recoveryOperations).length > 0)
    throw new Error('Import paused: wait until all recovery operations expire, then export a fresh snapshot');
  ensureRefs(snapshot);

  const counts = {
    users: Object.keys(snapshot.users).length,
    sessions: Object.keys(snapshot.sessions).length,
    pairingCodes: Object.keys(snapshot.pairCodes).length,
    devices: Object.keys(snapshot.devices).length,
    orders: Object.keys(snapshot.orders).length,
    licenses: Object.keys(snapshot.licenses).length,
    supportTickets: Object.keys(snapshot.supportTickets).length,
    rateLimitBuckets: Object.keys(snapshot.rates).length,
    locationEvents: Object.values(snapshot.devices).reduce((n, d) => n + (Array.isArray(d.records) ? d.records.filter((r: Row) => r?.feature === 'location').length : 0), 0),
    activityEvents: Object.values(snapshot.devices).reduce((n, d) => n + (Array.isArray(d.records) ? d.records.filter((r: Row) => r?.feature === 'activity').length : 0), 0),
  };
  const report = { mode: apply ? 'apply' : 'dry-run', checksum, counts, recoveryOperations: 0 };
  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
    console.log('Dry run only. No database rows were written. Add --apply to import into an empty staging database.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    const existingCounts = await Promise.all([
      tx.user.count(), tx.session.count(), tx.pairingCode.count(), tx.device.count(),
      tx.app.count(), tx.appUsage.count(), tx.location.count(), tx.callLog.count(),
      tx.activityEvent.count(), tx.syncLog.count(), tx.userPermission.count(),
      tx.userSettings.count(), tx.consentRecord.count(), tx.auditLog.count(),
      tx.order.count(), tx.licenseRecord.count(), tx.supportTicket.count(),
      tx.recoveryOperation.count(), tx.rateLimitBucket.count(), tx.workerStateSnapshot.count(),
    ]);
    if (existingCounts.some((count) => count > 0))
      throw new Error('Target database is not empty; import is allowed only into a completely fresh staging database');

    const now = new Date();
    const users = Object.values(snapshot.users).map((u) => {
      if (!uuid(u.id) || typeof u.username !== 'string' || typeof u.passwordHash !== 'string' || typeof u.salt !== 'string')
        throw new Error('Snapshot contains an invalid user record');
      return {
        id: u.id, username: u.username, email: null, passwordSalt: u.salt,
        passwordHash: u.passwordHash, demoUsedAt: u.demoUsedAt ? date(u.demoUsedAt) : null,
        passwordResetRequired: u.passwordResetRequired === true,
        createdAt: u.createdAt ? date(u.createdAt) : now,
      };
    });
    if (users.length) await tx.user.createMany({ data: users });

    const orders = entries(snapshot.orders).map(([id, o]) => ({
      id, userId: o.userId, username: o.username, planId: o.planId, seats: o.seats,
      termDays: o.termDays, amountMinor: o.amountMinor == null ? null : BigInt(o.amountMinor),
      currency: o.currency ?? null, status: o.status, paymentReference: o.paymentReference ?? null,
      createdAt: date(o.createdAt, now), updatedAt: date(o.updatedAt, now),
    }));
    if (orders.length) await tx.order.createMany({ data: orders });

    const licenses = entries(snapshot.licenses).map(([id, l]) => ({
      id, orderId: l.orderId, userId: l.userId, planId: l.planId, seats: l.seats,
      termDays: l.termDays, issuedAt: date(l.issuedAt, now), expiresAt: date(l.expiresAt, now),
      redeemedAt: l.redeemedAt ? date(l.redeemedAt) : null, redeemedByUserId: l.redeemedByUserId ?? null,
    }));
    if (licenses.length) await tx.licenseRecord.createMany({ data: licenses });

    const deviceRows = entries(snapshot.devices).map(([id, d]) => ({
      id, userId: d.userId, owner: d.owner ?? '', name: d.name, model: d.model,
      androidVersion: d.androidVersion, tokenHash: d.tokenHash, demo: d.demo === true,
      licenseId: d.licenseId ?? null, demoStartedAt: d.demoStartedAt ? date(d.demoStartedAt) : null,
      demoEndsAt: d.demoEndsAt ? date(d.demoEndsAt) : null,
      lastSeenAt: date(d.lastSeenAt, now), lastSyncAt: d.lastSyncAt ? date(d.lastSyncAt) : null,
      revokedAt: d.revokedAt ? date(d.revokedAt) : null,
      emergencyMode: d.emergencyMode === true,
      emergencyRequestedAt: d.emergencyRequestedAt ? date(d.emergencyRequestedAt) : null,
      emergencyCommandId: d.emergencyCommandId ?? null,
      emergencyAcknowledgedAt: d.emergencyAcknowledgedAt ? date(d.emergencyAcknowledgedAt) : null,
      consents: d.consents ?? {}, records: Array.isArray(d.records) ? d.records : [],
      seenIds: Array.isArray(d.seenIds) ? d.seenIds : [], batches: Array.isArray(d.batches) ? d.batches : [],
      syncHistory: Array.isArray(d.syncLogs) ? d.syncLogs : [],
    }));
    if (deviceRows.length) await tx.device.createMany({ data: deviceRows as any });

    const sessions = entries(snapshot.sessions).map(([hash, s]) => ({
      id: randomUUID(), userId: s.userId, refreshHash: hash, expiresAt: date(s.expiresAt),
    }));
    if (sessions.length) await tx.session.createMany({ data: sessions });

    const pairings = entries(snapshot.pairCodes).map(([hash, p]) => ({
      codeHash: hash, userId: p.userId, demo: p.demo === true, expiresAt: date(p.expiresAt),
    }));
    if (pairings.length) await tx.pairingCode.createMany({ data: pairings });

    const tickets = entries(snapshot.supportTickets).map(([id, t]) => ({
      id, userId: t.userId, username: t.username, subject: t.subject, message: t.message,
      status: t.status, reply: t.reply ?? null, createdAt: date(t.createdAt, now), updatedAt: date(t.updatedAt, now),
    }));
    if (tickets.length) await tx.supportTicket.createMany({ data: tickets });



    const consentRows = entries(snapshot.devices).flatMap(([deviceId, d]) =>
      Object.entries(object(d.consents)).map(([feature, consent]) => ({
        id: randomUUID(), deviceId, feature, granted: consent.granted === true,
        noticeVersion: String(consent.noticeVersion ?? 'legacy'), decidedAt: date(consent.decidedAt, now),
      })));
    if (consentRows.length) await tx.consentRecord.createMany({ data: consentRows });

    const permissionRows = entries(snapshot.devices).flatMap(([deviceId, d]) =>
      Object.entries(object(d.consents)).map(([permission, consent]) => ({
        deviceId, permission, granted: false, enabledByOwner: consent.granted === true,
        updatedAt: date(consent.decidedAt, now),
      })));
    if (permissionRows.length) await tx.userPermission.createMany({ data: permissionRows });

    const settingsRows = entries(snapshot.devices).map(([deviceId]) => ({
      deviceId, locationEnabled: false, activityEnabled: false, callLogEnabled: false, updatedAt: now,
    }));
    if (settingsRows.length) await tx.userSettings.createMany({ data: settingsRows });

    const locations = entries(snapshot.devices).flatMap(([deviceId, d]) =>
      (Array.isArray(d.records) ? d.records : []).filter((r: Row) =>
        r?.feature === 'location' && uuid(r.clientEventId) && Number.isFinite(r.latitude) && Number.isFinite(r.longitude)
      ).map((r: Row) => ({
        id: randomUUID(), deviceId, clientEventId: r.clientEventId,
        latitude: r.latitude, longitude: r.longitude, accuracyM: r.accuracyM ?? null,
        recordedAt: date(r.recordedAt),
      })));
    if (locations.length) await tx.location.createMany({ data: locations, skipDuplicates: true });

    const activityEvents = entries(snapshot.devices).flatMap(([deviceId, d]) =>
      (Array.isArray(d.records) ? d.records : []).filter((r: Row) =>
        r?.feature === 'activity' && uuid(r.clientEventId) && typeof r.type === 'string'
      ).map((r: Row) => ({
        id: randomUUID(), deviceId, clientEventId: r.clientEventId,
        type: r.type, payload: r, occurredAt: date(r.occurredAt ?? r.recordedAt),
      })));
    if (activityEvents.length) await tx.activityEvent.createMany({ data: activityEvents as any, skipDuplicates: true });

    const rateLimits = entries(snapshot.rates).map(([key, timestamps]) => ({
      key, timestamps: Array.isArray(timestamps) ? timestamps : [], updatedAt: now,
    }));
    if (rateLimits.length) await tx.rateLimitBucket.createMany({ data: rateLimits as any });

    const stateChecksum = createHash('sha256').update(canonicalJson(workerState)).digest('hex');
    await tx.workerStateSnapshot.create({
      data: {
        id: 'safefam-global-state-v1',
        state: workerState as any,
        checksum: stateChecksum,
      },
    });
  }, { isolationLevel: 'Serializable', timeout: 120_000 });

  console.log(JSON.stringify(report, null, 2));
  console.log('Import committed. Keep the Durable Object snapshot unchanged until independent row-count and checksum reconciliation is complete.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
