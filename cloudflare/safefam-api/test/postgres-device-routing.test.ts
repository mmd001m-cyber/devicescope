import test from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index";


function emptySnapshot() {
  return { users: {}, sessions: {}, pairCodes: {}, devices: {}, rates: {}, recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {} };
}
\nasync function sha256(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

test("authenticated device list uses normalized PostgreSQL repository in Hyperdrive mode", async () => {
  const token = "session-token-for-normalized-device-test";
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
    () => ({
      revokeOwnedDevice: async () => ({ kind: "not_found" as const }),
      issuePairingCode: async () => "issued" as const,
      pairDevice: async () => ({ kind: "invalid_code" as const }),
      getActiveAgentDevice: async () => undefined,
      getOwnedDevice: async () => undefined,
      saveAgentDevice: async () => {},
      listOwnedDevices: async (userId: string) => {
        queriedOwner = userId;
        return [{
          id: "22222222-2222-4222-8222-222222222222",
          name: "Owner phone",
          model: "Android",
          androidVersion: "15",
          connectionStatus: "online",
          lastSeenAt: "2026-12-31T12:00:00.000Z",
          lastSyncAt: null,
        }];
      },
    }),
  );
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/devices", {
    headers: { cookie: `ds_session=${token}` },
  }));
  assert.equal(response.status, 200);
  assert.equal(queriedOwner, ownerId);
  const payload = await response.json() as { data: Array<{ name: string }> };
  const devices = payload.data;
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, "Owner phone");
});

test("normalized device list returns 503 when PostgreSQL read fails", async () => {
  const token = "session-token-for-normalized-device-error";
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
    () => ({
      listOwnedDevices: async () => { throw new Error("database unavailable"); },
      revokeOwnedDevice: async () => ({ kind: "not_found" as const }),
      issuePairingCode: async () => "issued" as const,
      pairDevice: async () => ({ kind: "invalid_code" as const }),
      getActiveAgentDevice: async () => undefined,
      getOwnedDevice: async () => undefined,
      saveAgentDevice: async () => {},
    }),
  );
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/devices", {
    headers: { cookie: `ds_session=${token}` },
  }));
  assert.equal(response.status, 503);
});


test("device revocation route delegates owner and device ids to PostgreSQL", async () => {
  const token = "session-token-for-device-revoke";
  const ownerId = "11111111-1111-4111-8111-111111111111";
  const deviceId = "22222222-2222-4222-8222-222222222222";
  const snapshot = {
    users: { owner: { id: ownerId, username: "owner", salt: "", passwordHash: "" } },
    sessions: { [await sha256(token)]: { userId: ownerId, expiresAt: Date.now() + 60_000 } },
    pairCodes: {}, devices: {}, rates: {}, recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {},
  };
  const durable = {
    storage: { get: async () => undefined, put: async () => {} },
    blockConcurrencyWhile: async (callback: () => Promise<unknown>) => callback(),
  };
  const env = { HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" }, USER_MANAGER: { fetch: async () => new Response("{}") } };
  let args: unknown[] = [];
  const api = new SafeFamState(
    durable as never, env as never,
    () => ({ get: async <T,>() => structuredClone(snapshot) as T, put: async () => {} }),
    () => ({
      listOwnedDevices: async () => [],
      issuePairingCode: async () => "issued" as const,
      pairDevice: async () => ({ kind: "invalid_code" as const }),
      getActiveAgentDevice: async () => undefined,
      getOwnedDevice: async () => undefined,
      saveAgentDevice: async () => {},
      revokeOwnedDevice: async (...values: unknown[]) => {
        args = values;
        return { kind: "revoked" as const, revokedAt: "2026-12-31T12:00:00.000Z" };
      },
    }),
  );
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/devices/" + deviceId + "/revoke", {
    method: "POST", headers: { cookie: "ds_session=" + token, "x-requested-with": "devicescope" },
  }));
  assert.equal(response.status, 200);
  assert.equal(args[0], ownerId);
  assert.equal(args[1], deviceId);
  assert.equal(typeof args[2], "string");
  assert.equal((args[2] as string).length, 64);
  const payload = await response.json() as { data: { revoked: boolean; replayed: boolean } };
  assert.equal(payload.data.revoked, true);
  assert.equal(payload.data.replayed, false);
});


test("pairing-code route delegates issuance to normalized PostgreSQL", async () => {
  const token = "session-token-for-pairing-code";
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
  let issued: unknown[] = [];
  const api = new SafeFamState(durable as never, {
    HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" },
    USER_MANAGER: { fetch: async () => new Response("{}") },
  } as never, () => ({ get: async <T,>() => structuredClone(snapshot) as T, put: async () => {} }), () => ({
    listOwnedDevices: async () => [],
    revokeOwnedDevice: async () => ({ kind: "not_found" as const }),
    issuePairingCode: async (...args: unknown[]) => { issued = args; return "issued" as const; },
    pairDevice: async () => ({ kind: "invalid_code" as const }),
    getActiveAgentDevice: async () => undefined,
    getOwnedDevice: async () => undefined,
    saveAgentDevice: async () => {},
  }));
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/devices/pairing-code", {
    method: "POST", headers: { cookie: "ds_session=" + token, "x-requested-with": "devicescope", "content-type": "application/json" },
    body: JSON.stringify({ demo: false }),
  }));
  assert.equal(response.status, 200);
  assert.equal(issued[0], ownerId);
  assert.equal(typeof issued[1], "string");
  assert.equal((issued[1] as string).length, 64);
  assert.equal(issued[2], false);
  assert.ok(issued[3] instanceof Date);
});

test("pairing route creates a normalized PostgreSQL device and returns its one-time token", async () => {
  let paired: Record<string, unknown> | undefined;
  const durable = {
    storage: { get: async () => undefined, put: async () => {} },
    blockConcurrencyWhile: async (callback: () => Promise<unknown>) => callback(),
  };
  const api = new SafeFamState(durable as never, {
    HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" },
    REQUIRE_LICENSE_FOR_PAIRING: "true",
    USER_MANAGER: { fetch: async () => new Response("{}") },
  } as never, () => ({ get: async <T,>() => emptySnapshot() as T, put: async () => {} }), () => ({
    listOwnedDevices: async () => [],
    revokeOwnedDevice: async () => ({ kind: "not_found" as const }),
    issuePairingCode: async () => "issued" as const,
    pairDevice: async (input: Record<string, unknown>) => {
      paired = input;
      return { kind: "paired" as const, owner: "owner", demo: false };
    },
    getActiveAgentDevice: async () => undefined,
    getOwnedDevice: async () => undefined,
    saveAgentDevice: async () => {},
  }));
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/pairing", {
    method: "POST", headers: { "x-requested-with": "devicescope", "content-type": "application/json" },
    body: JSON.stringify({ code: "ABCDEF123456", name: "Phone", model: "Model X", androidVersion: "14" }),
  }));
  assert.equal(response.status, 201);
  assert.equal(paired?.requireLicense, true);
  assert.equal(paired?.name, "Phone");
  assert.equal(typeof paired?.codeHash, "string");
  assert.notEqual(paired?.codeHash, "ABCDEF123456");
  const payload = await response.json() as { data: { deviceId: string; token: string; owner: string } };
  assert.equal(payload.data.owner, "owner");
  assert.equal(payload.data.token.length, 64);
});

test("Agent settings authenticates from normalized PostgreSQL and persists using the original token fence", async () => {
  const bearer = "agent-bearer-token";
  const tokenHash = await sha256(bearer);
  let queriedHash = "", persistedExpectedHash = "";
  const device = {
    id: "22222222-2222-4222-8222-222222222222", userId: "11111111-1111-4111-8111-111111111111",
    owner: "owner", name: "Phone", model: "Model X", androidVersion: "14", tokenHash,
    demo: false, consents: {}, records: [], seenIds: [], batches: [], syncLogs: [], lastSeenAt: Date.now(),
  };
  const durable = {
    storage: { get: async () => undefined, put: async () => {} },
    blockConcurrencyWhile: async (callback: () => Promise<unknown>) => callback(),
  };
  const api = new SafeFamState(durable as never, {
    HYPERDRIVE: { connectionString: "postgres://hyperdrive.test" },
    USER_MANAGER: { fetch: async () => new Response("{}") },
  } as never, () => ({ get: async <T,>() => emptySnapshot() as T, put: async () => {} }), () => ({
    listOwnedDevices: async () => [],
    revokeOwnedDevice: async () => ({ kind: "not_found" as const }),
    issuePairingCode: async () => "issued" as const,
    pairDevice: async () => ({ kind: "invalid_code" as const }),
    getActiveAgentDevice: async (hash: string) => { queriedHash = hash; return structuredClone(device); },
    getOwnedDevice: async () => undefined,
    saveAgentDevice: async (_value: Record<string, unknown>, expected?: string) => { persistedExpectedHash = expected ?? ""; },
  }));
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/agent/settings", {
    headers: { authorization: "Bearer " + bearer, "x-requested-with": "devicescope" },
  }));
  assert.equal(response.status, 200);
  assert.equal(queriedHash, tokenHash);
  assert.equal(persistedExpectedHash, tokenHash);
});
