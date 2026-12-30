import { test } from "node:test";
import assert from "node:assert/strict";
import userManagerWorker, { UserManagerState } from "../src/index.ts";

class MemoryStorage {
  value: any;
  async get<T>(_key: string): Promise<T | undefined> { return this.value as T | undefined; }
  async put<T>(_key: string, value: T): Promise<void> { this.value = structuredClone(value); }
}
function harness(initial?: any) {
  const storage = new MemoryStorage(); storage.value = initial;
  const state = { storage, async blockConcurrencyWhile<T>(fn: () => Promise<T>) { return fn(); } };
  const worker = new UserManagerState(state as any);
  const call = (path: string, payload: any) => worker.fetch(new Request("https://unit.test/" + path, {
    method: "POST", headers: { "x-user-manager-call": "safefam-internal-v1", "content-type": "application/json" },
    body: JSON.stringify(payload)
  }));
  return { call, storage, worker };
}
const accountId = "123e4567-e89b-42d3-a456-426614174000";
const account = { accountId, username: "tester_1" };
const op1 = "123e4567-e89b-42d3-a456-426614174001";
const op2 = "123e4567-e89b-42d3-a456-426614174002";

test("issue returns two unique 256-bit recovery codes and stores only hashes", async () => {
  const h = harness(); const r = await h.call("issue", account); assert.equal(r.status, 201);
  const codes = (await r.json() as any).data.recoveryCodes;
  assert.equal(codes.length, 2); assert.notEqual(codes[0], codes[1]);
  for (const code of codes) assert.match(code, /^[a-f0-9]{64}$/);
  const stored = h.storage.value.accounts[accountId].codes;
  assert.equal(stored.length, 2); assert.ok(stored.every((x: any) => x.hash !== codes[0] && x.hash !== codes[1]));
});

test("prepare reserves a code without consuming it; finalize rotates the pair", async () => {
  const h = harness(); const issued = await h.call("issue", account);
  const codes = (await issued.json() as any).data.recoveryCodes;
  const prepared = await h.call("prepare", { ...account, operationId: op1, recoveryCode: codes[0] });
  assert.equal(prepared.status, 200);
  const next = (await prepared.json() as any).data.recoveryCodes;
  assert.equal(next.length, 2);
  assert.equal(h.storage.value.accounts[accountId].codes.length, 2);
  assert.equal((await h.call("commit", { ...account, operationId: op1 })).status, 200);
  assert.equal((await h.call("finalize", { ...account, operationId: op1 })).status, 200);
  assert.equal((await h.call("prepare", { ...account, operationId: op2, recoveryCode: codes[0] })).status, 401);
  assert.equal((await h.call("prepare", { ...account, operationId: op1, recoveryCode: codes[0] })).status, 200);
});

test("prepare and finalize are idempotent for the same operation id", async () => {
  const h = harness(); const issued = await h.call("issue", account);
  const code = (await issued.json() as any).data.recoveryCodes[0];
  const payload = { ...account, operationId: op1, recoveryCode: code };
  const first = (await h.call("prepare", payload).then(r => r.json()) as any).data.recoveryCodes;
  const second = (await h.call("prepare", payload).then(r => r.json()) as any).data.recoveryCodes;
  assert.deepEqual(second, first);
  await h.call("commit", { ...account, operationId: op1 });
  await h.call("finalize", { ...account, operationId: op1 });
  const replay = await h.call("finalize", { ...account, operationId: op1 });
  assert.equal(replay.status, 200);
  assert.equal((await replay.json() as any).data.replayed, true);
});

test("a second operation cannot reserve the same account while one is prepared", async () => {
  const h = harness(); const issued = await h.call("issue", account);
  const code = (await issued.json() as any).data.recoveryCodes[0];
  assert.equal((await h.call("prepare", { ...account, operationId: op1, recoveryCode: code })).status, 200);
  assert.equal((await h.call("commit", { ...account, operationId: op1 })).status, 200);
  assert.equal((await h.call("prepare", { ...account, operationId: op2, recoveryCode: code })).status, 409);
});

test("event history remains capped at 5000 entries", async () => {
  const h = harness({ accounts: {}, attempts: {}, events: Array.from({ length: 5000 }, (_, i) => ({ accountId, type: "seed", at: i })), operations: {} });
  assert.equal((await h.call("issue", account)).status, 201);
  assert.equal(h.storage.value.events.length, 5000);
  assert.equal(h.storage.value.events.at(-1).type, "issued");
});

test("committed recovery remains finalizable after the original reservation TTL", async () => {
  const h = harness();
  const issued = await h.call("issue", account);
  const code = (await issued.json() as any).data.recoveryCodes[0];
  assert.equal((await h.call("prepare", { ...account, operationId: op1, recoveryCode: code })).status, 200);
  assert.equal((await h.call("commit", { ...account, operationId: op1 })).status, 200);
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 48 * 60 * 60 * 1000;
    const replayCommit = await h.call("commit", { ...account, operationId: op1 });
    assert.equal(replayCommit.status, 200);
    const finalized = await h.call("finalize", { ...account, operationId: op1 });
    assert.equal(finalized.status, 200);
    assert.equal((await finalized.json() as any).data.finalized, true);
  } finally {
    Date.now = originalNow;
  }
});

test("uncommitted reservation expires and allows a fresh retry", async () => {
  const h = harness();
  const issued = await h.call("issue", account);
  const code = (await issued.json() as any).data.recoveryCodes[0];
  assert.equal((await h.call("prepare", { ...account, operationId: op1, recoveryCode: code })).status, 200);
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 25 * 60 * 60 * 1000;
    const retry = await h.call("prepare", { ...account, operationId: op1, recoveryCode: code });
    assert.equal(retry.status, 200);
    assert.equal((await retry.json() as any).data.status, "prepared");
  } finally {
    Date.now = originalNow;
  }
});

test("service binding entrypoint routes internal requests to the Durable Object", async () => {
  const h = harness();
  const env = {
    USERS: {
      idFromName(name: string) { assert.equal(name, "safefam-user-manager-global-v1"); return "singleton"; },
      get(id: unknown) { assert.equal(id, "singleton"); return { fetch: (request: Request) => h.worker.fetch(request) }; }
    }
  };
  const request = new Request("https://unit.test/issue", {
    method: "POST",
    headers: { "x-user-manager-call": "safefam-internal-v1", "content-type": "application/json" },
    body: JSON.stringify(account)
  });
  const response = await userManagerWorker.fetch(request, env as any);
  assert.equal(response.status, 201);
  assert.equal((await response.json() as any).data.recoveryCodes.length, 2);
});

test("internal health probe returns a successful service response", async () => {
  const h = harness();
  const response = await h.call("health", {});
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json() as any).data, { ok: true });
});
