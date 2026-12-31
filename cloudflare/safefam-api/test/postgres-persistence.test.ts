import test from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index";

const emptyState = () => ({
  users: {}, sessions: {}, pairCodes: {}, devices: {}, rates: {},
  recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {},
});

function stateHarness(snapshot: unknown) {
  let doReads = 0;
  let doWrites = 0;
  const durable = {
    storage: {
      get: async <T,>(_key: string): Promise<T | undefined> => {
        doReads++;
        return { ...emptyState(), users: { should_not_be_used: {} } } as T;
      },
      put: async <T,>(_key: string, _value: T): Promise<void> => { doWrites++; },
    },
    blockConcurrencyWhile: async <T,>(callback: () => Promise<T>): Promise<T> => callback(),
  };
  let saved = snapshot;
  const env = {
    HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" },
    USER_MANAGER: {
      fetch: async () => new Response(JSON.stringify({ data: { recoveryCodes: ["a".repeat(64)] } }), {
        status: 201, headers: { "content-type": "application/json" },
      }),
    },
  };
  const factory = (_connectionString: string) => ({
    get: async <T,>() => structuredClone(saved) as T | undefined,
    put: async (value: unknown) => { saved = structuredClone(value); },
  });
  const api = new SafeFamState(durable as never, env as never, factory);
  return { api, getSaved: () => saved, getDoReads: () => doReads, getDoWrites: () => doWrites };
}

test("Hyperdrive mode persists account registration to PostgreSQL and not Durable Object storage", async () => {
  const h = stateHarness(emptyState());
  const response = await h.api.fetch(new Request("https://devicescope.test/api/v1/auth/register", {
    method: "POST",
    headers: { "x-requested-with": "devicescope", "content-type": "application/json" },
    body: JSON.stringify({ username: "persist_user", password: "correct-horse-battery" }),
  }));
  assert.equal(response.status, 201);
  assert.ok((h.getSaved() as any).users.persist_user);
  assert.equal(h.getDoReads(), 0);
  assert.equal(h.getDoWrites(), 0);
});

test("Hyperdrive mode fails closed when the imported PostgreSQL snapshot is missing", async () => {
  const h = stateHarness(undefined);
  const response = await h.api.fetch(new Request("https://devicescope.test/api/v1/health"));
  assert.equal(response.status, 503);
  assert.equal(h.getDoReads(), 0, "must not fall back to old Durable Object state");
  assert.equal(h.getDoWrites(), 0);
});
