import test from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index";

const token = "a".repeat(64);
async function sha256(value: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

test("sync rejects queued activity from before the latest consent grant", async () => {
  const now = Date.now();
  const consentAt = now - 5_000;
  const deviceId = crypto.randomUUID();
  const device = {
    id: deviceId,
    userId: "owner-1",
    owner: "owner",
    name: "test device",
    model: "test",
    androidVersion: "Android test",
    tokenHash: await sha256(token),
    demo: false,
    consents: {
      activity: {
        granted: true,
        decidedAt: consentAt,
        noticeVersion: "v1",
        source: "on_device" as const,
      },
    },
    records: [] as Array<Record<string, unknown>>,
    seenIds: [] as string[],
    batches: [] as string[],
    syncLogs: [],
    lastSeenAt: now,
  };
  const store: Record<string, unknown> = {
    users: {}, sessions: {}, pairCodes: {}, devices: { [deviceId]: device },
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
  };
  const api = new SafeFamState(state, env as never);

  const oldAt = consentAt - 1_000;
  const oldResponse = await api.fetch(new Request("https://devicescope.test/api/v1/agent/sync", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "x-requested-with": "devicescope",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      batchId: crypto.randomUUID(),
      events: [{
        clientEventId: crypto.randomUUID(),
        type: "app_usage",
        packageName: "com.example.app",
        foregroundMs: 500,
        intervalStartAt: new Date(oldAt - 500).toISOString(),
        intervalEndAt: new Date(oldAt).toISOString(),
        occurredAt: new Date(oldAt).toISOString(),
      }],
    }),
  }));
  const oldResult = await oldResponse.json() as { data: { accepted: number; rejected: number } };
  assert.equal(oldResult.data.accepted, 0);
  assert.equal(oldResult.data.rejected, 1);

  const newAt = Date.now();
  const newResponse = await api.fetch(new Request("https://devicescope.test/api/v1/agent/sync", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "x-requested-with": "devicescope",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      batchId: crypto.randomUUID(),
      events: [{
        clientEventId: crypto.randomUUID(),
        type: "app_usage",
        packageName: "com.example.app",
        foregroundMs: 500,
        intervalStartAt: new Date(newAt - 1_000).toISOString(),
        intervalEndAt: new Date(newAt - 500).toISOString(),
        occurredAt: new Date(newAt).toISOString(),
      }],
    }),
  }));
  const newResult = await newResponse.json() as { data: { accepted: number; rejected: number } };
  assert.equal(newResult.data.accepted, 1);
  assert.equal(newResult.data.rejected, 0);
});
