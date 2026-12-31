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


test("pairing-code issuance locks owner, replaces old codes, and commits atomically", async () => {
  const calls: string[] = [];
  const client: DeviceQueryClient = {
    connect: async () => {},
    query: async (sql) => { calls.push(sql); return { rows: sql.includes('SELECT "id","demo_used_at"') ? [{ id: ownerId, demo_used_at: null }] : [] }; },
    end: async () => {},
  };
  const repo = new PostgresDeviceRepository("postgres://test", () => client);
  assert.equal(await repo.issuePairingCode(ownerId, "a".repeat(64), false, new Date()), "issued");
  assert.match(calls[1], /FOR UPDATE/);
  assert.ok(calls.some(sql => /DELETE FROM "pairing_codes"/.test(sql)));
  assert.ok(calls.some(sql => /INSERT INTO "pairing_codes"/.test(sql)));
  assert.equal(calls.at(-1), "COMMIT");
});

test("pairing transaction locks license before counting seats and inserts normalized device", async () => {
  const calls: string[] = [];
  const client: DeviceQueryClient = {
    connect: async () => {},
    query: async (sql) => {
      calls.push(sql);
      if (sql.includes('FROM "pairing_codes" pc')) return { rows: [{ user_id: ownerId, demo: false, expires_at: new Date(Date.now()+60000), username: "owner", demo_used_at: null }] };
      if (sql.includes('FROM "licenses"')) return { rows: [{ id: "33333333-3333-4333-8333-333333333333", seats: 2 }] };
      if (sql.includes("COUNT(*)")) return { rows: [{ occupied: 1 }] };
      return { rows: [] };
    },
    end: async () => {},
  };
  const repo = new PostgresDeviceRepository("postgres://test", () => client);
  const result = await repo.pairDevice({
    codeHash: "a".repeat(64), id: "22222222-2222-4222-8222-222222222222", tokenHash: "b".repeat(64),
    name: "Phone", model: "Model X", androidVersion: "14", now: new Date(), requireLicense: true,
  });
  assert.deepEqual(result, { kind: "paired", owner: "owner", demo: false });
  assert.ok(calls.some(sql => /FOR UPDATE OF pc,u/.test(sql)));
  assert.ok(calls.some(sql => /FROM "licenses".*FOR UPDATE/s.test(sql)));
  assert.ok(calls.some(sql => /COUNT\(\*\)::int/.test(sql)));
  assert.ok(calls.some(sql => /INSERT INTO "devices"/.test(sql)));
  assert.equal(calls.at(-1), "COMMIT");
});


test("agent authentication loads only active device by token hash and maps persisted state", async () => {
  let sql = "", values: unknown[] | undefined;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => {
      sql = query; values = params;
      return { rows: [{
        id: "22222222-2222-4222-8222-222222222222", user_id: ownerId, owner: "owner", name: "Phone",
        model: "Model X", android_version: "14", token_hash: "b".repeat(64), demo: false, license_id: null,
        demo_started_at: null, demo_ends_at: null, last_seen_at: new Date("2026-12-31T10:00:00.000Z"),
        last_sync_at: null, revoked_at: null, emergency_mode: false, emergency_requested_at: null,
        emergency_command_id: null, emergency_acknowledged_at: null, consents: { activity: { granted: true } },
        records: [{ id: "event-1" }], seen_ids: ["event-1"], batches: ["batch-1"], sync_history: [],
      }] };
    },
    end: async () => {},
  }));
  const device = await repo.getActiveAgentDevice("b".repeat(64));
  assert.match(sql, /"token_hash"=\$1 AND "revoked_at" IS NULL/);
  assert.deepEqual(values, ["b".repeat(64)]);
  assert.equal(device?.id, "22222222-2222-4222-8222-222222222222");
  assert.deepEqual(device?.seenIds, ["event-1"]);
  assert.deepEqual(device?.consents, { activity: { granted: true } });
});

test("agent state update persists consent, telemetry and sync history as normalized device state", async () => {
  let sql = "", values: unknown[] | undefined;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => { sql = query; values = params; return { rows: [{ id: "22222222-2222-4222-8222-222222222222" }] }; },
    end: async () => {},
  }));
  await repo.saveAgentDevice({
    id: "22222222-2222-4222-8222-222222222222", tokenHash: "b".repeat(64), lastSeenAt: Date.now(),
    consents: { activity: { granted: true } }, records: [{ id: "event-1" }], seenIds: ["event-1"],
    batches: ["batch-1"], syncLogs: [{ status: "accepted", accepted: 1, rejected: 0, startedAt: 1, finishedAt: 2 }],
  });
  assert.match(sql, /UPDATE "devices" SET/);
  assert.match(sql, /AND "token_hash"=\\$17 AND "revoked_at" IS NULL/);
  assert.match(sql, /"sync_history"=\$16::jsonb/);
  assert.equal(values?.[0], "22222222-2222-4222-8222-222222222222");
  assert.equal(values?.[1], "b".repeat(64));
  assert.equal(values?.[11], JSON.stringify({ activity: { granted: true } }));
  assert.equal(values?.[15], JSON.stringify([{ status: "accepted", accepted: 1, rejected: 0, startedAt: 1, finishedAt: 2 }]));
  assert.equal(values?.[16], "b".repeat(64));
});


test("owner lookup returns a revoked device state without widening ownership scope", async () => {
  let sql = "", values: unknown[] | undefined;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => {
      sql = query; values = params;
      return { rows: [{
        id: "22222222-2222-4222-8222-222222222222", user_id: ownerId, owner: "owner", name: "Phone",
        model: "Model X", android_version: "14", token_hash: "c".repeat(64), demo: false, license_id: null,
        demo_started_at: null, demo_ends_at: null, last_seen_at: null, last_sync_at: null,
        revoked_at: new Date("2026-12-31T12:00:00.000Z"), emergency_mode: false,
        emergency_requested_at: null, emergency_command_id: null, emergency_acknowledged_at: null,
        consents: {}, records: [], seen_ids: [], batches: [], sync_history: [],
      }] };
    },
    end: async () => {},
  }));
  const device = await repo.getOwnedDevice(ownerId, "22222222-2222-4222-8222-222222222222");
  assert.match(sql, /WHERE "id"=\$1 AND "user_id"=\$2/);
  assert.equal(values?.[0], "22222222-2222-4222-8222-222222222222");
  assert.equal(values?.[1], ownerId);
  assert.equal(device?.revokedAt, new Date("2026-12-31T12:00:00.000Z").getTime());
});

test("agent state update is fenced by the originally authenticated token hash", async () => {
  let sql = "", values: unknown[] | undefined;
  const repo = new PostgresDeviceRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => { sql = query; values = params; return { rows: [] }; },
    end: async () => {},
  }));
  await assert.rejects(() => repo.saveAgentDevice({
    id: "22222222-2222-4222-8222-222222222222", tokenHash: "d".repeat(64), lastSeenAt: Date.now(),
  }, "b".repeat(64)), /disappeared during update/);
  assert.match(sql, /AND "token_hash"=\$17 AND "revoked_at" IS NULL/);
  assert.equal(values?.[1], "d".repeat(64));
  assert.equal(values?.[16], "b".repeat(64));
});
