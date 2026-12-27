import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('read APIs: ownership, date range and pagination', async () => {
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const names = [0, 1].map(() => `d_${randomUUID().slice(0, 8)}`);
  const get = async (path: string, cookie = '') => {
    const r = await fetch(base + path, { headers: { cookie } });
    return { status: r.status, data: ((await r.json()) as any).data };
  };
  const signIn = async (name: string) => {
    const token = randomBytes(32).toString('hex');
    const user = await db.user.create({ data: { username: name, passwordHash: '!login-disabled' } });
    await db.session.create({ data: { userId: user.id, refreshHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 60_000) } });
    return { id: user.id, cookie: `ds_session=${token}` };
  };
  try {
    const [a, b] = [await signIn(names[0]), await signIn(names[1])];
    const { id } = await db.device.create({ data: { userId: a.id, name: 'D', model: 'm', androidVersion: '10', tokenHash: randomUUID() } });
    const times = [1, 2, 3].map((h) => new Date(Date.now() - h * 3_600_000));
    for (const t of times) {
      await db.location.create({ data: { deviceId: id, clientEventId: randomUUID(), latitude: 0, longitude: 0, recordedAt: t } });
      await db.activityEvent.create({ data: { deviceId: id, clientEventId: randomUUID(), type: 'boot', payload: {}, occurredAt: t } });
    }
    const today = new Date().toISOString().slice(0, 10);
    await db.appUsage.create({ data: { deviceId: id, packageName: 'com.example.a', usageDate: new Date(today), timezone: 'UTC', foregroundMs: 5000 } });

    for (const kind of ['usage', 'locations', 'events']) {
      assert.equal((await get(`/devices/${id}/${kind}`)).status, 401);
      assert.equal((await get(`/devices/${id}/${kind}`, b.cookie)).status, 404);
      assert.equal((await get(`/devices/${id}/${kind}?limit=201`, a.cookie)).status, 400);
    }
    const usage = (await get(`/devices/${id}/usage?from=${today}&to=${today}`, a.cookie)).data;
    assert.equal(usage.items[0].foregroundMs, 5000);
    assert.equal(usage.items[0].usageDate, today);
    for (const kind of ['locations', 'events']) {
      const first = (await get(`/devices/${id}/${kind}?limit=2`, a.cookie)).data;
      assert.equal(first.items.length, 2);
      const second = (await get(`/devices/${id}/${kind}?limit=2&cursor=${first.nextCursor}`, a.cookie)).data;
      assert.equal(second.items.length, 1);
      assert.equal(second.nextCursor, null);
      const ranged = (await get(`/devices/${id}/${kind}?from=${times[1].toISOString()}`, a.cookie)).data;
      assert.equal(ranged.items.length, 2);
    }
  } finally {
    await db.user.deleteMany({ where: { username: { in: names } } });
    await app.close();
  }
});
