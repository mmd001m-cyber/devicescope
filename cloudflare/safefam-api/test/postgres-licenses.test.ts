import test from "node:test";
import assert from "node:assert/strict";
import { PostgresLicenseRepository, type LicenseQueryClient } from "../src/postgres-licenses";

const ownerId = "11111111-1111-4111-8111-111111111111";

test("license query is owner-scoped and maps normalized rows to API shape", async () => {
  const capture: { sql?: string; values?: unknown[]; ended?: boolean } = {};
  const client: LicenseQueryClient = {
    connect: async () => {},
    query: async (sql, values) => {
      capture.sql = sql;
      capture.values = values;
      return { rows: [{
        id: "22222222-2222-4222-8222-222222222222",
        order_id: "33333333-3333-4333-8333-333333333333",
        plan_id: "professional",
        seats: 3,
        issued_at: new Date("2026-12-01T00:00:00.000Z"),
        expires_at: new Date("2027-12-01T00:00:00.000Z"),
        redeemed_at: null,
      }] };
    },
    end: async () => { capture.ended = true; },
  };
  const result = await new PostgresLicenseRepository("postgres://test", () => client).listOwnedLicenses(ownerId);
  assert.equal(capture.values?.[0], ownerId);
  assert.match(capture.sql ?? "", /WHERE "user_id" = \\$1/);
  assert.equal(capture.sql?.includes("SELECT *"), false);
  assert.equal(result[0].planId, "professional");
  assert.equal(result[0].redeemed, false);
  assert.equal(result[0].active, true);
  assert.equal(capture.ended, true);
});

test("license repository rejects invalid owner before opening a connection", async () => {
  let connected = false;
  const repo = new PostgresLicenseRepository("postgres://test", () => ({
    connect: async () => { connected = true; },
    query: async () => ({ rows: [] }),
    end: async () => {},
  }));
  await assert.rejects(() => repo.listOwnedLicenses("invalid"), /Invalid owner id/);
  assert.equal(connected, false);
});

test("license repository closes its client when the query fails", async () => {
  let ended = false;
  const repo = new PostgresLicenseRepository("postgres://test", () => ({
    connect: async () => {},
    query: async () => { throw new Error("database unavailable"); },
    end: async () => { ended = true; },
  }));
  await assert.rejects(() => repo.listOwnedLicenses(ownerId), /database unavailable/);
  assert.equal(ended, true);
});
