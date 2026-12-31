import test from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index";

async function sha256(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

test("authenticated order list uses normalized PostgreSQL repository", async () => {
  const token = "session-token-for-normalized-order-test";
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const snapshot = {
    users: { owner: { id: ownerId, username: "owner", salt: "", passwordHash: "" } },
    sessions: { [await sha256(token)]: { userId: ownerId, expiresAt: Date.now() + 60_000 } },
    pairCodes: {}, devices: {}, rates: {}, recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {},
  };
  const durable = {
    storage: { get: async () => { throw new Error("Durable Object fallback must not be used"); }, put: async () => {} },
    blockConcurrencyWhile: async (callback: () => Promise<unknown>) => callback(),
  };
  const env = {
    HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" },
    USER_MANAGER: { fetch: async () => new Response("{}") },
  };
  let queriedOwner: string | undefined;
  const api = new SafeFamState(
    durable as never,
    env as never,
    () => ({ get: async <T,>() => structuredClone(snapshot) as T, put: async () => {} }),
    () => ({ listOwnedDevices: async () => [] }),
    () => ({ listOwnedLicenses: async () => [] }),
    () => ({
      listOwnedOrders: async (userId: string) => {
        queriedOwner = userId;
        return [{ id: "22222222-2222-4222-8222-222222222222", planId: "professional", status: "pending_review" }];
      },
      createOrder: async () => ({}), setQuote: async () => ({ kind: "not_found" as const }),
      submitPaymentReference: async () => ({ kind: "not_found" as const }),
    }),
  );
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/orders", {
    headers: { cookie: `ds_session=${token}` },
  }));
  assert.equal(response.status, 200);
  assert.equal(queriedOwner, ownerId);
  const payload = await response.json() as { data: Array<{ planId: string }> };
  assert.equal(payload.data.length, 1);
  assert.equal(payload.data[0].planId, "professional");
});

test("normalized order list fails closed when PostgreSQL is unavailable", async () => {
  const token = "session-token-for-normalized-order-error";
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const snapshot = {
    users: { owner: { id: ownerId, username: "owner", salt: "", passwordHash: "" } },
    sessions: { [await sha256(token)]: { userId: ownerId, expiresAt: Date.now() + 60_000 } },
    pairCodes: {}, devices: {}, rates: {}, recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {},
  };
  const durable = {
    storage: { get: async () => undefined, put: async () => {} },
    blockConcurrencyWhile: async (callback: () => Promise<unknown>) => callback(),
  };
  const env = {
    HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" },
    USER_MANAGER: { fetch: async () => new Response("{}") },
  };
  const api = new SafeFamState(
    durable as never,
    env as never,
    () => ({ get: async <T,>() => structuredClone(snapshot) as T, put: async () => {} }),
    () => ({ listOwnedDevices: async () => [] }),
    () => ({ listOwnedLicenses: async () => [] }),
    () => ({
      listOwnedOrders: async () => { throw new Error("database unavailable"); },
      createOrder: async () => ({}), setQuote: async () => ({ kind: "not_found" as const }),
      submitPaymentReference: async () => ({ kind: "not_found" as const }),
    }),
  );
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/orders", {
    headers: { cookie: `ds_session=${token}` },
  }));
  assert.equal(response.status, 503);
});
