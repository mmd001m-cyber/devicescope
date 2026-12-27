import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';

// Pins input behaviour so it stays the same across a validation library upgrade.
test('validation compatibility', async () => {
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const call = async (path: string, headers: Record<string, string>, body: object, method = 'POST') => {
    const r = await fetch(base + path, { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });
    return { status: r.status, json: (await r.json()) as any };
  };
  const token = randomBytes(32).toString('hex');
  const user = await db.user.create({ data: { email: `t-${randomUUID()}@devicescope.test`, passwordHash: '!' } });
  await db.session.create({ data: { userId: user.id, refreshHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 60_000) } });
  const owner = { cookie: `ds_session=${token}`, 'x-requested-with': 'devicescope' };
  try {
    const code = (await call('/devices/pairing-code', owner, {})).json.data.code;
    const info = { code, name: '  Phone  ', model: 'm', androidVersion: '10' };
    assert.equal((await call('/pairing', {}, { ...info, extra: 1 })).status, 400);
    assert.equal((await call('/pairing', {}, { ...info, code: code.toLowerCase() + 'x' })).status, 400);
    const paired = (await call('/pairing', {}, info)).json.data;
    assert.equal((await db.device.findUniqueOrThrow({ where: { id: paired.deviceId } })).name, 'Phone');
    const auth = { authorization: `Bearer ${paired.token}` };
    const point = { clientEventId: '11111111-1111-1111-1111-111111111111', recordedAt: new Date().toISOString(), latitude: 0, longitude: 0 };
    const sync = (extra: object) => call('/agent/sync', auth, { batchId: randomUUID(), locations: [{ ...point, ...extra }] });
    assert.equal((await sync({})).status, 200); // non-RFC GUID stays accepted
    const rejects = async (r: Promise<{ status: number; json: any }>) => {
      const { status, json } = await r;
      assert.deepEqual([status, json.data?.accepted, json.data?.rejected, json.data?.invalid?.length], [200, 0, 1, 1]);
    };
    await rejects(sync({ clientEventId: 'nope' }));
    await rejects(sync({ recordedAt: new Date().toISOString().slice(0, 16) + 'Z' }));
    assert.equal((await sync({ recordedAt: new Date().toISOString().replace('Z', '+00:00') })).status, 200);
    await rejects(sync({ latitude: '1' }));
    await rejects(sync({ accuracyM: null }));
    const bad = await call('/agent/sync', auth, { batchId: 'nope' });
    assert.deepEqual(bad.json, { success: false, data: null, message: 'Invalid input' });
    const patch = (body: object) => call(`/devices/${paired.deviceId}/settings`, owner, body, 'PATCH');
    assert.equal((await patch({})).status, 200);
    assert.equal((await patch({ retentionDays: 1.5 })).status, 400);
    assert.equal((await patch({ unknown: true })).status, 400);
    assert.equal((await call(`/devices/${paired.deviceId}`, owner, { name: ' New ', extra: 1 }, 'PATCH')).json.data.name, 'New'); // not strict

    const consent = { feature: 'location', granted: true, noticeVersion: '1' };
    assert.equal((await call('/agent/consent', auth, { ...consent, feature: 'sms' })).status, 400);
    assert.equal((await call('/agent/consent', auth, { ...consent, extra: 1 })).status, 400);

    const send = (body: object) => call('/agent/sync', auth, { batchId: randomUUID(), ...body });
    const usage = (date: string) => ({ usage: [{ packageName: 'com.a.b', date, timezone: 'UTC', foregroundMs: 1 }] });
    assert.equal((await send(usage(new Date().toISOString().slice(0, 10)))).status, 200);
    for (const date of ['2026-02-30', '2026-1-5', new Date().toISOString()]) await rejects(send(usage(date)));
    const event = (type: string, payload: object) => ({ events: [{ clientEventId: randomUUID(), occurredAt: new Date().toISOString(), type, payload }] });
    assert.equal((await send(event('boot', {}))).status, 200);
    assert.equal((await send(event('permission_changed', { permission: 'usage', granted: true }))).status, 200);
    for (const bad of [event('sms', {}), event('boot', { x: 1 }), event('permission_changed', {})]) await rejects(send(bad));
  } finally {
    await db.user.delete({ where: { id: user.id } });
    await app.close();
  }
});

test('email validation compatibility', async () => {
  process.env.ALLOW_REGISTRATION = 'true';
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1/auth`;
  const post = (path: string, email: string) => fetch(base + path, {
    method: 'POST', body: JSON.stringify({ email, password: 'long-test-password' }),
    headers: { 'content-type': 'application/json', 'x-requested-with': 'devicescope' },
  });
  const email = `T-${randomUUID()}@DeviceScope.Test`;
  try {
    for (const bad of ['a', 'a@b', 'a..b@x.com', '.a@x.com', ' a@x.com']) assert.equal((await post('/login', bad)).status, 400);
    const res = await post('/register', email);
    assert.equal(res.status, 201);
    assert.equal(((await res.json()) as any).data.email, email.toLowerCase());
  } finally {
    await db.user.deleteMany({ where: { email: email.toLowerCase() } });
    await app.close();
  }
});
