import test from "node:test";
import assert from "node:assert/strict";
import { PostgresStateStore, type SqlClient } from "../src/postgres-state";

test("Postgres state adapter reads and atomically upserts the singleton state", async () => {
  let row: Record<string, unknown> | undefined;
  let connects = 0;
  let closes = 0;
  const factory = (_connectionString: string): SqlClient => ({
    connect: async () => { connects++; },
    query: async (sql, values) => {
      if (sql.startsWith('SELECT')) return { rows: row ? [{ state: row.state, checksum: row.checksum }] : [] };
      assert.match(sql, /ON CONFLICT/);
      row = { id: values?.[0], state: JSON.parse(String(values?.[1])), checksum: values?.[2] };
      return { rows: [] };
    },
    end: async () => { closes++; },
  });
  const store = new PostgresStateStore("postgres://hyperdrive.test", factory);
  assert.equal(await store.get(), undefined);
  const state = { users: { sample: { id: "account" } }, devices: {} };
  await store.put(state);
  assert.deepEqual(await store.get(), state);
  assert.equal(String(row?.id), "safefam-global-state-v1");
  assert.match(String(row?.checksum), /^[a-f0-9]{64}$/);
  assert.equal(connects, 3);
  assert.equal(closes, 3);
});

test("Postgres state adapter rejects an absent Hyperdrive connection string", () => {
  assert.throws(() => new PostgresStateStore("   "), /connection string is required/);
});

test("Postgres state adapter rejects a snapshot whose checksum does not match", async () => {
  const factory = (_connectionString: string): SqlClient => ({
    connect: async () => {},
    query: async () => ({ rows: [{ state: { users: {} }, checksum: "0".repeat(64) }] }),
    end: async () => {},
  });
  const store = new PostgresStateStore("postgres://hyperdrive.test", factory);
  await assert.rejects(store.get(), /checksum mismatch/);
});
