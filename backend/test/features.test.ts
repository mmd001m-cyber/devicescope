import assert from 'node:assert/strict';
import { test } from 'node:test';
import { featureKeys, featureRecordBatch } from '../src/schemas';

test('A-N feature catalog contains all fourteen capability keys', () => {
  assert.equal(featureKeys.length, 14);
  assert.deepEqual(new Set(featureKeys).size, 14);
});

test('feature metadata accepts bounded allowlisted operational metadata', () => {
  const parsed = featureRecordBatch.safeParse({ records: [{
    clientEventId: '550e8400-e29b-41d4-a716-446655440000',
    feature: 'gallery',
    occurredAt: new Date().toISOString(),
    metadata: { mimeType: 'image/jpeg', byteSize: 2048, selectedCount: 1 },
  }] });
  assert.equal(parsed.success, true);
});

test('feature metadata rejects message contents and arbitrary fields', () => {
  const parsed = featureRecordBatch.safeParse({ records: [{
    clientEventId: '550e8400-e29b-41d4-a716-446655440001',
    feature: 'sms',
    occurredAt: new Date().toISOString(),
    metadata: { message: 'private message body' },
  }] });
  assert.equal(parsed.success, false);
});

test('feature metadata rejects duplicate client event IDs', () => {
  const record = {
    clientEventId: '550e8400-e29b-41d4-a716-446655440002',
    feature: 'deviceInfo',
    occurredAt: new Date().toISOString(),
    metadata: { sdkInt: 35 },
  };
  assert.equal(featureRecordBatch.safeParse({ records: [record, record] }).success, false);
});
