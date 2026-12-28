import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('partial sync, register race, audit trail, password change, logout-all', async () => {
  process.env.ALLOW_REGISTRATION = 'true';
  process.env.RECOVERY_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  process.env.RECOVERY_FINGERPRINT_KEY = Buffer.alloc(32, 9).toString('base64');
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const call = async (method: string, path: string, headers: Record<string, string> = {}, body?: object) => {
    const r = await fetch(base + path, {
      method, body: body && JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-requested-with': 'devicescope', ...headers },
    });
    return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '', json: (await r.json()) as any };
  };
  const name = `t_${randomUUID().slice(0, 8)}`;
  const password = 'first-long-password';
  try {
    const both = await Promise.all([1, 2].map(() => call('POST', '/auth/register', {}, { username: name, password })));
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
    const owner = { cookie: both.find((r) => r.status === 201)!.cookie };
    const user = await db.user.findUniqueOrThrow({ where: { username: name } });
    await db.featureEntitlement.createMany({ data: ['location', 'activity', 'appUsage'].map((feature) => ({ userId: user.id, feature, enabled: true, startsAt: new Date(Date.now() - 60_000) })) });
    const login = async (p: string) => call('POST', '/auth/login', {}, { username: name, password: p });
    const other = { cookie: (await login(password)).cookie };

    const code = (await call('POST', '/devices/pairing-code', owner)).json.data.code;
    const { deviceId, token } = (await call('POST', '/pairing', {}, { code, name: 'n', model: 'm', androidVersion: '10' })).json.data;
    const device = { authorization: `Bearer ${token}` };
    await call('POST', '/agent/consent', device, { feature: 'location', granted: true, noticeVersion: '1' });
    const point = () => ({ clientEventId: randomUUID(), recordedAt: new Date().toISOString(), latitude: 0, longitude: 0 });
    const body = { batchId: randomUUID(), locations: [point(), { ...point(), latitude: 999 }, point()] };
    const first = (await call('POST', '/agent/sync', device, body)).json.data;
    assert.deepEqual(first, { accepted: 2, duplicates: 0, rejected: 1, invalid: [{ list: 'locations', index: 1 }], replayed: false });
    assert.deepEqual((await call('POST', '/agent/sync', device, body)).json.data, { ...first, replayed: true });

    for (const kind of ['usage', 'locations', 'events']) assert.equal((await call('GET', `/devices/${deviceId}/${kind}`, owner)).status, 200);
    await call('PATCH', `/devices/${deviceId}/settings`, owner, { retentionDays: 7 });

    const change = (currentPassword: string) => call('POST', '/auth/password', owner, { currentPassword, newPassword: 'second-long-password' });
    assert.equal((await change('wrong')).status, 403);
    assert.equal((await change(password)).status, 200);
    assert.equal((await call('GET', '/auth/me', owner)).status, 200);
    assert.equal((await call('GET', '/auth/me', other)).status, 401);
    assert.equal((await login(password)).status, 401);
    const again = { cookie: (await login('second-long-password')).cookie };
    assert.equal((await call('POST', '/auth/logout-all', owner)).status, 200);
    for (const s of [owner, again]) assert.equal((await call('GET', '/auth/me', s)).status, 401);

    const logged = new Set((await db.auditLog.findMany({ where: { user: { username: name } } })).map((a) => a.action));
    for (const action of ['auth.login', 'data.usage.view', 'data.locations.view', 'data.events.view', 'device.settings', 'auth.password-change', 'auth.logout-all'])
      assert.ok(logged.has(action), action);
  } finally {
    await db.user.deleteMany({ where: { username: name } });
    await app.close();
  }
});
