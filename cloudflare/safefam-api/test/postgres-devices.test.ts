import test from "node:test";
import assert from "node:assert/strict";
import { PostgresDeviceRepository, type DeviceQueryClient } from "../src/postgres-devices";

function fakeClient(rows: Array<Record<string, unknown>>, capture: { sql?: string; values?: unknown[]; ended?: boolean }) {
  const client: DeviceQueryClient = {
    connect: async () => {},
    query: async (sql, values) => {
      capture.sql = sql;
      capture.values = values;
      return { rows };
    },
    end: async () => { capture.ended = true; },
  };
  return client;
}

const ownerId = "11111111-1111-4111-8111-111111111111";

test("normalized device list scopes SQL by authenticated owner and formats status", async () => {
  const capture: { sql?: string; values?: unknown[]; ended?: boolean } = {};
  const repo = new PostgresDeviceRepository("postgres://test", () => fakeClient([
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Owner phone",
      model: "Android",
      android_version: "15",
      last_seen_at: new Date(),
      last_sync_at: new Date("2026-12-31T10:00:00.000Z"),
      revoked_at: null,
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Revoked phone",
      model: "Android",
      android_version: "14",
      last_seen_at: new Date("2026-12-01T10:00:00.000Z"),
      last_sync_at: null,
      revoked_at: new Date("2026-12-02T10:00:00.000Z"),
    },
  ], capture));
  const result = await repo.listOwnedDevices(ownerId);
  assert.equal(capture.values?.[0], ownerId);
  assert.match(capture.sql ?? "", /WHERE "user_id" = \$1/);
  assert.equal(capture.sql?.includes("SELECT *"), false);
  assert.equal(result[0].connectionStatus, "online");
  assert.equal(result[0].androidVersion, "15");
  assert.equal(result[1].connectionStatus, "revoked");
  assert.equal(result[1].lastSyncAt, null);
  assert.equal(capture.ended, true);
});

test("normalized device repository rejects malformed owner IDs before querying", async () => {
  let connected = false;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => { connected = true; },
    query: async () => ({ rows: [] }),
    end: async () => {},
  }));
  await assert.rejects(() => repo.listOwnedDevices("not-a-uuid"), /Invalid owner id/);
  assert.equal(connected, false);
});

test("normalized device repository always closes a connected client after query failure", async () => {
  let ended = false;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => {},
    query: async () => { throw new Error("database unavailable"); },
    end: async () => { ended = true; },
  }));
  await assert.rejects(() => repo.listOwnedDevices(ownerId), /database unavailable/);
  assert.equal(ended, true);
});

test("device revocation is owner-scoped, rotates the token hash and clears consent/emergency state", async () => {
  const capture: { sql?: string; values?: unknown[]; ended?: boolean } = {};
  const revokedAt = new Date("2026-12-31T12:00:00.000Z");
  const repo = new PostgresDeviceRepository("postgres://test", () => fakeClient([{ revoked_at: revokedAt }], capture));
  const result = await repo.revokeOwnedDevice(
    ownerId, "22222222-2222-4222-8222-222222222222",
    "a".repeat(64), revokedAt,
  );
  assert.match(capture.sql ?? "", /WHERE "id"=\$1 AND "user_id"=\$2 AND "revoked_at" IS NULL/);
  assert.match(capture.sql ?? "", /"consents"='\{\}'::jsonb/);
  assert.match(capture.sql ?? "", /"emergency_mode"=FALSE/);
  assert.equal(capture.values?.[0], "22222222-2222-4222-8222-222222222222");
  assert.equal(capture.values?.[1], ownerId);
  assert.equal(capture.values?.[2], "a".repeat(64));
  assert.equal(result.kind, "revoked");
  assert.equal(result.revokedAt, revokedAt.toISOString());
  assert.equal(capture.ended, true);
});

test("device revocation returns not_found when device is not owned by the requester", async () => {
  let calls = 0;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => {},
    query: async () => { calls++; return { rows: [] }; },
    end: async () => {},
  }));
  const result = await repo.revokeOwnedDevice(
    ownerId, "22222222-2222-4222-8222-222222222222", "b".repeat(64), new Date(),
  );
  assert.equal(result.kind, "not_found");
  assert.equal(calls, 2);
});

test("device revocation rejects malformed device IDs before connecting", async () => {
  let connected = false;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => { connected = true; },
    query: async () => ({ rows: [] }),
    end: async () => {},
  }));
  await assert.rejects(() => repo.revokeOwnedDevice(ownerId, "invalid", "c".repeat(64), new Date()), /Invalid owner or device id/);
  assert.equal(connected, false);
});
