import { notifySupportChannels, type MessagingEnv } from "./integrations";
import { PostgresStateStore } from "./postgres-state";
import { PostgresDeviceRepository } from "./postgres-devices";
import { PostgresLicenseRepository } from "./postgres-licenses";
import { PostgresOrderRepository } from "./postgres-orders";

interface DurableStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
}
interface DurableState {
  storage: DurableStorage;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
}
interface StateSnapshotStore {
  get<T>(): Promise<T | undefined>;
  put(state: unknown): Promise<void>;
}
type StateSnapshotStoreFactory = (connectionString: string) => StateSnapshotStore;
interface DeviceRepository {
  listOwnedDevices(ownerUserId: string): Promise<unknown[]>;
  revokeOwnedDevice(ownerUserId: string, deviceId: string, replacementTokenHash: string, revokedAt: Date): Promise<{ kind: "revoked" | "replayed" | "not_found"; revokedAt?: string }>;
  issuePairingCode(ownerUserId: string, codeHash: string, demo: boolean, expiresAt: Date): Promise<"issued" | "not_found" | "demo_used">;
  pairDevice(input: { codeHash: string; id: string; tokenHash: string; name: string; model: string; androidVersion: string; now: Date; requireLicense: boolean }): Promise<{ kind: "paired" | "invalid_code" | "demo_used" | "license_required" | "seats_full"; owner?: string; demo?: boolean }>;
  getActiveAgentDevice(tokenHash: string): Promise<Record<string, unknown> | undefined>;
  getOwnedDevice(ownerUserId: string, deviceId: string): Promise<Record<string, unknown> | undefined>;
  saveAgentDevice(device: Record<string, any>, expectedTokenHash?: string): Promise<void>;
}
type DeviceRepositoryFactory = (connectionString: string) => DeviceRepository;
interface LicenseRepository { listOwnedLicenses(ownerUserId: string): Promise<unknown[]> }
type LicenseRepositoryFactory = (connectionString: string) => LicenseRepository;
interface OrderRepository {
  listOwnedOrders(ownerUserId: string): Promise<unknown[]>;
  createOrder(input: { id: string; userId: string; username: string; planId: string; seats: number; termDays: number; createdAt: Date }): Promise<Record<string, unknown>>;
  setQuote(orderId: string, amountMinor: number, currency: string): Promise<{ kind: "updated" | "not_found" | "conflict"; order?: Record<string, unknown> }>;
  submitPaymentReference(ownerUserId: string, orderId: string, reference: string): Promise<{ kind: "submitted" | "replayed" | "not_found" | "conflict"; order?: Record<string, unknown> }>;
  approveOrder(input: { orderId: string; licenseId: string; issuedAt: Date }): Promise<{ kind: "approved" | "replayed" | "not_found" | "conflict"; licenseId?: string }>;
  rejectOrder(orderId: string): Promise<{ kind: "rejected" | "not_found" | "conflict" }>;
  redeemLicense(ownerUserId: string, licenseId: string, redeemedAt: Date): Promise<{ redeemed: boolean; seats?: number; expiresAt?: string }>;
  listAllOrders(): Promise<Record<string, unknown>[]>;
  findActiveRedeemedLicense(ownerUserId: string, now: Date): Promise<{ id: string; seats: number } | undefined>;
}
type OrderRepositoryFactory = (connectionString: string) => OrderRepository;

interface Env extends MessagingEnv {
  ADMIN_API_TOKEN?: string;
  LICENSE_SIGNING_SECRET?: string;
  REQUIRE_LICENSE_FOR_PAIRING?: string;
  ENABLE_STATE_EXPORT?: string;
  ENVIRONMENT?: string;
  HYPERDRIVE?: { connectionString: string };
  STATE: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
  USER_MANAGER: { fetch(request: Request): Promise<Response> };
}
type User = { id: string; username: string; salt: string; passwordHash: string; demoUsedAt?: number };
type Session = { userId: string; expiresAt: number };
type PairCode = { userId: string; demo: boolean; expiresAt: number };
type Consent = { granted: boolean; decidedAt: number; noticeVersion: string; source: "on_device" };
type DeviceRecord = { id: string; userId: string; owner: string; name: string; model: string; androidVersion: string; tokenHash: string; demo: boolean; licenseId?: string; demoStartedAt?: number; demoEndsAt?: number; consents: Record<string, Consent>; records: Array<Record<string, unknown>>; seenIds: string[]; batches: string[]; syncLogs?: Array<{ status: string; accepted: number; rejected: number; startedAt: number; finishedAt: number }>; lastSeenAt: number; lastSyncAt?: number; emergencyMode?: boolean; emergencyRequestedAt?: number; emergencyCommandId?: string; emergencyAcknowledgedAt?: number; revokedAt?: number };
type RecoveryOperation = { userId: string; username: string; passwordFingerprint: string; recoveryCodeFingerprint: string; recoveryCodes: string[]; status: "finalizing" | "finalized"; createdAt: number };
type SupportTicket = { id: string; userId: string; username: string; subject: string; message: string; status: "open" | "answered" | "closed"; createdAt: number; updatedAt: number; reply?: string };
type Order = { id: string; userId: string; username: string; planId: "starter" | "professional" | "complete"; seats: number; termDays: 30 | 90 | 180 | 365; amountMinor?: number; currency?: string; status: "awaiting_quote" | "awaiting_payment" | "pending_review" | "approved" | "rejected"; paymentReference?: string; createdAt: number; updatedAt: number; licenseId?: string };
type LicenseRecord = { id: string; orderId: string; userId: string; planId: string; seats: number; termDays: number; issuedAt: number; expiresAt: number; redeemedAt?: number; redeemedByUserId?: string };
type Store = { users: Record<string, User>; sessions: Record<string, Session>; pairCodes: Record<string, PairCode>; devices: Record<string, DeviceRecord>; rates: Record<string, number[]>; recoveryOperations: Record<string, RecoveryOperation>; supportTickets: Record<string, SupportTicket>; orders: Record<string, Order>; licenses: Record<string, LicenseRecord> };
const EMPTY: Store = { users: {}, sessions: {}, pairCodes: {}, devices: {}, rates: {}, recoveryOperations: {}, supportTickets: {}, orders: {}, licenses: {} };
const encoder = new TextEncoder();
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const API_BASE = "/api/v1/";
const DEMO_MS = 2 * 60 * 1000;
const UPLOAD_GRACE_MS = 10 * 60 * 1000;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
class PersistenceError extends Error { constructor() { super("Persistent state unavailable"); this.name = "PersistenceError"; } }
function response(data: unknown, status = 200, extra?: HeadersInit): Response {
  const headers = new Headers(JSON_HEADERS);
  if (extra) new Headers(extra).forEach((v, k) => headers.set(k, v));
  return new Response(JSON.stringify({ data }), { status, headers });
}
function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), { status, headers: JSON_HEADERS });
}
function hex(bytes: Uint8Array): string { return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join(""); }
function randomHex(size: number): string { const b = new Uint8Array(size); crypto.getRandomValues(b); return hex(b); }
function b64(bytes: Uint8Array): string { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
function fromB64(value: string): Uint8Array { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
async function digest(value: string): Promise<string> { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)))); }
async function passwordHash(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  // Cloudflare Workers WebCrypto supports at most 100,000 PBKDF2 iterations per deriveBits call.
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  return b64(new Uint8Array(bits));
}
function constantEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function cookieToken(request: Request): string | null {
  const value = request.headers.get("cookie") ?? "";
  const pair = value.split(";").map(part => part.trim()).find(part => part.startsWith("ds_session="));
  const token = pair?.slice("ds_session=".length);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}
function bearerToken(request: Request): string | null {
  return request.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ?? null;
}
async function body(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (raw.length > 65536) throw new HttpError(413, "Request body is too large");
  try { const parsed = JSON.parse(raw || "{}"); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(); return parsed; }
  catch { throw new HttpError(400, "Invalid JSON body"); }
}
function validUsername(value: unknown): value is string { return typeof value === "string" && /^[a-z][a-z0-9_.]{3,29}$/.test(value); }
function validPassword(value: unknown): value is string { return typeof value === "string" && value.length >= 12 && value.length <= 128; }
function validUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function hit(db: Store, key: string, limit: number, windowMs: number): void {
  const now = Date.now(), recent = (db.rates[key] ?? []).filter(t => now - t < windowMs);
  if (recent.length >= limit) throw new HttpError(429, "Too many requests. Try again later.");
  recent.push(now); db.rates[key] = recent;
}
function prune(db: Store): void {
  const now = Date.now();
  for (const [k, s] of Object.entries(db.sessions)) if (s.expiresAt <= now) delete db.sessions[k];
  for (const [k, p] of Object.entries(db.pairCodes)) if (p.expiresAt <= now) delete db.pairCodes[k];
  for (const [k, times] of Object.entries(db.rates)) { const recent = times.filter(t => now - t < 60 * 60 * 1000); if (recent.length) db.rates[k] = recent; else delete db.rates[k]; }
  for (const d of Object.values(db.devices)) {
    d.records = d.records.filter(r => { const at = parseDate(r.recordedAt ?? r.occurredAt); return at !== null && at >= now - RETENTION_MS; });
  }
  for (const [id, operation] of Object.entries(db.recoveryOperations ?? {})) if (operation.status === "finalized" && operation.createdAt + 24 * 60 * 60 * 1000 <= now) delete db.recoveryOperations[id];
}
async function userManager(env: Env, path: string, payload: Record<string, unknown>): Promise<Record<string, any>> {
  const result = await env.USER_MANAGER.fetch(new Request("https://user-manager.internal/" + path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-user-manager-call": "safefam-internal-v1" },
    body: JSON.stringify(payload)
  }));
  const raw = await result.text();
  let parsed: any = {};
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(502, "User management service returned an invalid response"); }
  if (!result.ok) throw new HttpError(result.status, parsed.message || "User management request failed");
  const data = parsed.data ?? parsed;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpError(502, "User management service returned an invalid payload");
  if (path === "issue" || (path === "prepare" && data.status === "prepared")) {
    const codes = data.recoveryCodes;
    if (!Array.isArray(codes) || codes.length !== 1 || codes.some(code => typeof code !== "string" || !/^[a-f0-9]{64}$/i.test(code)))
      throw new HttpError(502, "User management service returned invalid recovery credentials");
  }
  return data;
}
function parseDate(value: unknown): number | null { if (typeof value !== "string") return null; const n = Date.parse(value); return Number.isFinite(n) ? n : null; }
function adminAuthorized(request: Request, env: Env): boolean {
  const configured = env.ADMIN_API_TOKEN, supplied = request.headers.get("x-admin-token") ?? "";
  if (!configured || !supplied) return false;
  return constantEqual(encoder.encode(configured), encoder.encode(supplied));
}
async function signLicenseId(id: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(id))));
}

export class SafeFamState {
  constructor(
    private state: DurableState,
    private env: Env,
    private createPostgresStore: StateSnapshotStoreFactory = (connectionString) => new PostgresStateStore(connectionString),
    private createDeviceRepository: DeviceRepositoryFactory = (connectionString) => new PostgresDeviceRepository(connectionString),
    private createLicenseRepository: LicenseRepositoryFactory = (connectionString) => new PostgresLicenseRepository(connectionString),
    private createOrderRepository: OrderRepositoryFactory = (connectionString) => new PostgresOrderRepository(connectionString),
  ) {}
  fetch(request: Request): Promise<Response> {
    return this.state.blockConcurrencyWhile(() => this.handle(request));
  }
  private async loadState(): Promise<Store | undefined> {
    if (this.env.HYPERDRIVE) {
      return this.createPostgresStore(this.env.HYPERDRIVE.connectionString).get<Store>();
    }
    return this.state.storage.get<Store>("state");
  }
  private async saveState(db: Store): Promise<void> {
    try {
      if (this.env.HYPERDRIVE) {
        await this.createPostgresStore(this.env.HYPERDRIVE.connectionString).put(db);
      } else {
        await this.state.storage.put("state", db);
      }
    } catch (error) {
      console.error("DeviceScope persistence failure", error instanceof Error ? error.message : String(error));
      throw new PersistenceError();
    }
  }
  private async handle(request: Request): Promise<Response> {
    let saved: Store | undefined;
    try {
      saved = await this.loadState();
    } catch (error) {
      console.error("DeviceScope state load failure", error instanceof Error ? error.message : String(error));
      return errorResponse(503, "Persistent state unavailable");
    }
    if (this.env.HYPERDRIVE && !saved)
      return errorResponse(503, "PostgreSQL state is not initialized; import the staging snapshot before enabling Hyperdrive");
    let db = { ...structuredClone(EMPTY), ...(saved ?? {}) };
    db.recoveryOperations ??= {};
    db.supportTickets ??= {};
    db.orders ??= {};
    db.licenses ??= {};
    prune(db);
    const url = new URL(request.url);
    const path = url.pathname.startsWith(API_BASE) ? url.pathname.slice(API_BASE.length) : url.pathname;
    const ip = request.headers.get("x-client-ip") ?? "unknown";
    try {
      if (request.method !== "GET" && request.headers.get("x-requested-with") !== "devicescope")
        throw new HttpError(403, "Request rejected");
      if (request.method === "GET" && path === "health") {
        const dependency = await userManager(this.env, "health", {});
        if (dependency.ok !== true) throw new HttpError(503, "User Manager unavailable");
        return response({ ok: true, service: "safefam-staging", version: "0.2.0", userManager: true, persistence: this.env.HYPERDRIVE ? "postgresql_snapshot" : "durable_object", timestamp: new Date().toISOString() });
      }
      if (request.method === "POST" && path === "auth/register") {
        hit(db, "register:" + ip, 30, 60 * 60 * 1000);
        hit(db, "register-burst:" + ip, 5, 60 * 1000);
        const b = await body(request), username = typeof b.username === "string" ? b.username.toLowerCase() : b.username;
        if (!validUsername(username)) throw new HttpError(400, "Username must be 4-30 characters and start with a letter.");
        if (!validPassword(b.password)) throw new HttpError(400, "Password must be 12-128 characters.");
        if (db.users[username]) throw new HttpError(409, "Username is taken");
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const user: User = { id: crypto.randomUUID(), username, salt: b64(salt), passwordHash: await passwordHash(b.password as string, salt) };
        const issued = await userManager(this.env, "issue", { accountId: user.id, username });
        const recoveryCodes = issued.recoveryCodes as string[];
        db.users[username] = user;
        const token = randomHex(32), ttl = 7 * 86400000;
        db.sessions[await digest(token)] = { userId: user.id, expiresAt: Date.now() + ttl };
        await this.saveState(db);
        return response({ username, recoveryCodes }, 201, { "set-cookie": `ds_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/v1; Max-Age=604800` });
      }
      if (request.method === "POST" && path === "auth/login") {
        hit(db, "login:" + ip, 20, 15 * 60 * 1000);
        const b = await body(request), username = typeof b.username === "string" ? b.username.toLowerCase() : "";
        if (!validUsername(username) || !validPassword(b.password)) throw new HttpError(400, "Invalid username or password format");
        const user = db.users[username];
        const salt = user ? fromB64(user.salt) : new Uint8Array(16);
        const actual = await passwordHash(b.password as string, salt);
        if (!user || !constantEqual(encoder.encode(actual), encoder.encode(user.passwordHash))) throw new HttpError(401, "Wrong username or password");
        const token = randomHex(32), ttl = b.remember === true ? 30 * 86400000 : 7 * 86400000;
        db.sessions[await digest(token)] = { userId: user.id, expiresAt: Date.now() + ttl };
        await this.saveState(db);
        return response({ username }, 200, { "set-cookie": `ds_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/v1; Max-Age=${Math.floor(ttl / 1000)}` });
      }
      if (request.method === "GET" && path === "auth/me") {
        const user = await this.sessionUser(request, db);
        await this.saveState(db);
        return response({ username: user.username });
      }
      if (request.method === "POST" && path === "auth/recover") {
        hit(db, "recover:" + ip, 20, 15 * 60 * 1000);
        hit(db, "recover-burst:" + ip, 3, 60 * 1000);
        const b = await body(request), username = typeof b.username === "string" ? b.username.toLowerCase() : "";
        if (!validUsername(username) || typeof b.recoveryCode !== "string" || !/^[a-f0-9]{64}$/i.test(b.recoveryCode) ||
            !validPassword(b.newPassword) || !validUuid(b.operationId))
          throw new HttpError(400, "Invalid recovery details");
        const user = db.users[username];
        if (!user) throw new HttpError(401, "Wrong username or recovery code");
        const operationId = b.operationId;
        const passwordFingerprint = await digest(b.newPassword as string);
        const recoveryCodeFingerprint = await digest(b.recoveryCode);
        const existing = db.recoveryOperations[operationId];
        if (existing) {
          if (existing.userId !== user.id || existing.username !== username ||
              existing.passwordFingerprint !== passwordFingerprint || existing.recoveryCodeFingerprint !== recoveryCodeFingerprint)
            throw new HttpError(409, "Recovery operation does not match the original request");
          if (existing.status === "finalizing") {
            await userManager(this.env, "commit", { accountId: user.id, username, operationId });
            await userManager(this.env, "finalize", { accountId: user.id, username, operationId });
            existing.status = "finalized";
            await this.saveState(db);
          }
          return response({ username, recoveryCodes: existing.recoveryCodes, recovered: true });
        }
        const prepared = await userManager(this.env, "prepare", { accountId: user.id, username, operationId, recoveryCode: b.recoveryCode });
        if (prepared.status !== "prepared" || !Array.isArray(prepared.recoveryCodes))
          throw new HttpError(502, "User management service did not prepare recovery credentials");
        const recoveryCodes = prepared.recoveryCodes as string[];
        const salt = crypto.getRandomValues(new Uint8Array(16));
        user.salt = b64(salt);
        user.passwordHash = await passwordHash(b.newPassword as string, salt);
        for (const [key, session] of Object.entries(db.sessions)) if (session.userId === user.id) delete db.sessions[key];
        db.recoveryOperations[operationId] = {
          userId: user.id, username, passwordFingerprint, recoveryCodeFingerprint,
          recoveryCodes, status: "finalizing", createdAt: Date.now()
        };
        await this.saveState(db);
        await userManager(this.env, "commit", { accountId: user.id, username, operationId });
        await userManager(this.env, "finalize", { accountId: user.id, username, operationId });
        db.recoveryOperations[operationId].status = "finalized";
        await this.saveState(db);
        return response({ username, recoveryCodes, recovered: true });
      }
      if (request.method === "POST" && path === "auth/logout-all") {
        const user = await this.sessionUser(request, db);
        for (const [key, session] of Object.entries(db.sessions)) if (session.userId === user.id) delete db.sessions[key];
        await this.saveState(db);
        return response({ ok: true, sessionsRevoked: true }, 200, { "set-cookie": "ds_session=; HttpOnly; Secure; SameSite=Strict; Path=/api/v1; Max-Age=0" });
      }
      if (request.method === "POST" && path === "auth/logout") {
        const token = cookieToken(request); if (token) delete db.sessions[await digest(token)];
        await this.saveState(db);
        return response({ ok: true }, 200, { "set-cookie": "ds_session=; HttpOnly; Secure; SameSite=Strict; Path=/api/v1; Max-Age=0" });
      }
      if (request.method === "GET" && path === "devices") {
        const user = await this.sessionUser(request, db);
        if (this.env.HYPERDRIVE) {
          try {
            const devices = await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString)
              .listOwnedDevices(user.id);
            return response(devices);
          } catch (error) {
            console.error("Normalized PostgreSQL device query failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const devices = Object.values(db.devices).filter(d => d.userId === user.id).map(d => ({
          id: d.id, name: d.name, model: d.model, androidVersion: d.androidVersion,
          connectionStatus: d.revokedAt ? "revoked" : Date.now() - d.lastSeenAt <= 5 * 60 * 1000 ? "online" : "offline",
          lastSeenAt: new Date(d.lastSeenAt).toISOString(),
          lastSyncAt: d.lastSyncAt ? new Date(d.lastSyncAt).toISOString() : null
        }));
        return response(devices);
      }
      const revokeDeviceMatch = path.match(/^devices\/([^/]+)\/revoke$/);
      if (request.method === "POST" && revokeDeviceMatch) {
        const user = await this.sessionUser(request, db);
        if (this.env.HYPERDRIVE) {
          try {
            const result = await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString)
              .revokeOwnedDevice(user.id, revokeDeviceMatch[1], await digest(randomHex(32)), new Date());
            if (result.kind === "not_found") throw new HttpError(404, "Device not found");
            return response({ revoked: true, replayed: result.kind === "replayed", revokedAt: result.revokedAt });
          } catch (error) {
            if (error instanceof HttpError) throw error;
            console.error("Normalized PostgreSQL device revocation failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const device = db.devices[revokeDeviceMatch[1]];
        if (!device || device.userId !== user.id) throw new HttpError(404, "Device not found");
        if (device.revokedAt) return response({ revoked: true, replayed: true, revokedAt: new Date(device.revokedAt).toISOString() });
        device.revokedAt = Date.now();
        device.tokenHash = await digest(randomHex(32));
        device.consents = {};
        device.emergencyMode = false;
        delete device.emergencyCommandId;
        delete device.emergencyRequestedAt;
        delete device.emergencyAcknowledgedAt;
        await this.saveState(db);
        return response({ revoked: true, replayed: false, revokedAt: new Date(device.revokedAt).toISOString() });
      }
      // User-facing commercial order and support APIs.
      if (request.method === "POST" && path === "orders") {
        const user = await this.sessionUser(request, db);
        hit(db, "order:" + user.id, 10, 60 * 60 * 1000);
        const b = await body(request);
        const plans = ["starter", "professional", "complete"];
        const terms = [30, 90, 180, 365];
        if (!plans.includes(String(b.planId)) || !Number.isInteger(b.seats) || Number(b.seats) < 1 || Number(b.seats) > 50 ||
            !terms.includes(Number(b.termDays)))
          throw new HttpError(400, "Invalid plan, seat count, or term");
        const id = crypto.randomUUID(), now = Date.now();
        const order: Order = {
          id, userId: user.id, username: user.username, planId: b.planId as Order["planId"],
          seats: Number(b.seats), termDays: Number(b.termDays) as Order["termDays"],
          status: "awaiting_quote", createdAt: now, updatedAt: now
        };
        if (this.env.HYPERDRIVE) {
          try {
            await this.saveState(db);
            const persisted = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString).createOrder({
              id, userId: user.id, username: user.username, planId: order.planId,
              seats: order.seats, termDays: order.termDays, createdAt: new Date(now),
            });
            return response({ order: persisted }, 201);
          } catch (error) {
            console.error("Normalized PostgreSQL order creation failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        db.orders[id] = order;
        await this.saveState(db);
        return response({ order }, 201);
      }
      if (request.method === "GET" && path === "orders") {
        const user = await this.sessionUser(request, db);
        if (this.env.HYPERDRIVE) {
          try {
            const orders = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString)
              .listOwnedOrders(user.id);
            return response(orders);
          } catch (error) {
            console.error("Normalized PostgreSQL order query failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        return response(Object.values(db.orders).filter(o => o.userId === user.id).sort((a, b) => b.createdAt - a.createdAt));
      }
      const paymentMatch = path.match(/^orders\/([^/]+)\/payment$/);
      if (request.method === "POST" && paymentMatch) {
        const user = await this.sessionUser(request, db);
        const b = await body(request);
        if (typeof b.reference !== "string" || b.reference.trim().length < 4 || b.reference.trim().length > 120)
          throw new HttpError(400, "A valid bank transaction reference is required");
        const reference = b.reference.trim();
        let order: Record<string, unknown>;
        let replayed = false;
        if (this.env.HYPERDRIVE) {
          try {
            const result = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString)
              .submitPaymentReference(user.id, paymentMatch[1], reference);
            if (result.kind === "not_found") throw new HttpError(404, "Order not found");
            if (result.kind === "conflict" || !result.order) throw new HttpError(409, "Order is not awaiting payment or reference conflicts");
            order = result.order;
            replayed = result.kind === "replayed";
          } catch (error) {
            if (error instanceof HttpError) throw error;
            console.error("Normalized PostgreSQL payment submission failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        } else {
          const legacyOrder = db.orders[paymentMatch[1]];
          if (!legacyOrder || legacyOrder.userId !== user.id) throw new HttpError(404, "Order not found");
          if (legacyOrder.status === "pending_review" && legacyOrder.paymentReference === reference) {
            order = legacyOrder as unknown as Record<string, unknown>;
            replayed = true;
          } else {
            if (legacyOrder.status !== "awaiting_payment") throw new HttpError(409, "Order is not awaiting payment");
            legacyOrder.paymentReference = reference;
            legacyOrder.status = "pending_review";
            legacyOrder.updatedAt = Date.now();
            await this.saveState(db);
            order = legacyOrder as unknown as Record<string, unknown>;
          }
        }
        const deliveries = replayed ? [] : await notifySupportChannels(this.env, `DeviceScope payment review: order ${String(order.id)}; user ${String(order.username)}; plan ${String(order.planId)}; seats ${String(order.seats)}; term ${String(order.termDays)}d; reference ${String(order.paymentReference)}`);
        return response({ submitted: true, replayed, order, notifications: deliveries });
      }
      if (request.method === "GET" && path === "licenses") {
        const user = await this.sessionUser(request, db);
        if (this.env.HYPERDRIVE) {
          try {
            const licenses = await this.createLicenseRepository(this.env.HYPERDRIVE.connectionString)
              .listOwnedLicenses(user.id);
            return response(licenses);
          } catch (error) {
            console.error("Normalized PostgreSQL license query failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const licenses = Object.values(db.licenses).filter(l => l.userId === user.id).map(l => ({
          id: l.id, orderId: l.orderId, planId: l.planId, seats: l.seats,
          issuedAt: new Date(l.issuedAt).toISOString(), expiresAt: new Date(l.expiresAt).toISOString(),
          redeemed: !!l.redeemedAt, active: l.expiresAt > Date.now()
        }));
        return response(licenses);
      }
      if (request.method === "POST" && path === "licenses/redeem") {
        const user = await this.sessionUser(request, db);
        const b = await body(request);
        if (typeof b.code !== "string" || !/^([0-9a-f-]{36})\.([0-9a-f]{64})$/i.test(b.code))
          throw new HttpError(400, "Invalid license code");
        const [id, signature] = b.code.split(".");
        if (!this.env.LICENSE_SIGNING_SECRET)
          throw new HttpError(401, "Invalid license code for this account");
        const expected = await signLicenseId(id, this.env.LICENSE_SIGNING_SECRET);
        if (!constantEqual(encoder.encode(signature.toLowerCase()), encoder.encode(expected)))
          throw new HttpError(401, "Invalid or expired license code");
        if (this.env.HYPERDRIVE) {
          try {
            const result = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString)
              .redeemLicense(user.id, id, new Date());
            if (!result.redeemed) throw new HttpError(401, "Invalid or expired license code");
            return response({ redeemed: true, licenseId: id, seats: result.seats, expiresAt: result.expiresAt });
          } catch (error) {
            if (error instanceof HttpError) throw error;
            console.error("Normalized PostgreSQL license redemption failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const license = db.licenses[id];
        if (!license || license.userId !== user.id || license.expiresAt <= Date.now())
          throw new HttpError(401, "Invalid or expired license code");
        if (license.redeemedByUserId && license.redeemedByUserId !== user.id) throw new HttpError(409, "License is already bound to another account");
        license.redeemedAt ??= Date.now();
        license.redeemedByUserId = user.id;
        await this.saveState(db);
        return response({ redeemed: true, licenseId: id, seats: license.seats, expiresAt: new Date(license.expiresAt).toISOString() });
      }
      if (request.method === "POST" && path === "support/tickets") {
        const user = await this.sessionUser(request, db);
        hit(db, "support:" + user.id, 10, 60 * 60 * 1000);
        const b = await body(request);
        if (typeof b.subject !== "string" || b.subject.trim().length < 4 || b.subject.trim().length > 120 ||
            typeof b.message !== "string" || b.message.trim().length < 10 || b.message.trim().length > 4000)
          throw new HttpError(400, "Subject and message are required");
        const now = Date.now(), id = crypto.randomUUID();
        const ticket: SupportTicket = {
          id, userId: user.id, username: user.username, subject: b.subject.trim(),
          message: b.message.trim(), status: "open", createdAt: now, updatedAt: now
        };
        db.supportTickets[id] = ticket;
        await this.saveState(db);
        const notifications = await notifySupportChannels(this.env,
          `DeviceScope support ticket ${id}\nUser: ${user.username}\nSubject: ${ticket.subject}\nMessage: ${ticket.message}`);
        return response({ ticket, notifications }, 201);
      }
      if (request.method === "GET" && path === "support/tickets") {
        const user = await this.sessionUser(request, db);
        return response(Object.values(db.supportTickets).filter(t => t.userId === user.id).sort((a, b) => b.createdAt - a.createdAt));
      }

      // One-time staging export. Disabled unless an operator explicitly enables it and supplies the admin token.
      if (request.method === "GET" && path === "admin/export-state") {
        if (this.env.ENVIRONMENT !== "staging" || this.env.ENABLE_STATE_EXPORT !== "true")
          throw new HttpError(404, "State export is available only when explicitly enabled in staging");
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        if (Object.keys(db.recoveryOperations ?? {}).length > 0)
          throw new HttpError(409, "Wait for account recovery operations to expire before exporting");
        await this.saveState(db);
        const snapshot = JSON.stringify({
          format: "devicescope-worker-state-v1",
          exportedAt: new Date().toISOString(),
          ...db,
          recoveryOperations: {},
        });
        if (encoder.encode(snapshot).byteLength > 5 * 1024 * 1024)
          throw new HttpError(413, "State export exceeds the 5 MiB staging export limit");
        return new Response(snapshot, { status: 200, headers: JSON_HEADERS });
      }

      // Secret-protected administrative operations. The admin token is never returned to the browser.
      if (request.method === "GET" && path === "admin/orders") {
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        if (this.env.HYPERDRIVE) {
          try {
            return response(await this.createOrderRepository(this.env.HYPERDRIVE.connectionString).listAllOrders());
          } catch (error) {
            console.error("Normalized PostgreSQL admin order query failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        return response(Object.values(db.orders).sort((a, b) => b.createdAt - a.createdAt));
      }
      const quoteMatch = path.match(/^admin\/orders\/([^/]+)\/quote$/);
      if (request.method === "POST" && quoteMatch) {
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        const b = await body(request);
        if (!Number.isSafeInteger(b.amountMinor) || Number(b.amountMinor) < 1 || Number(b.amountMinor) > 100000000000 ||
            typeof b.currency !== "string" || !/^[A-Z]{3}$/.test(b.currency))
          throw new HttpError(400, "Invalid quote amount or currency");
        if (this.env.HYPERDRIVE) {
          try {
            const result = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString)
              .setQuote(quoteMatch[1], Number(b.amountMinor), b.currency);
            if (result.kind === "not_found") throw new HttpError(404, "Order not found");
            if (result.kind !== "updated" || !result.order) throw new HttpError(409, "Order is not awaiting a quote");
            return response({ order: result.order });
          } catch (error) {
            if (error instanceof HttpError) throw error;
            console.error("Normalized PostgreSQL order quote failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const order = db.orders[quoteMatch[1]];
        if (!order) throw new HttpError(404, "Order not found");
        if (order.status !== "awaiting_quote") throw new HttpError(409, "Order is not awaiting a quote");
        order.amountMinor = Number(b.amountMinor);
        order.currency = b.currency;
        order.status = "awaiting_payment";
        order.updatedAt = Date.now();
        await this.saveState(db);
        return response({ order });
      }
      const approveMatch = path.match(/^admin\/orders\/([^/]+)\/approve$/);
      if (request.method === "POST" && approveMatch) {
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        if (!this.env.LICENSE_SIGNING_SECRET || this.env.LICENSE_SIGNING_SECRET.length < 32)
          throw new HttpError(503, "License signing secret is not configured");
        if (this.env.HYPERDRIVE) {
          try {
            const id = crypto.randomUUID(), now = Date.now();
            const result = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString).approveOrder({
              orderId: approveMatch[1], licenseId: id, issuedAt: new Date(now),
            });
            if (result.kind === "not_found") throw new HttpError(404, "Order not found");
            if ((result.kind !== "approved" && result.kind !== "replayed") || !result.licenseId)
              throw new HttpError(409, "Order payment is not awaiting review");
            const licenseCode = result.licenseId + "." + await signLicenseId(result.licenseId, this.env.LICENSE_SIGNING_SECRET);
            return response({ approved: true, replayed: result.kind === "replayed", licenseCode });
          } catch (error) {
            if (error instanceof HttpError) throw error;
            console.error("Normalized PostgreSQL order approval failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const order = db.orders[approveMatch[1]];
        if (!order) throw new HttpError(404, "Order not found");
        if (order.status === "approved" && order.licenseId) {
          const existingCode = order.licenseId + "." + await signLicenseId(order.licenseId, this.env.LICENSE_SIGNING_SECRET);
          return response({ approved: true, replayed: true, licenseCode: existingCode });
        }
        if (order.status !== "pending_review") throw new HttpError(409, "Order payment is not awaiting review");
        const id = crypto.randomUUID(), now = Date.now();
        db.licenses[id] = {
          id, orderId: order.id, userId: order.userId, planId: order.planId,
          seats: order.seats, termDays: order.termDays, issuedAt: now,
          expiresAt: now + order.termDays * 24 * 60 * 60 * 1000
        };
        order.licenseId = id;
        order.status = "approved";
        order.updatedAt = now;
        await this.saveState(db);
        return response({ approved: true, licenseCode: id + "." + await signLicenseId(id, this.env.LICENSE_SIGNING_SECRET) });
      }
      const rejectMatch = path.match(/^admin\/orders\/([^/]+)\/reject$/);
      if (request.method === "POST" && rejectMatch) {
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        if (this.env.HYPERDRIVE) {
          try {
            const result = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString).rejectOrder(rejectMatch[1]);
            if (result.kind === "not_found") throw new HttpError(404, "Order not found");
            if (result.kind !== "rejected") throw new HttpError(409, "Order is not awaiting review");
            return response({ rejected: true });
          } catch (error) {
            if (error instanceof HttpError) throw error;
            console.error("Normalized PostgreSQL order rejection failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        }
        const order = db.orders[rejectMatch[1]];
        if (!order) throw new HttpError(404, "Order not found");
        if (order.status !== "pending_review") throw new HttpError(409, "Order is not awaiting review");
        order.status = "rejected"; order.updatedAt = Date.now();
        await this.saveState(db);
        return response({ rejected: true, order });
      }
      if (request.method === "GET" && path === "admin/support/tickets") {
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        return response(Object.values(db.supportTickets).sort((a, b) => b.createdAt - a.createdAt));
      }
      const replyMatch = path.match(/^admin\/support\/tickets\/([^/]+)\/reply$/);
      if (request.method === "POST" && replyMatch) {
        if (!adminAuthorized(request, this.env)) throw new HttpError(401, "Admin authentication required");
        const ticket = db.supportTickets[replyMatch[1]];
        if (!ticket) throw new HttpError(404, "Ticket not found");
        const b = await body(request);
        if (typeof b.reply !== "string" || b.reply.trim().length < 2 || b.reply.trim().length > 4000)
          throw new HttpError(400, "Reply is required");
        ticket.reply = b.reply.trim(); ticket.status = "answered"; ticket.updatedAt = Date.now();
        await this.saveState(db);
        return response({ ticket });
      }

      const usageReportMatch = path.match(/^devices\/([^/]+)\/usage-report$/);
      if (request.method === "GET" && usageReportMatch) {
        const user = await this.sessionUser(request, db);
        const device = await this.ownedDevice(db, user.id, usageReportMatch[1]);
        if (!device) throw new HttpError(404, "Device not found");
        if (device.consents.activity?.granted !== true) return response({ enabled: false, apps: [], totalForegroundMs: 0, recordsCount: 0 });
        const now = Date.now();
        const from = url.searchParams.has("from") ? parseDate(url.searchParams.get("from")) : now - 7 * 24 * 60 * 60 * 1000;
        const to = url.searchParams.has("to") ? parseDate(url.searchParams.get("to")) : now;
        if (from === null || to === null || from > to || to - from > RETENTION_MS || to > now + 5 * 60 * 1000)
          throw new HttpError(400, "Invalid usage report date range");
        const records = device.records.filter(r => r.feature === "activity" && r.type === "app_usage")
          .filter(r => { const at = parseDate(r.occurredAt); return at !== null && at >= from && at <= to; })
          .slice(-500);
        const grouped = new Map<string, { packageName: string; totalForegroundMs: number; intervals: number; latestUsedAt: string }>();
        for (const record of records) {
          const packageName = String(record.packageName);
          const current = grouped.get(packageName) ?? { packageName, totalForegroundMs: 0, intervals: 0, latestUsedAt: String(record.occurredAt) };
          current.totalForegroundMs += Number(record.foregroundMs) || 0;
          current.intervals += 1;
          if (String(record.occurredAt) > current.latestUsedAt) current.latestUsedAt = String(record.occurredAt);
          grouped.set(packageName, current);
        }
        const apps = Array.from(grouped.values()).sort((a, b) => b.totalForegroundMs - a.totalForegroundMs);
        return response({ enabled: true, from: new Date(from).toISOString(), to: new Date(to).toISOString(), apps, totalForegroundMs: apps.reduce((sum, app) => sum + app.totalForegroundMs, 0), recordsCount: records.length });
      }
      const emergencyReportMatch = path.match(/^devices\/([^/]+)\/emergency-report$/);
      if (request.method === "GET" && emergencyReportMatch) {
        const user = await this.sessionUser(request, db);
        const device = await this.ownedDevice(db, user.id, emergencyReportMatch[1]);
        if (!device) throw new HttpError(404, "Device not found");
        const locations = device.records.filter(r => r.feature === "location" && typeof r.latitude === "number").slice(-100);
        const events = device.records.filter(r => r.feature === "activity").slice(-100);
        const lastLocation = locations.length ? locations[locations.length - 1] : null;
        return response({ emergencyMode: device.emergencyMode === true, emergencyCommandId: device.emergencyCommandId ?? null, emergencyAcknowledgedAt: device.emergencyAcknowledgedAt ? new Date(device.emergencyAcknowledgedAt).toISOString() : null, emergencyRequestedAt: device.emergencyRequestedAt ? new Date(device.emergencyRequestedAt).toISOString() : null, lastSeenAt: new Date(device.lastSeenAt).toISOString(), lastSyncAt: device.lastSyncAt ? new Date(device.lastSyncAt).toISOString() : null, lastLocation, locations, events });
      }
      const emergencyMatch = path.match(/^devices\/([^/]+)\/emergency$/);
      if (request.method === "POST" && emergencyMatch) {
        const user = await this.sessionUser(request, db);
        const device = await this.ownedDevice(db, user.id, emergencyMatch[1]);
        if (!device) throw new HttpError(404, "Device not found");
        if (device.revokedAt) throw new HttpError(409, "Device is revoked");
        if (device.consents.location?.granted !== true)
          throw new HttpError(409, "Location consent must be granted on the device before emergency location can be armed");
        device.emergencyMode = true;
        device.emergencyRequestedAt = Date.now();
        device.emergencyCommandId = crypto.randomUUID();
        delete device.emergencyAcknowledgedAt;
        await this.persistOwnedDevice(db, device);
        return response({ accepted: true, queuedForDevice: true, requestedAt: new Date(device.emergencyRequestedAt).toISOString(), deviceOnline: Date.now() - device.lastSeenAt <= 5 * 60 * 1000 });
      }
      const emergencyStopMatch = path.match(/^devices\/([^/]+)\/emergency\/stop$/);
      if (request.method === "POST" && emergencyStopMatch) {
        const user = await this.sessionUser(request, db);
        const device = await this.ownedDevice(db, user.id, emergencyStopMatch[1]);
        if (!device) throw new HttpError(404, "Device not found");
        if (device.revokedAt) throw new HttpError(409, "Device is revoked");
        device.emergencyMode = false;
        delete device.emergencyCommandId;
        delete device.emergencyRequestedAt;
        delete device.emergencyAcknowledgedAt;
        await this.persistOwnedDevice(db, device);
        return response({ stopped: true, stoppedAt: new Date().toISOString(), queuedForDevice: true });
      }
      const permissionsMatch = path.match(/^devices\/([^/]+)\/permissions$/);
      if (request.method === "GET" && permissionsMatch) {
        const user = await this.sessionUser(request, db);
        const device = await this.ownedDevice(db, user.id, permissionsMatch[1]);
        if (!device) throw new HttpError(404, "Device not found");
        const permissions = ["location", "activity"].map(feature => ({
          feature, granted: device.consents[feature]?.granted === true,
          decidedAt: device.consents[feature]?.decidedAt ? new Date(device.consents[feature].decidedAt).toISOString() : null,
          noticeVersion: device.consents[feature]?.noticeVersion ?? null
        }));
        return response({ permissions });
      }
      const syncStatusMatch = path.match(/^devices\/([^/]+)\/sync-status$/);
      if (request.method === "GET" && syncStatusMatch) {
        const user = await this.sessionUser(request, db);
        const device = await this.ownedDevice(db, user.id, syncStatusMatch[1]);
        if (!device) throw new HttpError(404, "Device not found");
        const recent = (device.syncLogs ?? []).slice(-20).reverse().map(log => ({
          startedAt: new Date(log.startedAt).toISOString(), status: log.status,
          accepted: log.accepted, rejected: log.rejected
        }));
        return response({ recent });
      }
      if (request.method === "POST" && path === "devices/pairing-code") {
        const user = await this.sessionUser(request, db);
        const b = await body(request), demo = b.demo === true;
        const code = randomHex(6).toUpperCase(), expiresAt = Date.now() + 10 * 60 * 1000;
        const codeHash = await digest(code);
        if (this.env.HYPERDRIVE) {
          let result: "issued" | "not_found" | "demo_used";
          try {
            result = await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString)
              .issuePairingCode(user.id, codeHash, demo, new Date(expiresAt));
          } catch (error) {
            console.error("Normalized PostgreSQL pairing-code issue failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
          if (result === "not_found") throw new HttpError(401, "Invalid pairing owner");
          if (result === "demo_used") throw new HttpError(409, "Demo already used");
        } else {
          const account = Object.values(db.users).find(u => u.id === user.id)!;
          if (demo && account.demoUsedAt) throw new HttpError(409, "Demo already used");
          for (const [k, p] of Object.entries(db.pairCodes)) if (p.userId === user.id) delete db.pairCodes[k];
          db.pairCodes[codeHash] = { userId: user.id, demo, expiresAt };
          await this.saveState(db);
        }
        return response({ code, expiresAt: new Date(expiresAt).toISOString() });
      }
      if (request.method === "POST" && path === "pairing") {
        hit(db, "pair:" + ip, 30, 60 * 60 * 1000);
        hit(db, "pair-burst:" + ip, 5, 60 * 1000);
        const b = await body(request);
        if (typeof b.code !== "string" || !/^[A-F0-9]{12}$/.test(b.code) ||
            typeof b.name !== "string" || !b.name.trim() || b.name.length > 60 ||
            typeof b.model !== "string" || !b.model.trim() || b.model.length > 60 ||
            typeof b.androidVersion !== "string" || !b.androidVersion.trim() || b.androidVersion.length > 20)
          throw new HttpError(400, "Invalid pairing details");
        const key = await digest(b.code);
        if (this.env.HYPERDRIVE) {
          const token = randomHex(32), id = crypto.randomUUID();
          let paired: Awaited<ReturnType<DeviceRepository["pairDevice"]>>;
          try {
            paired = await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString).pairDevice({
              codeHash: key, id, tokenHash: await digest(token), name: b.name.trim(), model: b.model.trim(),
              androidVersion: b.androidVersion, now: new Date(), requireLicense: this.env.REQUIRE_LICENSE_FOR_PAIRING === "true",
            });
          } catch (error) {
            console.error("Normalized PostgreSQL device pairing failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
          if (paired.kind === "invalid_code") throw new HttpError(401, "Invalid or expired code");
          if (paired.kind === "demo_used") throw new HttpError(409, "Demo already used");
          if (paired.kind === "license_required") throw new HttpError(402, "An active license is required before pairing a production device");
          if (paired.kind === "seats_full") throw new HttpError(409, "All seats on this license are already occupied");
          return response({ deviceId: id, token, demo: paired.demo === true, owner: paired.owner }, 201);
        }
        const pairing = db.pairCodes[key];
        if (!pairing || pairing.expiresAt <= Date.now()) throw new HttpError(401, "Invalid or expired code");
        const user = Object.values(db.users).find(u => u.id === pairing.userId);
        if (!user) throw new HttpError(401, "Invalid pairing owner");
        if (pairing.demo && user.demoUsedAt) throw new HttpError(409, "Demo already used");
        let license: { id: string; seats: number } | undefined;
        if (!pairing.demo && this.env.REQUIRE_LICENSE_FOR_PAIRING === "true") {
          if (this.env.HYPERDRIVE) {
            try {
              license = await this.createOrderRepository(this.env.HYPERDRIVE.connectionString)
                .findActiveRedeemedLicense(user.id, new Date());
            } catch (error) {
              console.error("Normalized PostgreSQL pairing license lookup failed", error instanceof Error ? error.message : String(error));
              throw new PersistenceError();
            }
          } else {
            const legacyLicense = Object.values(db.licenses).find(item => item.redeemedByUserId === user.id && item.expiresAt > Date.now());
            if (legacyLicense) license = { id: legacyLicense.id, seats: legacyLicense.seats };
          }
          if (!license) throw new HttpError(402, "An active license is required before pairing a production device");
          const occupied = Object.values(db.devices).filter(item => item.licenseId === license!.id && !item.revokedAt).length;
          if (occupied >= license.seats) throw new HttpError(409, "All seats on this license are already occupied");
        }
        delete db.pairCodes[key];
        if (pairing.demo) user.demoUsedAt = Date.now();
        const token = randomHex(32), id = crypto.randomUUID();
        db.devices[id] = { id, userId: user.id, owner: user.username, name: b.name.trim(), model: b.model.trim(), androidVersion: b.androidVersion, tokenHash: await digest(token), demo: pairing.demo, ...(license ? { licenseId: license.id } : {}), consents: {}, records: [], seenIds: [], batches: [], syncLogs: [], lastSeenAt: Date.now() };
        await this.saveState(db);
        return response({ deviceId: id, token, demo: pairing.demo, owner: user.username }, 201);
      }
      if (path.startsWith("agent/")) {
        const token = bearerToken(request); if (!token) throw new HttpError(401, "Device authentication required");
        const tokenHash = await digest(token);
        const authenticatedTokenHash = tokenHash;
        let device: DeviceRecord | undefined;
        if (this.env.HYPERDRIVE) {
          try {
            device = await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString)
              .getActiveAgentDevice(tokenHash) as unknown as DeviceRecord | undefined;
          } catch (error) {
            console.error("Normalized PostgreSQL agent authentication failed", error instanceof Error ? error.message : String(error));
            throw new PersistenceError();
          }
        } else {
          device = Object.values(db.devices).find(d => !d.revokedAt && d.tokenHash === tokenHash);
        }
        if (!device) throw new HttpError(401, "Invalid device token");
        const persistDevice = async () => {
          if (this.env.HYPERDRIVE) {
            try { await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString).saveAgentDevice(device as unknown as Record<string, any>, authenticatedTokenHash); }
            catch (error) {
              console.error("Normalized PostgreSQL agent state update failed", error instanceof Error ? error.message : String(error));
              throw new PersistenceError();
            }
          } else {
            db.devices[device!.id] = device!;
            await this.saveState(db);
          }
        };
        hit(db, "device:" + device.id, 120, 60 * 1000);
        device.lastSeenAt = Date.now();
        if (request.method === "POST" && path === "agent/unpair") {
          device.revokedAt = Date.now();
          device.tokenHash = await digest(randomHex(32));
          device.emergencyMode = false;
          device.emergencyCommandId = undefined;
          device.consents = {};
          await persistDevice();
          return response({ revoked: true, revokedAt: new Date(device.revokedAt).toISOString() });
        }
        if (request.method === "GET" && path === "agent/commands") {
          const commands = device.emergencyMode === true && device.emergencyCommandId && !device.emergencyAcknowledgedAt
            ? [{ id: device.emergencyCommandId, type: "emergency_mode", createdAt: new Date(device.emergencyRequestedAt ?? Date.now()).toISOString(), locationAllowed: device.consents.location?.granted === true }]
            : [];
          await persistDevice();
          return response({ commands, serverTime: new Date().toISOString() });
        }
        if (request.method === "POST" && path === "agent/commands/ack") {
          const b = await body(request);
          if (!validUuid(b.commandId) || b.commandId !== device.emergencyCommandId || device.emergencyMode !== true)
            throw new HttpError(409, "Unknown or inactive command");
          device.emergencyAcknowledgedAt = Date.now();
          await persistDevice();
          return response({ acknowledged: true, commandId: b.commandId, acknowledgedAt: new Date(device.emergencyAcknowledgedAt).toISOString() });
        }
        if (request.method === "GET" && path === "agent/settings") {
          await persistDevice();
          return response({ demo: device.demo, demoEndsAt: device.demoEndsAt ? new Date(device.demoEndsAt).toISOString() : null, locationEnabled: device.consents.location?.granted === true, activityEnabled: device.consents.activity?.granted === true, emergencyMode: device.emergencyMode === true, emergencyRequestedAt: device.emergencyRequestedAt ? new Date(device.emergencyRequestedAt).toISOString() : null });
        }
        if (request.method === "POST" && path === "agent/consent") {
          const b = await body(request);
          if (!["location", "activity"].includes(String(b.feature)) || typeof b.granted !== "boolean" || typeof b.noticeVersion !== "string" || b.noticeVersion.length > 20 || b.source !== "on_device")
            throw new HttpError(400, "Invalid consent record");
          if (b.granted && device.demo) {
            if (device.demoEndsAt && Date.now() > device.demoEndsAt) throw new HttpError(403, "Demo ended");
            if (!device.demoStartedAt) { device.demoStartedAt = Date.now(); device.demoEndsAt = device.demoStartedAt + DEMO_MS; }
          }
          const decidedAt = Date.now();
          device.consents[String(b.feature)] = { granted: b.granted, decidedAt, noticeVersion: b.noticeVersion, source: "on_device" };
          if (!b.granted) {
            if (b.feature === "location") {
              device.emergencyMode = false;
              delete device.emergencyCommandId;
              delete device.emergencyRequestedAt;
              delete device.emergencyAcknowledgedAt;
            }
            device.records = device.records.filter(r => {
              if (r.feature !== b.feature) return true;
              const recorded = parseDate(r.recordedAt ?? r.occurredAt) ?? 0;
              return recorded < decidedAt;
            });
          }
          await persistDevice();
          return response({ ok: true });
        }
        if (request.method === "POST" && path === "agent/sos-test") {
          const b = await body(request);
          if (!validUuid(b.clientEventId)) throw new HttpError(400, "Invalid event id");
          if (!device.demoEndsAt || Date.now() > device.demoEndsAt) throw new HttpError(403, "No active demo");
          if (device.consents.activity?.granted !== true)
            throw new HttpError(403, "Activity consent is required on the device");
          if (device.seenIds.includes(b.clientEventId))
            return response({ delivered: false, test: true, duplicate: true }, 200);
          const occurredAt = Date.now();
          if (occurredAt < device.consents.activity.decidedAt)
            throw new HttpError(403, "Activity consent is not yet valid");
          device.records.push({
            feature: "activity", type: "sos_test", occurredAt: new Date(occurredAt).toISOString(),
            clientEventId: b.clientEventId, delivered: false
          });
          device.seenIds.push(b.clientEventId);
          device.seenIds = device.seenIds.slice(-1000);
          device.records = device.records.slice(-500);
          await persistDevice();
          return response({ delivered: false, test: true, duplicate: false }, 200);
        }
        if (request.method === "POST" && path === "agent/sync") {
          const b = await body(request);
          const syncStartedAt = Date.now();
          device.syncLogs ??= [];
          if (!validUuid(b.batchId) || (b.locations !== undefined && !Array.isArray(b.locations)) || (b.events !== undefined && !Array.isArray(b.events)))
            throw new HttpError(400, "Invalid sync batch");
          const locations = (b.locations ?? []) as Record<string, unknown>[];
          const events = (b.events ?? []) as Record<string, unknown>[];
          if (locations.length > 200 || events.length > 200) throw new HttpError(400, "Sync batch is too large");
          if (device.batches.includes(b.batchId)) {
            device.syncLogs.push({ status: "replayed", accepted: 0, rejected: 0, startedAt: syncStartedAt, finishedAt: Date.now() });
            device.syncLogs = device.syncLogs.slice(-50);
            await persistDevice();
            return response({ accepted: 0, duplicates: locations.length + events.length, rejected: 0, invalid: [], replayed: true });
          }
          const start = device.demoStartedAt ?? 0, end = device.demoEndsAt ?? 0;
          const uploadOpen = !device.demo || (end > 0 && Date.now() <= end + UPLOAD_GRACE_MS);
          let accepted = 0, rejected = 0, duplicates = 0;
          const add = (feature: string, row: Record<string, unknown>, timeField: string, kind: string) => {
            const id = row.clientEventId, at = parseDate(row[timeField]);
            const timeAllowed = at !== null && (device.demo
              ? at >= start && at <= end && uploadOpen
              : at >= Date.now() - RETENTION_MS && at <= Date.now() + 5 * 60 * 1000);
            const consent = device.consents[feature];
            // Reject queued/offline records captured before the latest on-device grant.
            // A later re-grant must never authorize historical data from a revoked period.
            if (!validUuid(id) || !timeAllowed || !uploadOpen || consent?.granted !== true ||
                typeof consent.decidedAt !== "number" || at === null || at < consent.decidedAt) { rejected++; return; }
            if (device.seenIds.includes(id)) { duplicates++; return; }
            if (kind === "location") {
              if (device.emergencyMode !== true ||
                  typeof row.latitude !== "number" || row.latitude < -90 || row.latitude > 90 ||
                  typeof row.longitude !== "number" || row.longitude < -180 || row.longitude > 180 ||
                  (row.accuracyM !== undefined && (typeof row.accuracyM !== "number" || !Number.isFinite(row.accuracyM) || row.accuracyM < 0 || row.accuracyM > 50000))) { rejected++; return; }
              device.records.push({ feature, type: kind, clientEventId: id, recordedAt: new Date(at).toISOString(), latitude: row.latitude, longitude: row.longitude, accuracyM: typeof row.accuracyM === "number" ? Math.max(0, Math.min(row.accuracyM, 100000)) : null });
            } else {
              if (row.type === "app_usage") {
                const packageName = row.packageName;
                const intervalStart = parseDate(row.intervalStartAt), intervalEnd = parseDate(row.intervalEndAt);
                if (typeof packageName !== "string" || packageName.length > 255 || !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+$/.test(packageName) ||
                    !Number.isInteger(row.foregroundMs) || Number(row.foregroundMs) < 0 || Number(row.foregroundMs) > 3600000 ||
                    intervalStart === null || intervalEnd === null || intervalEnd < intervalStart || intervalEnd > at + 5 * 60 * 1000 || intervalEnd - intervalStart > 60 * 60 * 1000) { rejected++; return; }
                device.records.push({ feature, type: "app_usage", clientEventId: id, occurredAt: new Date(at).toISOString(), packageName, foregroundMs: Number(row.foregroundMs), intervalStartAt: new Date(intervalStart).toISOString(), intervalEndAt: new Date(intervalEnd).toISOString() });
              } else {
                if (!["screen_on", "screen_off", "boot", "permission_changed"].includes(String(row.type))) { rejected++; return; }
                device.records.push({ feature, type: String(row.type), clientEventId: id, occurredAt: new Date(at).toISOString(), payload: row.payload && typeof row.payload === "object" ? row.payload : {} });
              }
            }
            device.seenIds.push(id); accepted++;
          };
          if (uploadOpen) {
            for (const row of locations) add("location", row, "recordedAt", "location");
            for (const row of events) add("activity", row, "occurredAt", "event");
          } else rejected = locations.length + events.length;
          device.records = device.records.slice(-500); device.seenIds = device.seenIds.slice(-1000);
          device.batches.push(b.batchId); device.batches = device.batches.slice(-100);
          device.lastSyncAt = Date.now();
          device.syncLogs.push({
            status: rejected === 0 ? "accepted" : accepted > 0 ? "partial" : "rejected",
            accepted, rejected, startedAt: syncStartedAt, finishedAt: Date.now()
          });
          device.syncLogs = device.syncLogs.slice(-50);
          await persistDevice();
          return response({ accepted, duplicates, rejected, invalid: [], replayed: false });
        }
      }
      throw new HttpError(404, "The requested API route does not exist.");
    } catch (e) {
      if (e instanceof HttpError) {
        try { await this.saveState(db); }
        catch { return errorResponse(503, "Persistent state unavailable"); }
        return errorResponse(e.status, e.message);
      }
      if (e instanceof PersistenceError) return errorResponse(503, "Persistent state unavailable");
      console.error("SafeFam API internal error", e instanceof Error ? { name: e.name, message: e.message } : String(e));
      return errorResponse(500, "Internal server error");
    }
  }
  private async ownedDevice(db: Store, ownerUserId: string, deviceId: string): Promise<DeviceRecord | undefined> {
    if (this.env.HYPERDRIVE) {
      try {
        return await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString)
          .getOwnedDevice(ownerUserId, deviceId) as unknown as DeviceRecord | undefined;
      } catch (error) {
        console.error("Normalized PostgreSQL owner device lookup failed", error instanceof Error ? error.message : String(error));
        throw new PersistenceError();
      }
    }
    const device = db.devices[deviceId];
    return device?.userId === ownerUserId ? device : undefined;
  }
  private async persistOwnedDevice(db: Store, device: DeviceRecord): Promise<void> {
    if (this.env.HYPERDRIVE) {
      try { await this.createDeviceRepository(this.env.HYPERDRIVE.connectionString).saveAgentDevice(device as unknown as Record<string, any>); }
      catch (error) {
        console.error("Normalized PostgreSQL owner device update failed", error instanceof Error ? error.message : String(error));
        throw new PersistenceError();
      }
    } else {
      db.devices[device.id] = device;
      await this.saveState(db);
    }
  }
  private async sessionUser(request: Request, db: Store): Promise<User> {
    const token = cookieToken(request); if (!token) throw new HttpError(401, "Authentication required");
    const session = db.sessions[await digest(token)];
    if (!session || session.expiresAt <= Date.now()) throw new HttpError(401, "Session expired");
    const user = Object.values(db.users).find(u => u.id === session.userId);
    if (!user) throw new HttpError(401, "Authentication required");
    return user;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type, authorization, x-requested-with",
        "access-control-max-age": "600",
        "vary": "Origin"
      }});
    }
    const id = env.STATE.idFromName("safefam-global-state-v1");
    const stub = env.STATE.get(id);
    const forwarded = new Request(request, { headers: new Headers(request.headers) });
    forwarded.headers.set("x-client-ip", request.headers.get("cf-connecting-ip") ?? "unknown");
    return stub.fetch(forwarded);
  }
};
