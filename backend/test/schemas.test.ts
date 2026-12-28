import assert from 'node:assert/strict';
import { test } from 'node:test';
import { batch, consent, credentials, pair, rename, webSettings } from '../src/schemas';

// Expected results describe Zod 3.25.76 behaviour; they must not change after an upgrade.
type S = { safeParse(v: unknown): { success: boolean; data?: any } };
const ok = (s: S, v: unknown) => assert.equal(s.safeParse(v).success, true, JSON.stringify(v));
const no = (s: S, v: unknown) => assert.equal(s.safeParse(v).success, false, JSON.stringify(v));
const id = '11111111-1111-1111-1111-111111111111';
const now = new Date().toISOString();
const point = { clientEventId: id, recordedAt: now, latitude: 0, longitude: 0 };
const loc = (x: object) => ({ batchId: id, locations: [{ ...point, ...x }] });

test('GUID and datetime', () => {
  ok(batch, loc({}));
  ok(batch, loc({ clientEventId: 'ABCDEFAB-1234-9999-0000-abcdefabcdef' }));
  for (const bad of ['nope', id.replace(/-/g, ''), `{${id}}`]) no(batch, loc({ clientEventId: bad }));
  ok(batch, loc({ recordedAt: now.replace('Z', '+03:30') }));
  for (const bad of [now.slice(0, 16) + 'Z', now.slice(0, -1), now.replace('T', ' '), '2000-01-01T00:00:00Z'])
    no(batch, loc({ recordedAt: bad }));
  no(batch, loc({ latitude: '1' }));
  no(batch, loc({ latitude: NaN }));
});
test('username and password policy', () => {
  assert.equal(credentials.safeParse({ username: 'Abcd', password: 'x'.repeat(8) }).data?.username, 'abcd');
  assert.equal(credentials.safeParse({ username: 'Ali_01.x', password: 'x'.repeat(12) }).data?.username, 'ali_01.x');
  no(credentials, { username: 'abcd', password: 'x'.repeat(7) });
  for (const username of ['abc', '1abc', 'a b c', 'a@x.com', 'علی‌رضا', 'a'.repeat(31), ' abcd', 'abcd '])
    no(credentials, { username, password: 'x'.repeat(12) });
});
test('trim, strip and strict', () => {
  assert.deepEqual(rename.safeParse({ name: '  a  ', extra: 1 }).data, { name: 'a' });
  no(rename, { name: '   ' });
  const p = { code: 'ABCDEF012345', name: ' n ', model: 'm', androidVersion: '10' };
  assert.equal(pair.safeParse(p).data?.name, 'n');
  no(pair, { ...p, extra: 1 });
  ok(consent, { feature: 'sms', granted: true, noticeVersion: '1' });
  no(consent, { feature: 'location', granted: 'true', noticeVersion: '1' });
  ok(webSettings, {});
  for (const bad of [{ locationEnabled: true }, { retentionDays: 1.5 }, { x: 1 }]) no(webSettings, bad);
  no(batch, { batchId: id, sms: [] });
});
test('usage date and event union', () => {
  const usage = (date: string) => ({ batchId: id, usage: [{ packageName: 'com.a.b', date, timezone: 'UTC', foregroundMs: 1 }] });
  ok(batch, usage(now.slice(0, 10)));
  for (const date of ['2026-02-30', '2026-1-5', now, '2999-01-01']) no(batch, usage(date));
  const ev = (type: string, payload: object) => ({ batchId: id, events: [{ clientEventId: id, occurredAt: now, type, payload }] });
  ok(batch, ev('boot', {}));
  ok(batch, ev('permission_changed', { permission: 'usage', granted: false }));
  for (const bad of [ev('sms', {}), ev('boot', { x: 1 }), ev('permission_changed', {})]) no(batch, bad);
});
