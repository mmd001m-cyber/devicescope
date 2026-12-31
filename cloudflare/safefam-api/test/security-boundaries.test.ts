import test from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index";

const browserToken = "b".repeat(64);

async function digest(value: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fixture(envOverrides: Record<string, unknown> = {}) {
  const ownerId = crypto.randomUUID();
  const otherOwnerId = crypto.randomUUID();
  const deviceId = crypto.randomUUID();
  const store: Record<string, any> = {
    users: {
      owner: { id: ownerId, username: "owner", salt: "", passwordHash: "" },
      other: { id: otherOwnerId, username: "other", salt: "", passwordHash: "" },
    },
    sessions: {},
    pairCodes: {},
    devices: {
      [deviceId]: {
        id: deviceId, userId: otherOwnerId, owner: "other", name: "private phone",
        model: "test", androidVersion: "test", tokenHash: "0".repeat(64), demo: false,
        consents: {}, records: [], seenIds: [], batches: [], syncLogs: [], lastSeenAt: Date.now(),
      },
    },
    rates: {}, recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {},
  };
  const state = {
    storage: {
      get: async <T,>(_key: string): Promise<T | undefined> => structuredClone(store) as T,
      put: async <T,>(_key: string, value: T): Promise<void> => {
        for (const key of Object.keys(store)) delete store[key];
        Object.assign(store, structuredClone(value));
      },
    },
    blockConcurrencyWhile: async <T,>(callback: () => Promise<T>): Promise<T> => callback(),
  };
  const env = {
    USER_MANAGER: {
      fetch: async () => new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200, headers: { "content-type": "application/json" },
      }),
    },
    ...envOverrides,
  };
  return { api: new SafeFamState(state, env as never), store, ownerId, deviceId };
}

test("browser device APIs reject requests without a valid session", async () => {
  const { api } = fixture();
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/devices"));
  assert.equal(response.status, 401);
});

test("device detail APIs do not disclose another account's device", async () => {
  const { api, store, deviceId, ownerId } = fixture();
  store.sessions[await digest(browserToken)] = { userId: ownerId, expiresAt: Date.now() + 60_000 };
  const response = await api.fetch(new Request(`https://devicescope.test/api/v1/devices/${deviceId}/permissions`, {
    headers: { cookie: `ds_session=${browserToken}` },
  }));
  assert.equal(response.status, 404);
  const result = await response.json() as { message: string };
  assert.equal(result.message, "Device not found");
});

test("administrative order data requires the server-side admin token", async () => {
  const { api } = fixture({ ADMIN_API_TOKEN: "test-admin-secret" });
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/admin/orders"));
  assert.equal(response.status, 401);
});

test("state-changing browser requests require the application request header", async () => {
  const { api } = fixture();
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/auth/logout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }));
  assert.equal(response.status, 403);
});

test("SOS test events require current consent and are idempotent", async () => {
  const agentToken = "a".repeat(64);
  const { api, store, deviceId } = fixture();
  const device = store.devices[deviceId];
  device.tokenHash = await digest(agentToken);
  device.demoStartedAt = Date.now() - 1_000;
  device.demoEndsAt = Date.now() + 60_000;
  device.consents.activity = {
    granted: true, decidedAt: Date.now() - 500, noticeVersion: "v1", source: "on_device",
  };
  const clientEventId = crypto.randomUUID();
  const request = () => new Request("https://devicescope.test/api/v1/agent/sos-test", {
    method: "POST",
    headers: {
      authorization: `Bearer ${agentToken}`,
      "x-requested-with": "devicescope",
      "content-type": "application/json",
    },
    body: JSON.stringify({ clientEventId }),
  });
  const first = await api.fetch(request());
  assert.equal(first.status, 200);
  const firstBody = await first.json() as { data: { duplicate: boolean } };
  assert.equal(firstBody.data.duplicate, false);

  const replay = await api.fetch(request());
  assert.equal(replay.status, 200);
  const replayBody = await replay.json() as { data: { duplicate: boolean } };
  assert.equal(replayBody.data.duplicate, true);
  assert.equal(store.devices[deviceId].records.length, 1);
});

test("SOS test events are rejected when activity consent is absent", async () => {
  const agentToken = "c".repeat(64);
  const { api, store, deviceId } = fixture();
  const device = store.devices[deviceId];
  device.tokenHash = await digest(agentToken);
  device.demoStartedAt = Date.now() - 1_000;
  device.demoEndsAt = Date.now() + 60_000;
  const response = await api.fetch(new Request("https://devicescope.test/api/v1/agent/sos-test", {
    method: "POST",
    headers: {
      authorization: `Bearer ${agentToken}`,
      "x-requested-with": "devicescope",
      "content-type": "application/json",
    },
    body: JSON.stringify({ clientEventId: crypto.randomUUID() }),
  }));
  assert.equal(response.status, 403);
});

test("owner device revocation clears consent and invalidates the old agent token", async () => {
  const agentToken = "d".repeat(64);
  const { api, store, ownerId, deviceId } = fixture();
  store.sessions[await digest(browserToken)] = { userId: ownerId, expiresAt: Date.now() + 60_000 };
  const device = store.devices[deviceId];
  device.userId = ownerId;
  device.owner = "owner";
  device.tokenHash = await digest(agentToken);
  device.consents = {
    location: { granted: true, decidedAt: Date.now() - 1_000, noticeVersion: "v1", source: "on_device" },
    activity: { granted: true, decidedAt: Date.now() - 1_000, noticeVersion: "v1", source: "on_device" },
  };
  device.emergencyMode = true;
  device.emergencyCommandId = crypto.randomUUID();

  const revoked = await api.fetch(new Request(`https://devicescope.test/api/v1/devices/${deviceId}/revoke`, {
    method: "POST",
    headers: {
      cookie: `ds_session=${browserToken}`,
      "x-requested-with": "devicescope",
      "content-type": "application/json",
    },
    body: "{}",
  }));
  assert.equal(revoked.status, 200);
  assert.equal(store.devices[deviceId].revokedAt > 0, true);
  assert.deepEqual(store.devices[deviceId].consents, {});
  assert.equal(store.devices[deviceId].emergencyMode, false);

  const oldToken = await api.fetch(new Request("https://devicescope.test/api/v1/agent/settings", {
    headers: { authorization: `Bearer ${agentToken}` },
  }));
  assert.equal(oldToken.status, 401);
});

test("state export is disabled by default and requires the admin token when enabled", async () => {
  const disabled = fixture();
  const disabledResponse = await disabled.api.fetch(new Request("https://devicescope.test/api/v1/admin/export-state"));
  assert.equal(disabledResponse.status, 404);

  const production = fixture({ ENVIRONMENT: "production", ENABLE_STATE_EXPORT: "true", ADMIN_API_TOKEN: "staging-export-secret" });
  const productionResponse = await production.api.fetch(new Request("https://devicescope.test/api/v1/admin/export-state", {
    headers: { "x-admin-token": "staging-export-secret" },
  }));
  assert.equal(productionResponse.status, 404);

  const enabled = fixture({ ENVIRONMENT: "staging", ENABLE_STATE_EXPORT: "true", ADMIN_API_TOKEN: "staging-export-secret" });
  const unauthorized = await enabled.api.fetch(new Request("https://devicescope.test/api/v1/admin/export-state"));
  assert.equal(unauthorized.status, 401);

  const exported = await enabled.api.fetch(new Request("https://devicescope.test/api/v1/admin/export-state", {
    headers: { "x-admin-token": "staging-export-secret" },
  }));
  assert.equal(exported.status, 200);
  const snapshot = await exported.json() as { format: string; users: Record<string, unknown>; recoveryOperations: Record<string, unknown> };
  assert.equal(snapshot.format, "devicescope-worker-state-v1");
  assert.ok(snapshot.users.owner);
  assert.deepEqual(snapshot.recoveryOperations, {});
});

test("state export refuses to copy short-lived plaintext recovery credentials", async () => {
  const enabled = fixture({ ENVIRONMENT: "staging", ENABLE_STATE_EXPORT: "true", ADMIN_API_TOKEN: "staging-export-secret" });
  enabled.store.recoveryOperations["123e4567-e89b-42d3-a456-426614174000"] = {
    userId: enabled.store.users.owner.id, username: "owner", passwordFingerprint: "a".repeat(64),
    recoveryCodeFingerprint: "b".repeat(64), recoveryCodes: ["c".repeat(64)],
    status: "finalized", createdAt: Date.now(),
  };
  const response = await enabled.api.fetch(new Request("https://devicescope.test/api/v1/admin/export-state", {
    headers: { "x-admin-token": "staging-export-secret" },
  }));
  assert.equal(response.status, 409);
});
