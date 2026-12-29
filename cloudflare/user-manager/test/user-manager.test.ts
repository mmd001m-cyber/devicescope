import { test } from "node:test";
import assert from "node:assert/strict";
import { UserManagerState } from "../src/index.ts";

class MemoryStorage {
  value: any;
  async get<T>(_key:string):Promise<T|undefined>{return this.value as T|undefined}
  async put<T>(_key:string,value:T):Promise<void>{this.value=structuredClone(value)}
}
function harness(initial?:any){
 const storage=new MemoryStorage(); storage.value=initial;
 const state={storage,async blockConcurrencyWhile<T>(fn:()=>Promise<T>){return fn()}};
 const worker=new UserManagerState(state as any);
 const call=(path:string,payload:any)=>worker.fetch(new Request("https://unit.test/"+path,{method:"POST",headers:{"x-user-manager-call":"safefam-internal-v1","content-type":"application/json"},body:JSON.stringify(payload)}));
 return {call,storage};
}
const accountId="123e4567-e89b-42d3-a456-426614174000";
const account={accountId,username:"tester_1"};

test("issue returns two unique 256-bit recovery codes and stores only hashes",async()=>{
 const h=harness(); const r=await h.call("issue",account); assert.equal(r.status,201);
 const codes=(await r.json() as any).data.recoveryCodes;
 assert.equal(codes.length,2); assert.notEqual(codes[0],codes[1]);
 for(const code of codes) assert.match(code,/^[a-f0-9]{64}$/);
 const stored=h.storage.value.accounts[accountId].codes;
 assert.equal(stored.length,2); assert.ok(stored.every((x:any)=>x.hash!==codes[0]&&x.hash!==codes[1]));
});
test("a recovery code is one-time and rotation issues a replacement pair",async()=>{
 const h=harness(); const issued=await h.call("issue",account); const codes=(await issued.json() as any).data.recoveryCodes;
 const rotated=await h.call("rotate",{...account,recoveryCode:codes[0]}); assert.equal(rotated.status,200);
 const next=(await rotated.json() as any).data.recoveryCodes; assert.equal(next.length,2);
 assert.equal((await h.call("rotate",{...account,recoveryCode:codes[0]})).status,401);
});
test("event history is capped at 5000 during initial issuance",async()=>{
 const h=harness({accounts:{},attempts:{},events:Array.from({length:5000},(_,i)=>({accountId,type:"seed",at:i}))});
 assert.equal((await h.call("issue",account)).status,201);
 assert.equal(h.storage.value.events.length,5000);
 assert.equal(h.storage.value.events.at(-1).type,"issued");
});
