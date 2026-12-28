import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasFeatureEntitlement } from '../src/licensing';

test('feature license denies by default', async () => {
  const db = {
    featureEntitlement: { findUnique: async () => null },
    subscription: { findFirst: async () => null },
  } as any;
  assert.equal(await hasFeatureEntitlement(db, 'user-1', 'camera'), false);
});

test('active explicit feature entitlement grants only within its validity window', async () => {
  const now = new Date('2026-12-28T12:00:00.000Z');
  const db = {
    featureEntitlement: { findUnique: async () => ({ enabled: true, startsAt: new Date('2026-12-01'), endsAt: new Date('2027-01-01') }) },
    subscription: { findFirst: async () => { throw new Error('override must be decisive'); } },
  } as any;
  assert.equal(await hasFeatureEntitlement(db, 'user-1', 'camera', now), true);
  assert.equal(await hasFeatureEntitlement(db, 'user-1', 'camera', new Date('2027-02-01')), false);
});

test('explicit disabled entitlement overrides a plan grant', async () => {
  const db = {
    featureEntitlement: { findUnique: async () => ({ enabled: false, startsAt: new Date('2026-01-01'), endsAt: null }) },
    subscription: { findFirst: async () => { throw new Error('disabled override must deny'); } },
  } as any;
  assert.equal(await hasFeatureEntitlement(db, 'user-1', 'microphone'), false);
});
