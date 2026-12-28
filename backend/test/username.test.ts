import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('unique username and recovery words', async () => {
  process.env.ALLOW_REGISTRATION = 'true';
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
    const words: string[] = made.json.data.recoveryWords;
    assert.equal(words.length, 24);
    assert.equal(await free(), false);
    assert.equal((await call('register', { username: username.toUpperCase(), password })).status, 409);
    const stored = await db.user.findUniqueOrThrow({ where: { username } });
    assert.ok(!stored.recoveryHash.includes(words[0] + ' '));
    assert.equal(stored.recoveryFingerprint, createHash('sha256').update(words.join(' ')).digest('hex'));
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: stored.recoveryFingerprint! } }), 1);

    const recover = (w: string) => call('recover', { username, words: w, newPassword: 'second-long-password' });
    assert.equal((await recover('abandon '.repeat(12))).status, 401);
    const done = await recover(`  ${words.join('  ').toUpperCase()} `);
    assert.equal(done.status, 200);
    assert.notDeepEqual(done.json.data.recoveryWords, words);
    const firstFingerprint = createHash('sha256').update(words.join(' ')).digest('hex');
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: firstFingerprint } }), 1);
    await assert.rejects(() => db.recoveryCodeFingerprint.create({ data: { fingerprint: firstFingerprint } }));
    assert.equal((await call('me', undefined, made.cookie)).status, 401); // old sessions ended
    assert.equal((await recover(words.join(' '))).status, 401); // single use
    assert.equal((await call('login', { username, password })).status, 401);
    assert.equal((await call('login', { username, password: 'second-long-password' })).status, 200);

    assert.equal((await call('recovery-words', { password: 'wrong' }, done.cookie)).status, 403);
    const rotated = (await call('recovery-words', { password: 'second-long-password' }, done.cookie)).json.data.recoveryWords;
    assert.equal(rotated.length, 24);
    const rotatedFingerprint = createHash('sha256').update(rotated.join(' ')).digest('hex');
    assert.equal((await db.user.findUniqueOrThrow({ where: { username } })).recoveryFingerprint, rotatedFingerprint);
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: firstFingerprint } }), 1);
    assert.equal(await db.recoveryCodeFingerprint.count(), 3);
    await db.user.delete({ where: { username } });
    assert.equal(await db.recoveryCodeFingerprint.count({ where: { fingerprint: firstFingerprint } }), 1); // history survives account deletion
  } finally {
    await db.user.deleteMany({ where: { username } });
    await app.close();
  }
});
