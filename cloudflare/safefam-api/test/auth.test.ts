import { test } from "node:test";
import assert from "node:assert/strict";
import { SafeFamState } from "../src/index.ts";

class MemoryStorage {
  value: unknown;
  async get<T>(_key: string): Promise<T | undefined> { return this.value as T | undefined; }
  async put<T>(_key: string, value: T): Promise<void> { this.value = structuredClone(value); }
}
function harness(userManager?: (path: string, payload: any) => Response) {
  const storage = new MemoryStorage();
  const state = { storage, async blockConcurrencyWhile<T>(fn: () => Promise<T>) { return fn(); } };
  const env = { USER_MANAGER: { fetch: async (req: Request) => {
    const path = new URL(req.url).pathname.replace(/^\/+/, "");
    return userManager ? userManager(path, await req.json()) : new Response(JSON.stringify({data:{recoveryCodes:["a".repeat(64),"b".repeat(64)]}}), {status:201});
  }}};
  const worker = new SafeFamState(state as any, env as any);
  const call = (path: string, body?: unknown, cookie?: string) => worker.fetch(new Request("https://unit.test/api/v1/"+path, {
    method: path === "auth/me" ? "GET" : "POST",
    headers: {"x-requested-with":"devicescope", ...(body === undefined ? {} : {"content-type":"application/json"}), ...(cookie ? {cookie} : {})},
    ...(body === undefined ? {} : {body:JSON.stringify(body)})
  }));
  return {call};
}
const validUser = {username:"tester_1", password:"correct-horse-battery"};

test("registration validates and returns exactly two server recovery codes", async () => {
  const h=harness();
  const r=await h.call("auth/register",validUser);
  assert.equal(r.status,201);
  const data=(await r.json() as any).data;
  assert.equal(data.recoveryCodes.length,2);
  assert.match(data.recoveryCodes[0],/^[a-f0-9]{64}$/);
  assert.ok(r.headers.get("set-cookie")?.includes("HttpOnly"));
});
test("registration rejects malformed User Manager credentials before creating an account", async () => {
  const h=harness(()=>new Response(JSON.stringify({data:{recoveryCodes:["bad"]}}),{status:201}));
  const r=await h.call("auth/register",validUser);
  assert.equal(r.status,502);
});
test("logout-all revokes every session for the authenticated account", async () => {
  const h=harness();
  const first=await h.call("auth/register",validUser);
  const cookie1=first.headers.get("set-cookie")!.split(";")[0];
  const second=await h.call("auth/login",validUser);
  const cookie2=second.headers.get("set-cookie")!.split(";")[0];
  assert.equal(second.status,200);
  const revoked=await h.call("auth/logout-all",{},cookie1);
  assert.equal(revoked.status,200);
  assert.equal((await h.call("auth/me",undefined,cookie2)).status,401);
});
test("logout-all requires a valid session", async () => {
  const h=harness();
  assert.equal((await h.call("auth/logout-all",{})).status,401);
});
