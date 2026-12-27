import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('failed logins from one IP do not lock the account for another IP', async () => {
  const before = process.env.TRUST_PROXY;
  process.env.TRUST_PROXY = '127.0.0.1';
  const { app } = await createApp();
  await app.listen(0, '127.0.0.1');
  const url = `${await app.getUrl()}/api/v1/auth/login`;
  const name = `l_${randomUUID().slice(0, 8)}`;
  const login = async (ip: string) => (await fetch(url, {
    method: 'POST', body: JSON.stringify({ username: name, password: 'wrong-password-123' }),
    headers: { 'content-type': 'application/json', 'x-requested-with': 'devicescope', 'x-forwarded-for': ip },
  })).status;
  try {
    for (let i = 0; i < 5; i++) assert.equal(await login('203.0.113.1'), 401);
    assert.equal(await login('203.0.113.1'), 429);
    assert.equal(await login('203.0.113.2'), 401);
  } finally {
    await app.close();
    if (before === undefined) delete process.env.TRUST_PROXY; else process.env.TRUST_PROXY = before;
  }
});
