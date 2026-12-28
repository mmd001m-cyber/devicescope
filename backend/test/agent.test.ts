import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';
import { lockDevice } from '../src/lock';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const now = () => new Date().toISOString();
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const day = (n: number) => daysAgo(n).toISOString().slice(0, 10);
const point = (recordedAt = now()) => ({ clientEventId: randomUUID(), recordedAt, latitude: 35, longitude: 51 });
const usage = (date: string, foregroundMs = 1000) => ({ packageName: 'com.example.app', date, timezone: 'UTC', foregroundMs });

async function setup() {
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const call = async (method: string, path: string, headers: Record<string, string> = {}, body?: object) => {
    const r = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });
    return { status: r.status, data: ((await r.json()) as any).data };
  };
  const token = randomBytes(32).toString('hex');
  const user = await db.user.create({ data: { username: `t_${randomUUID().slice(0, 8)}`, passwordHash: '!' } });
  await db.featureEntitlement.createMany({ data: ['appUsage', 'location', 'activity', 'screen', 'microphone', 'camera', 'files', 'gallery', 'sms', 'callLog', 'contacts', 'deviceInfo', 'appInventory', 'notifications', 'deviceManagement'].map((feature) => ({ userId: user.id, feature, enabled: true, startsAt: daysAgo(1) })) });
  await db.session.create({ data: { userId: user.id, refreshHash: sha(token), expiresAt: new Date(Date.now() + 60_000) } });
  const owner = { cookie: `ds_session=${token}`, 'x-requested-with': 'devicescope' };
  const code = async () => (await call('POST', '/devices/pairing-code', owner)).data.code as string;
  const redeem = (c: string) => call('POST', '/pairing', {}, { code: c, name: 'd', model: 'm', androidVersion: '10' });
  const device = async () => {
    const { deviceId, token } = (await redeem(await code())).data;
    const auth = { authorization: `Bearer ${token}` };
    return {
      deviceId: deviceId as string, token: token as string, auth,
      consent: (feature: string, granted: boolean) => call('POST', '/agent/consent', auth, { feature, granted, noticeVersion: '1' }),
      sync: (body: object, batchId: string = randomUUID()) => call('POST', '/agent/sync', auth, { batchId, ...body }),
    };
  };
  const close = async () => {
    await db.user.delete({ where: { id: user.id } });
    await app.close();
  };
  return { db, call, owner, user, code, redeem, device, close };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
const scenario = (name: string, run: (c: Ctx) => Promise<void>) =>
  test(name, async () => {
    const c = await setup();
    try { await run(c); } finally { await c.close(); }
  });

scenario('expired pairing code is rejected', async (c) => {
  const code = await c.code();
  await c.db.pairingCode.updateMany({ where: { userId: c.user.id }, data: { expiresAt: daysAgo(1) } });
  assert.equal((await c.redeem(code)).status, 401);
});
scenario('concurrent use of one code creates one device', async (c) => {
  const code = await c.code();
  const results = await Promise.all([c.redeem(code), c.redeem(code)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 401]);
  assert.equal(await c.db.device.count({ where: { userId: c.user.id } }), 1);
});
scenario('raw token is not stored; revocation works', async (c) => {
  const d = await c.device();
  const row = await c.db.device.findUniqueOrThrow({ where: { id: d.deviceId } });
  assert.equal(row.tokenHash, sha(d.token));
  assert.ok(!JSON.stringify(row).includes(d.token));
  await c.call('POST', `/devices/${d.deviceId}/revoke-token`, c.owner);
  assert.equal((await d.sync({})).status, 401);
});
scenario('all three features: off, on, revoked, and time windows', async (c) => {
  const d = await c.device();
  const body = () => ({
    usage: [usage(day(1))], locations: [point()],
    events: [{ clientEventId: randomUUID(), occurredAt: now(), type: 'boot', payload: {} }],
  });
  const whileOff = point();
  assert.equal((await d.sync(body())).data.rejected, 3);
  for (const f of ['appUsage', 'location', 'activity']) await d.consent(f, true);
  await c.db.consentRecord.updateMany({ where: { deviceId: d.deviceId, feature: 'appUsage' }, data: { decidedAt: daysAgo(3) } });
  assert.equal((await d.sync(body())).data.accepted, 3);
  assert.equal((await d.sync({ locations: [whileOff] })).data.rejected, 1); // recorded before consent
  for (const f of ['appUsage', 'location', 'activity']) await d.consent(f, false);
  assert.equal((await d.sync(body())).data.rejected, 3);
  await new Promise((r) => setTimeout(r, 20));
  const gap = point();
  await new Promise((r) => setTimeout(r, 20));
  await d.consent('location', true);
  await d.consent('appUsage', true);
  assert.equal((await d.sync({ locations: [gap] })).data.rejected, 1); // recorded while revoked
  assert.equal((await d.sync({ usage: [usage(day(0))] })).data.rejected, 1); // day was partly revoked
});
scenario('repeated app usage, invalid dates and values', async (c) => {
  const d = await c.device();
  await d.consent('appUsage', true);
  await c.db.consentRecord.updateMany({ where: { deviceId: d.deviceId }, data: { decidedAt: daysAgo(3) } });
  const send = async (ms: number) => (await d.sync({ usage: [usage(day(1), ms)] })).data;
  assert.equal((await send(1000)).accepted, 1);
  assert.equal((await send(1000)).duplicates, 1);
  assert.equal((await send(500)).duplicates, 1);
  assert.equal((await send(2000)).accepted, 1);
  const rows = await c.db.appUsage.findMany({ where: { deviceId: d.deviceId } });
  assert.deepEqual(rows.map((r) => Number(r.foregroundMs)), [2000]);
  for (const bad of [usage(day(-2)), usage(day(400)), usage(day(1), -1), usage(day(1), 90_000_001)])
    assert.equal((await d.sync({ usage: [bad] })).data.invalid.length, 1);
});
scenario('replayed partial batch returns the original counts', async (c) => {
  const d = await c.device();
  await d.consent('location', true);
  const p = point();
  const batchId = randomUUID();
  const body = { locations: [p, p], usage: [usage(day(1))] };
  const first = (await d.sync(body, batchId)).data;
  assert.deepEqual(first, { accepted: 1, duplicates: 1, rejected: 1, invalid: [], replayed: false });
  assert.deepEqual((await d.sync(body, batchId)).data, { ...first, replayed: true });
});
scenario('device rate limit', async (c) => {
  const d = await c.device();
  for (let i = 0; i < 120; i++) assert.equal((await c.call('GET', '/agent/settings', d.auth)).status, 200);
  assert.equal((await c.call('GET', '/agent/settings', d.auth)).status, 429);
});
scenario('data is isolated between devices', async (c) => {
  const one = await c.device();
  const two = await c.device();
  await one.consent('location', true);
  const p = point();
  assert.equal((await two.sync({ locations: [p] })).data.rejected, 1); // consent is per device
  assert.equal((await one.sync({ locations: [p] })).data.accepted, 1);
  assert.equal(await c.db.location.count({ where: { deviceId: two.deviceId } }), 0);
});
scenario('offline switch-off removes data recorded after it', async (c) => {
  const d = await c.device();
  for (const f of ['appUsage', 'location', 'activity']) await d.consent(f, true);
  await c.db.consentRecord.updateMany({ where: { deviceId: d.deviceId }, data: { decidedAt: daysAgo(5) } });
  const at = (n: number) => daysAgo(n).toISOString();
  const event = (occurredAt: string) => ({ clientEventId: randomUUID(), occurredAt, type: 'boot', payload: {} });
  const sent = await d.sync({ usage: [usage(day(4)), usage(day(1))], locations: [point(at(3)), point(at(1))], events: [event(at(3)), event(at(1))] });
  assert.equal(sent.data.accepted, 6);
  for (const feature of ['appUsage', 'location', 'activity'])
    assert.equal((await c.call('POST', '/agent/consent', d.auth, { feature, granted: false, noticeVersion: '1', decidedAt: at(2) })).status, 200);
  const where = { deviceId: d.deviceId };
  assert.equal(await c.db.location.count({ where }), 1);
  assert.equal(await c.db.activityEvent.count({ where }), 1);
  assert.equal(await c.db.appUsage.count({ where }), 1);
});
scenario('late switch-off still wins over an earlier-received grant; grants cannot be backdated', async (c) => {
  const d = await c.device();
  await d.consent('location', true);
  const body = { feature: 'location', noticeVersion: '1', decidedAt: daysAgo(1).toISOString() };
  assert.equal((await c.call('POST', '/agent/consent', d.auth, { ...body, granted: true })).status, 400);
  assert.equal((await c.call('POST', '/agent/consent', d.auth, { ...body, granted: false })).status, 200);
  assert.equal((await d.sync({ locations: [point()] })).data.rejected, 1);
});
// Holds the device row the way a change does, so the sync has to wait and then see the result.
scenario('sync overlapping revoke stores nothing', async (c) => {
  const d = await c.device();
  await d.consent('location', true);
  let pending!: ReturnType<typeof d.sync>;
  await c.db.$transaction(async (tx) => {
    await lockDevice(tx, d.deviceId);
    await tx.device.update({ where: { id: d.deviceId }, data: { tokenRevokedAt: new Date() } });
    pending = d.sync({ locations: [point()] });
    await new Promise((r) => setTimeout(r, 500));
  });
  assert.equal((await pending).status, 401);
  assert.equal(await c.db.location.count({ where: { deviceId: d.deviceId } }), 0);
});
scenario('offline records keep their time and tag; sync cannot be paused', async (c) => {
  const d = await c.device();
  await d.consent('location', true);
  await c.db.consentRecord.updateMany({ where: { deviceId: d.deviceId }, data: { decidedAt: daysAgo(2) } });
  const recordedAt = new Date(Date.now() - 14 * 3_600_000).toISOString();
  assert.equal((await d.sync({ locations: [{ ...point(recordedAt), offline: true }, point()] })).data.accepted, 2);
  const read = await c.call('GET', `/devices/${d.deviceId}/locations`, c.owner);
  assert.deepEqual(read.data.items.map((r: any) => r.offline), [false, true]);
  assert.equal(read.data.items[1].recordedAt, recordedAt);
  assert.equal((await c.call('PATCH', `/devices/${d.deviceId}/settings`, c.owner, { syncPaused: true })).status, 400);
});
