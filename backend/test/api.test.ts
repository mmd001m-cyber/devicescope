import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';
import { SessionCleanup } from '../src/auth';

test('auth and data isolation', async () => {
  process.env.ALLOW_REGISTRATION = 'true';
  process.env.RECOVERY_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  process.env.RECOVERY_FINGERPRINT_KEY = Buffer.alloc(32, 9).toString('base64');
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const call = async (method: string, path: string, cookie = '', body?: object) => {
    const r = await fetch(base + path, {
      method, body: body && JSON.stringify(body),
      headers: { cookie, 'content-type': 'application/json', 'x-requested-with': 'devicescope' },
    });
    return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '', json: (await r.json()) as any };
  };
  const names = [0, 1].map(() => `t_${randomUUID().slice(0, 8)}`);
  const password = randomUUID();
  try {
    assert.equal((await call('GET', '/devices')).status, 401);
    const a = await call('POST', '/auth/register', '', { username: names[0], password });
    const b = await call('POST', '/auth/register', '', { username: names[1], password });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.equal((await call('POST', '/auth/login', '', { username: names[0], password: 'wrong-password-123' })).status, 401);
    assert.deepEqual((await call('GET', '/devices', a.cookie)).json.data, []); // empty state

    const user = await db.user.findUniqueOrThrow({ where: { username: names[0] } });
    const d = await db.device.create({ data: { userId: user.id, name: 'A', model: 'm', androidVersion: '10', tokenHash: randomUUID() } });
    assert.equal((await call('GET', `/devices/${d.id}`, b.cookie)).status, 404);
    assert.equal((await call('PATCH', `/devices/${d.id}`, b.cookie, { name: 'x' })).status, 404);
    assert.equal((await call('DELETE', `/devices/${d.id}`, b.cookie)).status, 404);
    assert.deepEqual((await call('GET', '/devices', b.cookie)).json.data, []);
    assert.equal((await call('PATCH', `/devices/${d.id}`, a.cookie, { name: 'Phone' })).json.data.name, 'Phone');
    await db.location.create({ data: { deviceId: d.id, clientEventId: randomUUID(), latitude: 0, longitude: 0, recordedAt: new Date() } });
    await db.userSettings.create({ data: { deviceId: d.id } });
    assert.equal((await call('DELETE', `/devices/${d.id}`, a.cookie)).status, 200);
    assert.equal(await db.location.count({ where: { deviceId: d.id } }), 0);
    assert.equal(await db.userSettings.count({ where: { deviceId: d.id } }), 0);
    assert.equal(await db.auditLog.count({ where: { deviceId: d.id, action: 'device.delete' } }), 1);

    assert.equal((await call('POST', '/auth/logout', a.cookie)).status, 200);
    assert.equal((await call('GET', '/auth/me', a.cookie)).status, 401);
  } finally {
    await db.user.deleteMany({ where: { username: { in: names } } });
    await app.close();
  }
});

test('registration, CSRF, bad hashes, rate limit, expiry', async () => {
  delete process.env.ALLOW_REGISTRATION;
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const post = (path: string, body: object, headers: Record<string, string> = { 'x-requested-with': 'devicescope' }) =>
    fetch(base + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });
  const name = `t_${randomUUID().slice(0, 8)}`;
  const creds = { username: name, password: 'long-test-password' };
  try {
    assert.equal((await post('/auth/register', creds)).status, 403);
    assert.equal((await post('/auth/login', creds, {})).status, 403);
    assert.equal((await post('/auth/login', creds, { 'x-requested-with': 'devicescope', origin: 'https://evil.test' })).status, 403);

    const user = await db.user.create({ data: { username: name, passwordHash: 'zz:not-a-hash' } });
    for (let i = 0; i < 5; i++) assert.equal((await post('/auth/login', creds)).status, 401);
    assert.equal((await post('/auth/login', creds)).status, 429);

    const token = 'a'.repeat(64);
    const refreshHash = createHash('sha256').update(token).digest('hex');
    await db.session.deleteMany({ where: { refreshHash } });
    await db.session.create({ data: { userId: user.id, refreshHash, expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await fetch(`${base}/auth/me`, { headers: { cookie: `ds_session=${token}` } })).status, 401);
    await app.get(SessionCleanup).run();
    assert.equal(await db.session.count({ where: { userId: user.id } }), 0);
  } finally {
    await db.user.deleteMany({ where: { username: name } });
    await app.close();
  }
});
