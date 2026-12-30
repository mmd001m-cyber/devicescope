import { test } from "node:test";
import assert from "node:assert/strict";
import { notifySupportChannels } from "../src/integrations.ts";

test("messenger notifications report unconfigured providers without attempting network access", async () => {
  const result = await notifySupportChannels({}, "explicit user support request");
  assert.deepEqual(result, {
    telegram: "not_configured",
    bale: "not_configured",
    rubika: "not_configured",
    whatsapp: "not_configured",
    instagram: "not_configured"
  });
});

test("messenger adapters send only the explicit support notification to configured admin destinations", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; body: any }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify({ ok: true, status: "OK" }), { status: 200 });
  }) as typeof fetch;
  try {
    const message = "Support ticket 123: owner-submitted message";
    const result = await notifySupportChannels({
      TELEGRAM_BOT_TOKEN: "test-telegram-token", TELEGRAM_ADMIN_CHAT_ID: "1001",
      BALE_BOT_TOKEN: "test-bale-token", BALE_ADMIN_CHAT_ID: "1002",
      RUBIKA_BOT_TOKEN: "test-rubika-token", RUBIKA_ADMIN_CHAT_ID: "1003",
      WHATSAPP_ACCESS_TOKEN: "test-meta-token", WHATSAPP_PHONE_NUMBER_ID: "2001", WHATSAPP_ADMIN_PHONE: "49123456789",
      INSTAGRAM_ACCESS_TOKEN: "test-instagram-token", INSTAGRAM_BUSINESS_ACCOUNT_ID: "3001", INSTAGRAM_ADMIN_IGSID: "3002"
    }, message);
    assert.deepEqual(result, {
      telegram: "sent", bale: "sent", rubika: "sent", whatsapp: "sent", instagram: "sent"
    });
    assert.equal(calls.length, 5);
    assert.ok(calls.every(call => JSON.stringify(call.body).includes(message)));
    assert.ok(calls.some(call => call.url.includes("api.telegram.org")));
    assert.ok(calls.some(call => call.url.includes("tapi.bale.ai")));
    assert.ok(calls.some(call => call.url.includes("botapi.rubika.ir")));
    assert.ok(calls.some(call => call.url.includes("graph.facebook.com")));
  } finally {
    globalThis.fetch = original;
  }
});
