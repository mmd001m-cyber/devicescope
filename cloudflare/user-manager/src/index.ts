interface DurableStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
}
interface DurableState {
  storage: DurableStorage;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
}
type Credential = { hash: string; createdAt: number; usedAt: number | null };
type Account = { username: string; codes: Credential[] };
type RecoveryOperation = {
  accountId: string; username: string; codeHash: string; recoveryCodes: string[];
  status: "prepared" | "committed" | "finalized"; createdAt: number; expiresAt: number;
};
type Store = {
  accounts: Record<string, Account>; attempts: Record<string, number[]>;
  events: Array<{ accountId: string; type: string; at: number }>;
  operations: Record<string, RecoveryOperation>;
};
const EMPTY: Store = { accounts: {}, attempts: {}, events: [], operations: {} };
const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const enc = new TextEncoder();
const PREPARE_TTL_MS = 24 * 60 * 60 * 1000;
const OPERATION_RETENTION_MS = 24 * 60 * 60 * 1000;
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
function randomCode(): string { const b = new Uint8Array(32); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, "0")).join(""); }
async function hash(value: string): Promise<string> { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value.toLowerCase()))), x => x.toString(16).padStart(2, "0")).join(""); }
function json(data: unknown, status = 200): Response { return new Response(JSON.stringify({ data }), { status, headers: HEADERS }); }
function fail(status: number, message: string): Response { return new Response(JSON.stringify({ message }), { status, headers: HEADERS }); }
async function readBody(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > 8192) throw new HttpError(413, "Request body too large");
  try { const x = JSON.parse(raw || "{}"); if (!x || typeof x !== "object" || Array.isArray(x)) throw 0; return x; }
  catch { throw new HttpError(400, "Invalid JSON"); }
}
function validAccount(id: unknown, username: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) &&
    typeof username === "string" && /^[a-z][a-z0-9_.]{3,29}$/.test(username);
}
function validOperationId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function rate(db: Store, key: string): void {
  const now = Date.now(), recent = (db.attempts[key] || []).filter(t => now - t < 900000);
  if (recent.length >= 10) throw new HttpError(429, "Too many recovery requests. Try again later.");
  recent.push(now); db.attempts[key] = recent;
}
function prune(db: Store): void {
  const now = Date.now();
  for (const [key, times] of Object.entries(db.attempts)) {
    const recent = times.filter(t => now - t < 900000);
    if (recent.length) db.attempts[key] = recent; else delete db.attempts[key];
  }
  for (const [id, operation] of Object.entries(db.operations)) {
    if ((operation.status === "prepared" && operation.expiresAt <= now) ||
        (operation.status === "finalized" && operation.createdAt + OPERATION_RETENTION_MS <= now))
      delete db.operations[id];
  }
  db.events = db.events.slice(-5000);
}
export class UserManagerState {
  constructor(private state: DurableState) {}
  fetch(req: Request): Promise<Response> { return this.state.blockConcurrencyWhile(() => this.handle(req)); }
  private async handle(req: Request): Promise<Response> {
    const db = { ...structuredClone(EMPTY), ...((await this.state.storage.get<Store>("users")) ?? {}) };
    db.operations ??= {};
    try {
      if (req.method !== "POST" || req.headers.get("x-user-manager-call") !== "safefam-internal-v1")
        throw new HttpError(404, "Not found");
      prune(db);
      const path = new URL(req.url).pathname.replace(/^\/+/, "");
      const b = await readBody(req);
      if (path === "health") return json({ ok: true });
      if (!validAccount(b.accountId, b.username)) throw new HttpError(400, "Invalid account reference");
      const accountId = b.accountId;
      if (path === "issue") {
        if (db.accounts[accountId]) throw new HttpError(409, "Recovery credentials already exist");
        const codes = [randomCode(), randomCode()];
        db.accounts[accountId] = {
          username: b.username as string,
          codes: await Promise.all(codes.map(async code => ({ hash: await hash(code), createdAt: Date.now(), usedAt: null })))
        };
        db.events.push({ accountId, type: "issued", at: Date.now() });
        db.events = db.events.slice(-5000);
        await this.state.storage.put("users", db);
        return json({ recoveryCodes: codes }, 201);
      }
      if (path === "prepare") {
        if (!validOperationId(b.operationId) || typeof b.recoveryCode !== "string" || !/^[a-f0-9]{64}$/i.test(b.recoveryCode))
          throw new HttpError(400, "Invalid recovery operation");
        const operationId = b.operationId;
        const candidate = await hash(b.recoveryCode);
        const existing = db.operations[operationId];
        if (existing) {
          if (existing.accountId !== accountId || existing.username !== b.username || existing.codeHash !== candidate)
            throw new HttpError(409, "Recovery operation does not match the original request");
          if (existing.status === "finalized") return json({ status: "finalized" });
          return json({ status: existing.status, recoveryCodes: existing.recoveryCodes });
        }
        const reservation = Object.entries(db.operations).find(([, op]) => op.accountId === accountId && (op.status === "prepared" || op.status === "committed"));
        if (reservation) throw new HttpError(409, "Another recovery operation is already in progress");
        rate(db, accountId);
        const account = db.accounts[accountId];
        const index = account?.codes.findIndex(c => c.hash === candidate && c.usedAt === null) ?? -1;
        if (!account || account.username !== b.username || index < 0) {
          await this.state.storage.put("users", db);
          throw new HttpError(401, "Wrong username or recovery code");
        }
        const recoveryCodes = [randomCode(), randomCode()];
        db.operations[operationId] = {
          accountId, username: b.username as string, codeHash: candidate, recoveryCodes,
          status: "prepared", createdAt: Date.now(), expiresAt: Date.now() + PREPARE_TTL_MS
        };
        await this.state.storage.put("users", db);
        return json({ status: "prepared", recoveryCodes });
      }
      if (path === "commit") {
        if (!validOperationId(b.operationId)) throw new HttpError(400, "Invalid recovery operation");
        const operation = db.operations[b.operationId];
        if (!operation || operation.accountId !== accountId || operation.username !== b.username)
          throw new HttpError(404, "Recovery operation not found");
        if (operation.status === "finalized") return json({ committed: true, replayed: true });
        if (operation.status === "prepared") {
          if (operation.expiresAt <= Date.now()) throw new HttpError(409, "Recovery reservation expired before it was committed");
          operation.status = "committed";
          operation.expiresAt = Number.MAX_SAFE_INTEGER;
          await this.state.storage.put("users", db);
        }
        return json({ committed: true, replayed: false });
      }
      if (path === "finalize") {
        if (!validOperationId(b.operationId)) throw new HttpError(400, "Invalid recovery operation");
        const operation = db.operations[b.operationId];
        if (!operation || operation.accountId !== accountId || operation.username !== b.username)
          throw new HttpError(404, "Recovery operation not found");
        if (operation.status === "finalized") return json({ finalized: true, replayed: true });
        if (operation.status !== "committed") throw new HttpError(409, "Recovery operation must be committed before finalization");
        const account = db.accounts[accountId];
        if (!account || account.username !== b.username) throw new HttpError(404, "Account not found");
        account.codes = await Promise.all(operation.recoveryCodes.map(async code => ({
          hash: await hash(code), createdAt: Date.now(), usedAt: null
        })));
        operation.status = "finalized";
        operation.recoveryCodes = [];
        db.events.push({ accountId, type: "recovery_finalized", at: Date.now() });
        db.events = db.events.slice(-5000);
        await this.state.storage.put("users", db);
        return json({ finalized: true, replayed: false });
      }
      throw new HttpError(404, "Not found");
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      return fail(500, "User management service error");
    }
  }
}
interface DurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}
interface Env { USERS: DurableObjectNamespace; }
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const id = env.USERS.idFromName("safefam-user-manager-global-v1");
    return env.USERS.get(id).fetch(request);
  }
};
