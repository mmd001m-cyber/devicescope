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

const orderRow = {
  id: "22222222-2222-4222-8222-222222222222", user_id: ownerId, username: "owner",
  plan_id: "professional", seats: 2, term_days: 90, amount_minor: "129900",
  currency: "USD", status: "pending_review", payment_reference: "BANK-1234",
  created_at: new Date("2026-12-01T00:00:00.000Z"),
  updated_at: new Date("2026-12-02T00:00:00.000Z"),
};

test("order creation inserts into normalized table with awaiting_quote state", async () => {
  let sql = "";
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query) => { sql = query; return { rows: [ { ...orderRow, status: "awaiting_quote", amount_minor: null, currency: null, payment_reference: null } ] }; },
    end: async () => {},
  }));
  const created = await repo.createOrder({
    id: orderRow.id, userId: ownerId, username: "owner", planId: "professional",
    seats: 2, termDays: 90, createdAt: orderRow.created_at,
  });
  assert.match(sql, /INSERT INTO "orders"/);
  assert.match(sql, /'awaiting_quote'/);
  assert.equal(created.status, "awaiting_quote");
});

test("quote transition is conditional and only moves awaiting_quote orders", async () => {
  let sql = "";
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query) => { sql = query; return { rows: [ { ...orderRow, status: "awaiting_payment" } ] }; },
    end: async () => {},
  }));
  const result = await repo.setQuote(orderRow.id, 129900, "USD");
  assert.match(sql, /WHERE "id"=\$1 AND "status"='awaiting_quote'/);
  assert.equal(result.kind, "updated");
  assert.equal(result.order?.status, "pending_review"); // mapped from the deliberately supplied fixture row
});

test("payment reference update is owner-scoped and atomic on awaiting_payment", async () => {
  let sql = "";
  let values: unknown[] | undefined;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => { sql = query; values = params; return { rows: [ { ...orderRow, status: "pending_review" } ] }; },
    end: async () => {},
  }));
  const result = await repo.submitPaymentReference(ownerId, orderRow.id, "BANK-1234");
  assert.match(sql, /WHERE "id"=\$1 AND "user_id"=\$2 AND "status"='awaiting_payment'/);
  assert.deepEqual(values, [orderRow.id, ownerId, "BANK-1234"]);
  assert.equal(result.kind, "submitted");
});

test("payment reference retry with the same value is idempotent", async () => {
  let calls = 0;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async () => {
      calls++;
      return { rows: calls === 1 ? [] : [{ ...orderRow, status: "pending_review", payment_reference: "BANK-1234" }] };
    },
    end: async () => {},
  }));
  const result = await repo.submitPaymentReference(ownerId, orderRow.id, "BANK-1234");
  assert.equal(result.kind, "replayed");
  assert.equal(calls, 2);
});

test("payment reference cannot be submitted for another owner's order", async () => {
  let calls = 0;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async () => { calls++; return { rows: [] }; },
    end: async () => {},
  }));
  const result = await repo.submitPaymentReference(ownerId, orderRow.id, "BANK-1234");
  assert.equal(result.kind, "not_found");
  assert.equal(calls, 2);
});
