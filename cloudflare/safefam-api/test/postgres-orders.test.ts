import test from "node:test";
import assert from "node:assert/strict";
import { PostgresOrderRepository, type OrderQueryClient } from "../src/postgres-orders";

const ownerId = "11111111-1111-4111-8111-111111111111";

test("order query is owner-scoped and preserves API order fields", async () => {
  const capture: { sql?: string; values?: unknown[]; ended?: boolean } = {};
  const client: OrderQueryClient = {
    connect: async () => {},
    query: async (sql, values) => {
      capture.sql = sql; capture.values = values;
      return { rows: [{
        id: "22222222-2222-4222-8222-222222222222", user_id: ownerId, username: "owner",
        plan_id: "professional", seats: 2, term_days: 90, amount_minor: "129900",
        currency: "USD", status: "pending_review", payment_reference: "BANK-1234",
        created_at: new Date("2026-12-01T00:00:00.000Z"),
        updated_at: new Date("2026-12-02T00:00:00.000Z"), license_id: null,
      }] };
    },
    end: async () => { capture.ended = true; },
  };
  const result = await new PostgresOrderRepository("postgres://test", () => client).listOwnedOrders(ownerId);
  assert.equal(capture.values?.[0], ownerId);
  assert.match(capture.sql ?? "", /WHERE "user_id" = \\$1/);
  assert.equal(capture.sql?.includes("SELECT *"), false);
  assert.equal(result[0].planId, "professional");
  assert.equal(result[0].amountMinor, 129900);
  assert.equal(result[0].paymentReference, "BANK-1234");
  assert.equal(result[0].createdAt, "2026-12-01T00:00:00.000Z");
  assert.equal(capture.ended, true);
});

test("order repository rejects invalid owner before connecting", async () => {
  let connected = false;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => { connected = true; }, query: async () => ({ rows: [] }), end: async () => {},
  }));
  await assert.rejects(() => repo.listOwnedOrders("not-a-uuid"), /Invalid owner id/);
  assert.equal(connected, false);
});

test("order repository closes its connection after query failure", async () => {
  let ended = false;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {}, query: async () => { throw new Error("database unavailable"); },
    end: async () => { ended = true; },
  }));
  await assert.rejects(() => repo.listOwnedOrders(ownerId), /database unavailable/);
  assert.equal(ended, true);
});
