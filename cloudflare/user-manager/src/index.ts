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
type Store = { accounts: Record<string, Account>; attempts: Record<string, number[]>; events: Array<{ accountId: string; type: string; at: number }> };
const EMPTY: Store = { accounts: {}, attempts: {}, events: [] };
const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const enc = new TextEncoder();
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
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) && typeof username === "string" && /^[a-z][a-z0-9_.]{3,29}$/.test(username);
}
function rate(db: Store, key: string): void {
  const now = Date.now(), recent = (db.attempts[key] || []).filter(t => now - t < 900000);
  if (recent.length >= 10) throw new HttpError(429, "Too many recovery requests. Try again later.");
  recent.push(now); db.attempts[key] = recent;
}
export class UserManagerState {
  constructor(private state: DurableState) {}
  fetch(req: Request): Promise<Response> { return this.state.blockConcurrencyWhile(() => this.handle(req)); }
  private async handle(req: Request): Promise<Response> {
    const db = (await this.state.storage.get<Store>("users")) ?? structuredClone(EMPTY);
    try {
      if (req.method !== "POST" || req.headers.get("x-user-manager-call") !== "safefam-internal-v1")
        throw new HttpError(404, "Not found");
      const path = new URL(req.url).pathname.replace(/^\/+/, "");
      const b = await readBody(req);
      if (!validAccount(b.accountId, b.username)) throw new HttpError(400, "Invalid account reference");
      const accountId = b.accountId;
      if (path === "issue") {
        if (db.accounts[accountId]) throw new HttpError(409, "Recovery credentials already exist");
        const codes = [randomCode(), randomCode()];
        db.accounts[accountId] = { username: b.username as string, codes: await Promise.all(codes.map(async code => ({ hash: await hash(code), createdAt: Date.now(), usedAt: null }))) };
        db.events.push({ accountId, type: "issued", at: Date.now() });
        db.events = db.events.slice(-5000);
        await this.state.storage.put("users", db);
        return json({ recoveryCodes: codes }, 201);
      }
      if (path === "rotate") {
        if (typeof b.recoveryCode !== "string" || !/^[a-f0-9]{64}$/i.test(b.recoveryCode)) throw new HttpError(400, "Invalid recovery code format");
        rate(db, accountId);
        const account = db.accounts[accountId];
        const candidate = await hash(b.recoveryCode);
        const index = account?.codes.findIndex(c => c.hash === candidate && c.usedAt === null) ?? -1;
        if (!account || account.username !== b.username || index < 0) {
          await this.state.storage.put("users", db);
          throw new HttpError(401, "Wrong username or recovery code");
        }
        account.codes[index].usedAt = Date.now();
        const codes = [randomCode(), randomCode()];
        account.codes = await Promise.all(codes.map(async code => ({ hash: await hash(code), createdAt: Date.now(), usedAt: null })));
        db.events.push({ accountId, type: "rotated", at: Date.now() });
        db.events = db.events.slice(-5000);
        await this.state.storage.put("users", db);
        return json({ recoveryCodes: codes });
      }
      throw new HttpError(404, "Not found");
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      return fail(500, "User management service error");
    }
  }
}
export default {
  async fetch(): Promise<Response> { return fail(404, "Not found"); }
};
