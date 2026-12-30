import { test } from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index.ts";

class MemoryStorage {
  value: unknown;
  async get<T>(_key: string): Promise<T | undefined> { return this.value as T | undefined; }
  async put<T>(_key: string, value: T): Promise<void> { this.value = structuredClone(value); }
}
function harness(options: { malformedIssue?: boolean; failFinalizeOnce?: boolean; adminApiToken?: string; licenseSigningSecret?: string; requireLicenseForPairing?: boolean } = {}) {
  const storage = new MemoryStorage();
  const state = { storage, async blockConcurrencyWhile<T>(fn: () => Promise<T>) { return fn(); } };
  const accounts = new Map<string, { username: string; codes: string[] }>();
  const operations = new Map<string, { accountId: string; username: string; recoveryCode: string; codes: string[]; committed: boolean; finalized: boolean }>();
  let failFinalize = options.failFinalizeOnce === true;
  const env = {
    ADMIN_API_TOKEN: options.adminApiToken,
    LICENSE_SIGNING_SECRET: options.licenseSigningSecret,
    REQUIRE_LICENSE_FOR_PAIRING: options.requireLicenseForPairing ? "true" : "false",
    USER_MANAGER: { fetch: async (req: Request) => {
    const path = new URL(req.url).pathname.replace(/^\/+/, "");
    const payload = await req.json() as any;
    if (path === "health") return new Response(JSON.stringify({ data: { ok: true } }));
    if (path === "issue") {
      const codes = options.malformedIssue ? ["bad"] : ["a".repeat(64)];
      accounts.set(payload.accountId, { username: payload.username, codes });
      return new Response(JSON.stringify({ data: { recoveryCodes: codes } }), { status: 201 });
    }
    const account = accounts.get(payload.accountId);
    if (!account || account.username !== payload.username)
      return new Response(JSON.stringify({ message: "Wrong username or recovery code" }), { status: 401 });
    if (path === "prepare") {
      const existing = operations.get(payload.operationId);
      if (existing) {
        if (existing.recoveryCode !== payload.recoveryCode)
          return new Response(JSON.stringify({ message: "Operation mismatch" }), { status: 409 });
        return new Response(JSON.stringify({ data: { status: "prepared", recoveryCodes: existing.codes } }));
      }
      if (!account.codes.includes(payload.recoveryCode))
        return new Response(JSON.stringify({ message: "Wrong username or recovery code" }), { status: 401 });
      const codes = ["c".repeat(64)];
      operations.set(payload.operationId, { accountId: payload.accountId, username: payload.username, recoveryCode: payload.recoveryCode, codes, committed: false, finalized: false });
      return new Response(JSON.stringify({ data: { status: "prepared", recoveryCodes: codes } }));
    }
    if (path === "commit") {
      const operation = operations.get(payload.operationId);
      if (!operation) return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
      operation.committed = true;
      return new Response(JSON.stringify({ data: { committed: true } }));
    }
    if (path === "finalize") {
      const operation = operations.get(payload.operationId);
      if (!operation) return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
      if (!operation.committed) return new Response(JSON.stringify({ message: "Not committed" }), { status: 409 });
      if (failFinalize) { failFinalize = false; return new Response(JSON.stringify({ message: "Temporary failure" }), { status: 503 }); }
      if (!operation.finalized) {
        account.codes = operation.codes;
        operation.finalized = true;
      }
      return new Response(JSON.stringify({ data: { finalized: true } }));
    }
    return new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
  } } };
  const worker = new SafeFamState(state as any, env as any);
  const call = (path: string, body?: unknown, cookie?: string, adminToken?: string) => worker.fetch(new Request("https://unit.test/api/v1/" + path, {
    method: path === "auth/me" || path === "health" || path === "devices" || (path === "orders" && body === undefined) || path === "licenses" || (path === "support/tickets" && body === undefined) || path === "admin/orders" || path === "admin/support/tickets" || path === "agent/commands" || path === "agent/settings" || /^devices\/[^/]+\/(permissions|sync-status|emergency-report|usage-report)$/.test(path) ? "GET" : "POST",
    headers: { "x-requested-with": "devicescope", ...(body === undefined ? {} : { "content-type": "application/json" }), ...(adminToken ? { "x-admin-token": adminToken } : {}), ...(cookie?.startsWith("Bearer ") ? { authorization: cookie } : cookie ? { cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }));
  return { call };
}
const validUser = { username: "tester_1", password: "correct-horse-battery" };
const operationId = "123e4567-e89b-42d3-a456-426614174000";

test("registration validates and returns exactly one server recovery code", async () => {
  const h = harness();
  const r = await h.call("auth/register", validUser);
  assert.equal(r.status, 201);
  const data = (await r.json() as any).data;
  assert.equal(data.recoveryCodes.length, 1);
  assert.match(data.recoveryCodes[0], /^[a-f0-9]{64}$/);
  assert.ok(r.headers.get("set-cookie")?.includes("HttpOnly"));
});

test("registration rejects malformed User Manager credentials before creating an account", async () => {
  const h = harness({ malformedIssue: true });
  const r = await h.call("auth/register", validUser);
  assert.equal(r.status, 502);
});

test("recovery finalizes once, rotates codes, and invalidates prior sessions", async () => {
  const h = harness();
  const first = await h.call("auth/register", validUser);
  const oldCookie = first.headers.get("set-cookie")!.split(";")[0];
  const recovery = { username: validUser.username, recoveryCode: "a".repeat(64), newPassword: "a-new-correct-password", operationId };
  const recovered = await h.call("auth/recover", recovery);
  assert.equal(recovered.status, 200);
  const data = (await recovered.json() as any).data;
  assert.equal(data.recoveryCodes.length, 1);
  assert.equal((await h.call("auth/me", undefined, oldCookie)).status, 401);
  assert.equal((await h.call("auth/login", { username: validUser.username, password: "a-new-correct-password" })).status, 200);
  const replay = await h.call("auth/recover", recovery);
  assert.equal(replay.status, 200);
  assert.deepEqual((await replay.json() as any).data.recoveryCodes, data.recoveryCodes);
});

test("recovery can resume after a transient finalize failure using the same operation id", async () => {
  const h = harness({ failFinalizeOnce: true });
  await h.call("auth/register", validUser);
  const recovery = { username: validUser.username, recoveryCode: "a".repeat(64), newPassword: "a-new-correct-password", operationId };
  assert.equal((await h.call("auth/recover", recovery)).status, 503);
  const retry = await h.call("auth/recover", recovery);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json() as any).data.recoveryCodes.length, 1);
});

test("logout-all revokes every session for the authenticated account", async () => {
  const h = harness();
  const first = await h.call("auth/register", validUser);
  const cookie1 = first.headers.get("set-cookie")!.split(";")[0];
  const second = await h.call("auth/login", validUser);
  const cookie2 = second.headers.get("set-cookie")!.split(";")[0];
  assert.equal(second.status, 200);
  const revoked = await h.call("auth/logout-all", {}, cookie1);
  assert.equal(revoked.status, 200);
  assert.equal((await h.call("auth/me", undefined, cookie2)).status, 401);
});

test("logout-all requires a valid session", async () => {
  const h = harness();
  assert.equal((await h.call("auth/logout-all", {})).status, 401);
});

test("health probe verifies the User Manager service binding", async () => {
  const h = harness();
  const r = await h.call("health");
  assert.equal(r.status, 200);
  assert.equal((await r.json() as any).data.userManager, true);
});


test("authenticated panel lists owned devices and returns permissions and sync history", async () => {
  const h = harness();
  const registered = await h.call("auth/register", validUser);
  const cookie = registered.headers.get("set-cookie")!.split(";")[0];
  const pairingCodeResponse = await h.call("devices/pairing-code", {}, cookie);
  assert.equal(pairingCodeResponse.status, 200);
  const pairingCode = (await pairingCodeResponse.json() as any).data.code;
  const paired = await h.call("pairing", {
    code: pairingCode, name: "Test Android", model: "Pixel Test", androidVersion: "Android 15"
  });
  assert.equal(paired.status, 201);
  const pairedData = (await paired.json() as any).data;

  const listed = await h.call("devices", undefined, cookie);
  assert.equal(listed.status, 200);
  const devices = (await listed.json() as any).data;
  assert.equal(devices.length, 1);
  assert.equal(devices[0].id, pairedData.deviceId);
  assert.equal(devices[0].name, "Test Android");
  assert.equal(devices[0].connectionStatus, "online");

  const permissions = await h.call(`devices/${pairedData.deviceId}/permissions`, undefined, cookie);
  assert.equal(permissions.status, 200);
  assert.deepEqual((await permissions.json() as any).data.permissions.map((p: any) => [p.feature, p.granted]), [
    ["location", false], ["activity", false]
  ]);

  const batchId = "223e4567-e89b-42d3-a456-426614174000";
  const eventId = "323e4567-e89b-42d3-a456-426614174000";
  const synced = await h.call("agent/sync", {
    batchId, events: [{ clientEventId: eventId, occurredAt: new Date().toISOString(), type: "screen_on" }]
  }, "Bearer " + pairedData.token);
  assert.equal(synced.status, 200);
  assert.equal((await synced.json() as any).data.rejected, 1);

  const syncStatus = await h.call(`devices/${pairedData.deviceId}/sync-status`, undefined, cookie);
  assert.equal(syncStatus.status, 200);
  const recent = (await syncStatus.json() as any).data.recent;
  assert.equal(recent.length, 1);
  assert.equal(recent[0].status, "rejected");
  assert.equal(recent[0].rejected, 1);

  const other = await h.call("auth/register", { username: "tester_2", password: "another-correct-password" });
  const otherCookie = other.headers.get("set-cookie")!.split(";")[0];
  const isolated = await h.call("devices", undefined, otherCookie);
  assert.deepEqual((await isolated.json() as any).data, []);
  assert.equal((await h.call("devices", undefined)).status, 401);
});


test("device consent enables privacy-minimized app usage sync and emergency polling", async () => {
  const h = harness();
  const registered = await h.call("auth/register", validUser);
  const cookie = registered.headers.get("set-cookie")!.split(";")[0];
  const codeResponse = await h.call("devices/pairing-code", {}, cookie);
  const code = (await codeResponse.json() as any).data.code;
  const paired = await h.call("pairing", {
    code, name: "Consent Android", model: "Pixel Test", androidVersion: "Android 15"
  });
  const device = (await paired.json() as any).data;
  const token = "Bearer " + device.token;

  const consent = await h.call("agent/consent", {
    feature: "activity", granted: true, noticeVersion: "2026-12-30", source: "on_device"
  }, token);
  assert.equal(consent.status, 200);

  const end = Date.now();
  const start = end - 30 * 60 * 1000;
  const sync = await h.call("agent/sync", {
    batchId: "423e4567-e89b-42d3-a456-426614174000",
    events: [{
      clientEventId: "523e4567-e89b-42d3-a456-426614174000",
      type: "app_usage",
      packageName: "com.example.reader",
      foregroundMs: 120000,
      intervalStartAt: new Date(start).toISOString(),
      intervalEndAt: new Date(end).toISOString(),
      occurredAt: new Date(end).toISOString()
    }]
  }, token);
  assert.equal(sync.status, 200);
  assert.equal((await sync.json() as any).data.accepted, 1);

  const usageReport = await h.call(`devices/${device.deviceId}/usage-report`, undefined, cookie);
  assert.equal(usageReport.status, 200);
  const usageData = (await usageReport.json() as any).data;
  assert.equal(usageData.enabled, true);
  assert.equal(usageData.apps[0].packageName, "com.example.reader");
  assert.equal(usageData.apps[0].totalForegroundMs, 120000);

  const emergencyWithoutLocationConsent = await h.call(`devices/${device.deviceId}/emergency`, {}, cookie);
  assert.equal(emergencyWithoutLocationConsent.status, 409, "emergency location cannot start without explicit on-device location consent");
  const locationConsent = await h.call("agent/consent", {
    feature: "location", granted: true, noticeVersion: "2026-12-30", source: "on_device"
  }, token);
  assert.equal(locationConsent.status, 200);

  const emergency = await h.call(`devices/${device.deviceId}/emergency`, {}, cookie);
  assert.equal(emergency.status, 200);
  const polled = await h.call("agent/commands", undefined, token);
  assert.equal(polled.status, 200);
  const commands = (await polled.json() as any).data.commands;
  assert.equal(commands.length, 1);
  assert.equal(commands[0].type, "emergency_mode");
  assert.equal(commands[0].locationAllowed, true);

  const ack = await h.call("agent/commands/ack", { commandId: commands[0].id }, token);
  assert.equal(ack.status, 200);
  assert.equal((await ack.json() as any).data.acknowledged, true);
  const locationBatch = await h.call("agent/sync", {
    batchId: "823e4567-e89b-42d3-a456-426614174000",
    locations: [{
      clientEventId: "923e4567-e89b-42d3-a456-426614174000",
      recordedAt: new Date().toISOString(), latitude: 52.52, longitude: 13.405, accuracyM: 18
    }]
  }, token);
  assert.equal((await locationBatch.json() as any).data.accepted, 1, "consented location is accepted only during emergency mode");
  const locationReport = await h.call(`devices/${device.deviceId}/emergency-report`, undefined, cookie);
  assert.equal((await locationReport.json() as any).data.lastLocation.latitude, 52.52);

  const afterAck = await h.call("agent/commands", undefined, token);
  assert.deepEqual((await afterAck.json() as any).data.commands, []);

  const stopped = await h.call(`devices/${device.deviceId}/emergency/stop`, {}, cookie);
  assert.equal(stopped.status, 200);
  assert.equal((await stopped.json() as any).data.stopped, true);
  const stoppedReport = await h.call(`devices/${device.deviceId}/emergency-report`, undefined, cookie);
  assert.equal((await stoppedReport.json() as any).data.emergencyMode, false);
  const stoppedSettings = await h.call("agent/settings", undefined, token);
  assert.equal((await stoppedSettings.json() as any).data.emergencyMode, false);
  assert.deepEqual((await (await h.call("agent/commands", undefined, token)).json() as any).data.commands, []);
  const locationAfterStop = await h.call("agent/sync", {
    batchId: "a23e4567-e89b-42d3-a456-426614174000",
    locations: [{
      clientEventId: "b23e4567-e89b-42d3-a456-426614174000",
      recordedAt: new Date().toISOString(), latitude: 52.521, longitude: 13.406, accuracyM: 20
    }]
  }, token);
  assert.equal((await locationAfterStop.json() as any).data.rejected, 1, "location uploads are rejected immediately after emergency stop");

  const revoked = await h.call("agent/consent", {
    feature: "activity", granted: false, noticeVersion: "2026-12-30", source: "on_device"
  }, token);
  assert.equal(revoked.status, 200);
  const report = await h.call(`devices/${device.deviceId}/emergency-report`, undefined, cookie);
  assert.equal(report.status, 200);
  assert.equal((await report.json() as any).data.events.length, 1, "previously collected records remain subject to the 30-day retention policy");
  const hiddenUsage = await h.call(`devices/${device.deviceId}/usage-report`, undefined, cookie);
  const hiddenUsageData = (await hiddenUsage.json() as any).data;
  assert.equal(hiddenUsageData.enabled, false);
  assert.deepEqual(hiddenUsageData.apps, []);

  const afterRevocation = await h.call("agent/sync", {
    batchId: "623e4567-e89b-42d3-a456-426614174000",
    events: [{
      clientEventId: "723e4567-e89b-42d3-a456-426614174000",
      type: "app_usage",
      packageName: "com.example.reader",
      foregroundMs: 30000,
      intervalStartAt: new Date(Date.now() - 60000).toISOString(),
      intervalEndAt: new Date().toISOString(),
      occurredAt: new Date().toISOString()
    }]
  }, token);
  assert.equal((await afterRevocation.json() as any).data.rejected, 1, "revoked consent blocks subsequent uploads");

  const unpaired = await h.call("agent/unpair", {}, token);
  assert.equal(unpaired.status, 200);
  assert.equal((await unpaired.json() as any).data.revoked, true);
  const revokedToken = await h.call("agent/settings", undefined, token);
  assert.equal(revokedToken.status, 401, "unpairing invalidates the device token");
  const devices = await h.call("devices", undefined, cookie);
  assert.equal((await devices.json() as any).data[0].connectionStatus, "revoked");
});


test("orders, signed license issuance, seat enforcement, and support tickets are server-backed", async () => {
  const adminToken = "admin-secret-for-tests-0123456789";
  const signingSecret = "license-signing-secret-for-tests-0123456789";
  const h = harness({ adminApiToken: adminToken, licenseSigningSecret: signingSecret, requireLicenseForPairing: true });
  const registered = await h.call("auth/register", validUser);
  const cookie = registered.headers.get("set-cookie")!.split(";")[0];

  const unauthorized = await h.call("admin/orders");
  assert.equal(unauthorized.status, 401);

  const created = await h.call("orders", { planId: "starter", seats: 1, termDays: 30 }, cookie);
  assert.equal(created.status, 201);
  const order = (await created.json() as any).data.order;
  assert.equal(order.status, "awaiting_quote");

  const quote = await h.call(`admin/orders/${order.id}/quote`, { amountMinor: 125000, currency: "IRR" }, undefined, adminToken);
  assert.equal(quote.status, 200);
  assert.equal((await quote.json() as any).data.order.status, "awaiting_payment");

  const payment = await h.call(`orders/${order.id}/payment`, { reference: "BANK-REF-2026-001" }, cookie);
  assert.equal(payment.status, 200);
  assert.equal((await payment.json() as any).data.order.status, "pending_review");

  const approved = await h.call(`admin/orders/${order.id}/approve`, {}, undefined, adminToken);
  assert.equal(approved.status, 200);
  const licenseCode = (await approved.json() as any).data.licenseCode;
  assert.match(licenseCode, /^[0-9a-f-]{36}\.[0-9a-f]{64}$/i);

  const replay = await h.call(`admin/orders/${order.id}/approve`, {}, undefined, adminToken);
  assert.equal((await replay.json() as any).data.licenseCode, licenseCode, "license code is deterministically re-issued without storing plaintext");

  const pairingCodeResponse = await h.call("devices/pairing-code", {}, cookie);
  const pairingCode = (await pairingCodeResponse.json() as any).data.code;
  const beforeRedeem = await h.call("pairing", { code: pairingCode, name: "Licensed Device", model: "Test", androidVersion: "15" });
  assert.equal(beforeRedeem.status, 402, "production pairing is blocked until license redemption");

  const redeemed = await h.call("licenses/redeem", { code: licenseCode }, cookie);
  assert.equal(redeemed.status, 200);
  assert.equal((await redeemed.json() as any).data.redeemed, true);

  const usablePairingCode = await h.call("devices/pairing-code", {}, cookie);
  const usableCode = (await usablePairingCode.json() as any).data.code;
  const paired = await h.call("pairing", { code: usableCode, name: "Licensed Device", model: "Test", androidVersion: "15" });
  assert.equal(paired.status, 201);
  const secondCodeResponse = await h.call("devices/pairing-code", {}, cookie);
  const secondCode = (await secondCodeResponse.json() as any).data.code;
  const overSeat = await h.call("pairing", { code: secondCode, name: "Second Device", model: "Test", androidVersion: "15" });
  assert.equal(overSeat.status, 409, "license seat limits are enforced on device pairing");

  const ticket = await h.call("support/tickets", { subject: "Activation help", message: "Please help me activate my licensed device." }, cookie);
  assert.equal(ticket.status, 201);
  const ticketId = (await ticket.json() as any).data.ticket.id;
  const reply = await h.call(`admin/support/tickets/${ticketId}/reply`, { reply: "Your license is active. Please try pairing again." }, undefined, adminToken);
  assert.equal(reply.status, 200);
  const userTickets = await h.call("support/tickets", undefined, cookie);
  const userTicket = (await userTickets.json() as any).data[0];
  assert.equal(userTicket.status, "answered");
  assert.match(userTicket.reply, /license is active/);
});
