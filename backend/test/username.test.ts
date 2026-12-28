import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('unique username and recovery words', async () => {
  process.env.ALLOW_REGISTRATION = 'true';
  process.env.RECOVERY_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  process.env.RECOVERY_FINGERPRINT_KEY = Buffer.alloc(32, 9).toString('base64');
  const { app, db } = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1/auth`;
  const call = async (path: string, body?: object, cookie = '') => {
    const r = await fetch(`${base}/${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { cookie, 'content-type': 'application/json', 'x-requested-with': 'devicescope' },
    });
    return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '', json: (await r.json()) as any };
  };
  const username = `u_${randomUUID().slice(0, 8)}`;
  const password = 'first-long-password';
  try {
    const free = async () => (await call(`username-available?username=${username.toUpperCase()}`)).json.data.available;
    assert.equal(await free(), true);
    const made = await call('register', { username, password });
    const codes: string[] = made.json.data.recoveryCodes;
    assert.equal(codes.length, 2);
    assert.equal(codes[0].length, 64);
    assert.equal(codes[1].length, 64);
    assert.notEqual(codes[0], codes[1]);
    assert.equal(await free(), false);
    assert.equal((await call('register', { username: username.toUpperCase(), password })).status, 409);
    const stored = await db.user.findUniqueOrThrow({ where: { username } });
    assert.ok(!stored.recoveryHash.includes(codes[0] + '.'));
    assert.equal(stored.recoveryFingerprint, createHmac('sha256', Buffer.alloc(32, 9)).update('safe-fam:recovery:v1\\0').update(codes.join('.')).digest('hex'));
    assert.ok(stored.recoveryCiphertext && stored.recoveryNonce && stored.recoveryAuthTag);
    assert.equal(stored.recoveryNonce?.length, 12);
    assert.equal(stored.recoveryAuthTag?.length, 16);
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: stored.recoveryFingerprint! } }), 1);

    const recover = (c1: string, c2: string) => call('recover', { code1: c1, code2: c2, newPassword: 'second-long-password' });
    assert.equal((await recover('0'.repeat(64), '1'.repeat(64))).status, 401);
    assert.equal((await recover(codes[1], codes[0])).status, 401); // order is significant
    const done = await recover(codes[0], codes[1]);
    assert.equal(done.status, 200);
    assert.equal(done.json.data.recovered, true);
    const firstFingerprint = createHmac('sha256', Buffer.alloc(32, 9)).update('safe-fam:recovery:v1\\0').update(codes.join('.')).digest('hex');
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: firstFingerprint } }), 1);
    await assert.rejects(() => db.recoveryCodeFingerprint.create({ data: { fingerprint: firstFingerprint } }));
    assert.equal((await call('me', undefined, made.cookie)).status, 401); // old sessions ended
    assert.equal((await call('login', { username, password })).status, 401);
    assert.equal((await call('login', { username, password: 'second-long-password' })).status, 200);
    const secondRecovery = await recover(codes[0], codes[1]);
    assert.equal(secondRecovery.status, 200); // same permanent pair remains valid
    assert.equal(secondRecovery.json.data.recovered, true);
    assert.equal((await call('recovery-words', { password: 'second-long-password' }, secondRecovery.cookie)).status, 410);
    const unchanged = await db.user.findUniqueOrThrow({ where: { username } });
    assert.equal(unchanged.recoveryFingerprint, firstFingerprint);
    assert.ok(unchanged.recoveryCiphertext && unchanged.recoveryNonce && unchanged.recoveryAuthTag);
    await db.user.delete({ where: { username } });
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: firstFingerprint } }), 1); // history survives account deletion
  } finally {
    await db.user.deleteMany({ where: { username } });
    await app.close();
  }
});
