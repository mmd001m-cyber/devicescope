import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';
import { DemoCleanup } from '../src/demo';

test('three minute demo and remembered login', async () => {
  process.env.ALLOW_REGISTRATION = 'true';
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const call = async (method: string, path: string, headers: Record<string, string> = {}, body?: object) => {
    const r = await fetch(base + path, {
      method, body: body && JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-requested-with': 'devicescope', ...headers },
    });
    return { status: r.status, set: r.headers.get('set-cookie') ?? '', json: (await r.json()) as any };
  };
  const name = `t_${randomUUID().slice(0, 8)}`;
  const password = 'long-test-password';
  try {
    await call('POST', '/auth/register', {}, { username: name, password });
    const long = await call('POST', '/auth/login', {}, { username: name, password, remember: true });
    assert.match(long.set, /Max-Age=2592000/);
    assert.match((await call('POST', '/auth/login', {}, { username: name, password })).set, /Max-Age=604800/);
    const owner = { cookie: long.set.split(';')[0] };

    const code = async () => (await call('POST', '/devices/pairing-code', owner, { demo: true }));
    const info = { name: 'n', model: 'm', androidVersion: '10' };
    const paired = (await call('POST', '/pairing', {}, { code: (await code()).json.data.code, ...info })).json.data;
    assert.equal(paired.demo, true);
    assert.equal((await code()).status, 409);
    const device = { authorization: `Bearer ${paired.token}` };
    const sos = () => call('POST', '/agent/sos-test', device, { clientEventId: randomUUID() });
    assert.equal((await sos()).status, 403); // not started yet

    const grant = (feature: string) => call('POST', '/agent/consent', device, { feature, granted: true, noticeVersion: '1' });
    assert.equal((await grant('appUsage')).status, 403);
    assert.equal((await grant('location')).status, 200);
    const ends = (await call('GET', '/agent/settings', device)).json.data.demoEndsAt;
    await grant('activity');
    assert.equal((await call('GET', '/agent/settings', device)).json.data.demoEndsAt, ends); // not extended

    const point = () => ({ clientEventId: randomUUID(), recordedAt: new Date().toISOString(), latitude: 0, longitude: 0 });
    const sync = async () => (await call('POST', '/agent/sync', device, { batchId: randomUUID(), locations: [point()] })).json.data;
    assert.equal((await sync()).accepted, 1);
    assert.deepEqual((await sos()).json.data, { delivered: false, test: true });

    await db.device.update({ where: { id: paired.deviceId }, data: { demoEndsAt: new Date(Date.now() - 1000) } });
    assert.equal((await sync()).rejected, 1); // made after the window closed
    assert.equal((await grant('location')).status, 403);
    assert.equal((await sos()).status, 403);

    const where = { deviceId: paired.deviceId };
    await app.get(DemoCleanup).run();
    assert.equal(await db.location.count({ where }), 1); // still visible for an hour
    await app.get(DemoCleanup).run(Date.now() + 2 * 3_600_000);
    assert.equal(await db.location.count({ where }) + await db.activityEvent.count({ where }), 0);
  } finally {
    await db.user.deleteMany({ where: { username: name } });
    await app.close();
  }
});
