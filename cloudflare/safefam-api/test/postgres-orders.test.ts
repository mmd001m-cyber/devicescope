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
  assert.match(capture.sql ?? "", /WHERE "orders"."user_id" = \\$1/);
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
  assert.equal(result.order?.status, "awaiting_payment");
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

test("approval locks the order and atomically issues one license with the ordered term", async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const issuedAt = new Date("2026-12-30T00:00:00.000Z");
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (sql, values) => {
      calls.push({ sql, values });
      if (sql.includes('SELECT "id","user_id","plan_id"')) return { rows: [{
        id: orderRow.id, user_id: ownerId, plan_id: "professional", seats: 2, term_days: 90, status: "pending_review",
      }] };
      return { rows: [] };
    },
    end: async () => {},
  }));
  const result = await repo.approveOrder({ orderId: orderRow.id, licenseId: "33333333-3333-4333-8333-333333333333", issuedAt });
  assert.equal(result.kind, "approved");
  assert.ok(calls.some((call) => /FOR UPDATE/.test(call.sql)));
  const insert = calls.find((call) => /INSERT INTO "licenses"/.test(call.sql));
  assert.ok(insert);
  assert.equal((insert?.values?.[7] as Date).toISOString(), "2027-03-30T00:00:00.000Z");
  assert.ok(calls.some((call) => call.sql === "COMMIT"));
});

test("approval retry returns the existing license instead of issuing a duplicate", async () => {
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (sql) => {
      if (sql.includes('SELECT "id","user_id","plan_id"')) return { rows: [{
        id: orderRow.id, user_id: ownerId, plan_id: "professional", seats: 2, term_days: 90, status: "approved",
      }] };
      if (sql.includes('SELECT "id" FROM "licenses"')) return { rows: [{ id: "33333333-3333-4333-8333-333333333333" }] };
      return { rows: [] };
    },
    end: async () => {},
  }));
  const result = await repo.approveOrder({ orderId: orderRow.id, licenseId: "44444444-4444-4444-8444-444444444444", issuedAt: new Date() });
  assert.deepEqual(result, { kind: "replayed", licenseId: "33333333-3333-4333-8333-333333333333" });
});

test("order rejection is a conditional transition from pending_review", async () => {
  let sql = "";
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query) => { sql = query; return { rows: [{ id: orderRow.id }] }; },
    end: async () => {},
  }));
  const result = await repo.rejectOrder(orderRow.id);
  assert.match(sql, /WHERE "id"=\$1 AND "status"='pending_review'/);
  assert.equal(result.kind, "rejected");
});

test("license redemption is owner-scoped and cannot bind an expired or foreign license", async () => {
  let sql = "";
  let values: unknown[] | undefined;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => {
      sql = query; values = params;
      return { rows: [{ seats: 2, expires_at: new Date("2027-12-01T00:00:00.000Z") }] };
    },
    end: async () => {},
  }));
  const redeemedAt = new Date("2026-12-31T00:00:00.000Z");
  const result = await repo.redeemLicense(ownerId, "33333333-3333-4333-8333-333333333333", redeemedAt);
  assert.match(sql, /"id"=\$1 AND "user_id"=\$2/);
  assert.match(sql, /"expires_at">\$3/);
  assert.deepEqual(values, ["33333333-3333-4333-8333-333333333333", ownerId, redeemedAt]);
  assert.equal(result.redeemed, true);
  assert.equal(result.seats, 2);
});

test("admin order listing reads normalized rows with license ids", async () => {
  let sql = "";
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query) => { sql = query; return { rows: [{ ...orderRow, license_id: "33333333-3333-4333-8333-333333333333" }] }; },
    end: async () => {},
  }));
  const rows = await repo.listAllOrders();
  assert.match(sql, /LEFT JOIN "licenses"/);
  assert.equal(rows[0].licenseId, "33333333-3333-4333-8333-333333333333");
});

test("pairing license lookup requires owner, redemption and unexpired status", async () => {
  let sql = "";
  let values: unknown[] | undefined;
  const repo = new PostgresOrderRepository("postgres://test", () => ({
    connect: async () => {},
    query: async (query, params) => { sql = query; values = params; return { rows: [{ id: "33333333-3333-4333-8333-333333333333", seats: 3 }] }; },
    end: async () => {},
  }));
  const now = new Date("2026-12-31T00:00:00.000Z");
  const license = await repo.findActiveRedeemedLicense(ownerId, now);
  assert.match(sql, /"user_id"=\$1 AND "redeemed_by_user_id"=\$1 AND "expires_at">\$2/);
  assert.deepEqual(values, [ownerId, now]);
  assert.deepEqual(license, { id: "33333333-3333-4333-8333-333333333333", seats: 3 });
});
