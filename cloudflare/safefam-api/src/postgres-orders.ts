import { Client } from "pg";

export interface OrderQueryClient {
  connect(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
}
export type OrderQueryClientFactory = (connectionString: string) => OrderQueryClient;

const defaultClientFactory: OrderQueryClientFactory = (connectionString) => {
  const client = new Client({ connectionString });
  return {
    connect: () => client.connect(),
    query: async (sql, values) => {
      const result = await client.query(sql, values as any[] | undefined);
      return { rows: result.rows as Array<Record<string, unknown>> };
    },
    end: () => client.end(),
  };
};

function iso(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid order timestamp");
  return date.toISOString();
}

/** Owner-scoped normalized PostgreSQL read repository for commercial orders. */
export class PostgresOrderRepository {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: OrderQueryClientFactory = defaultClientFactory,
  ) {
    if (!connectionString.trim()) throw new Error("Hyperdrive connection string is required");
  }

  async listOwnedOrders(ownerUserId: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
      throw new Error("Invalid owner id");
    }
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect();
      connected = true;
      const result = await client.query(
        'SELECT "id", "user_id", "username", "plan_id", "seats", "term_days", "amount_minor", "currency", ' +
        '"status", "payment_reference", "created_at", "updated_at", "licenses"."id" AS "license_id" ' +
        'FROM "orders" LEFT JOIN "licenses" ON "licenses"."order_id" = "orders"."id" ' +
        'WHERE "orders"."user_id" = $1 ORDER BY "orders"."created_at" DESC',
        [ownerUserId],
      );
      return result.rows.map((row) => ({
        id: String(row.id),
        userId: String(row.user_id),
        username: String(row.username),
        planId: String(row.plan_id),
        seats: Number(row.seats),
        termDays: Number(row.term_days),
        ...(row.amount_minor === null || row.amount_minor === undefined ? {} : (() => { const amount = Number(row.amount_minor); if (!Number.isSafeInteger(amount)) throw new Error("Order amount exceeds safe integer range"); return { amountMinor: amount }; })()),
        ...(row.currency === null || row.currency === undefined ? {} : { currency: String(row.currency) }),
        status: String(row.status),
        ...(row.payment_reference === null || row.payment_reference === undefined ? {} : { paymentReference: String(row.payment_reference) }),
        createdAt: iso(row.created_at),
        updatedAt: iso(row.updated_at),
        ...(row.license_id === null || row.license_id === undefined ? {} : { licenseId: String(row.license_id) }),
      }));
    } finally {
      if (connected) await client.end();
    }
  }
  async createOrder(input: { id: string; userId: string; username: string; planId: string; seats: number; termDays: number; createdAt: Date }): Promise<Record<string, unknown>> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'INSERT INTO "orders" ("id","user_id","username","plan_id","seats","term_days","status","created_at","updated_at") ' +
        'VALUES ($1,$2,$3,$4,$5,$6,\'awaiting_quote\',$7,$7) RETURNING "id","user_id","username","plan_id","seats","term_days","amount_minor","currency","status","payment_reference","created_at","updated_at"',
        [input.id,input.userId,input.username,input.planId,input.seats,input.termDays,input.createdAt],
      );
      if (!result.rows[0]) throw new Error("Order insert returned no row");
      return this.mapOrder(result.rows[0]);
    } finally { if (connected) await client.end(); }
  }

  async setQuote(orderId: string, amountMinor: number, currency: string): Promise<{ kind: "updated" | "not_found" | "conflict"; order?: Record<string, unknown> }> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const updated = await client.query(
        'UPDATE "orders" SET "amount_minor"=$2,"currency"=$3,"status"=\'awaiting_payment\',"updated_at"=NOW() WHERE "id"=$1 AND "status"=\'awaiting_quote\' RETURNING "id","user_id","username","plan_id","seats","term_days","amount_minor","currency","status","payment_reference","created_at","updated_at"',
        [orderId, amountMinor, currency],
      );
      if (updated.rows[0]) return { kind: "updated", order: this.mapOrder(updated.rows[0]) };
      const existing = await client.query('SELECT "id","user_id","username","plan_id","seats","term_days","amount_minor","currency","status","payment_reference","created_at","updated_at" FROM "orders" WHERE "id"=$1', [orderId]);
      return existing.rows[0] ? { kind: "conflict" } : { kind: "not_found" };
    } finally { if (connected) await client.end(); }
  }

  async submitPaymentReference(ownerUserId: string, orderId: string, reference: string): Promise<{ kind: "submitted" | "replayed" | "not_found" | "conflict"; order?: Record<string, unknown> }> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
      throw new Error("Invalid owner id");
    }
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const updated = await client.query(
        'UPDATE "orders" SET "payment_reference"=$3,"status"=\'pending_review\',"updated_at"=NOW() WHERE "id"=$1 AND "user_id"=$2 AND "status"=\'awaiting_payment\' RETURNING "id","user_id","username","plan_id","seats","term_days","amount_minor","currency","status","payment_reference","created_at","updated_at"',
        [orderId, ownerUserId, reference],
      );
      if (updated.rows[0]) return { kind: "submitted", order: this.mapOrder(updated.rows[0]) };
      const existing = await client.query(
        'SELECT "id","user_id","username","plan_id","seats","term_days","amount_minor","currency","status","payment_reference","created_at","updated_at" FROM "orders" WHERE "id"=$1 AND "user_id"=$2',
        [orderId, ownerUserId],
      );
      if (!existing.rows[0]) return { kind: "not_found" };
      const order = this.mapOrder(existing.rows[0]);
      if (order.status === "pending_review" && order.paymentReference === reference) return { kind: "replayed", order };
      return { kind: "conflict" };
    } finally { if (connected) await client.end(); }
  }

  private mapOrder(row: Record<string, unknown>): Record<string, unknown> {
    const amount = row.amount_minor === null || row.amount_minor === undefined ? undefined : Number(row.amount_minor);
    if (amount !== undefined && !Number.isSafeInteger(amount)) throw new Error("Order amount exceeds safe integer range");
    return {
      id: String(row.id), userId: String(row.user_id), username: String(row.username),
      planId: String(row.plan_id), seats: Number(row.seats), termDays: Number(row.term_days),
      ...(amount === undefined ? {} : { amountMinor: amount }),
      ...(row.currency == null ? {} : { currency: String(row.currency) }),
      status: String(row.status),
      ...(row.payment_reference == null ? {} : { paymentReference: String(row.payment_reference) }),
      createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
      ...(row.license_id == null ? {} : { licenseId: String(row.license_id) }),
    };
  }

  async approveOrder(input: { orderId: string; licenseId: string; issuedAt: Date }): Promise<{ kind: "approved" | "replayed" | "not_found" | "conflict"; licenseId?: string }> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    let inTransaction = false;
    try {
      await client.connect(); connected = true;
      await client.query("BEGIN"); inTransaction = true;
      const selected = await client.query(
        'SELECT "id","user_id","plan_id","seats","term_days","status" FROM "orders" WHERE "id"=$1 FOR UPDATE',
        [input.orderId],
      );
      const order = selected.rows[0];
      if (!order) {
        await client.query("ROLLBACK"); inTransaction = false;
        return { kind: "not_found" };
      }
      if (order.status === "approved") {
        const existing = await client.query('SELECT "id" FROM "licenses" WHERE "order_id"=$1', [input.orderId]);
        await client.query("COMMIT"); inTransaction = false;
        return existing.rows[0] ? { kind: "replayed", licenseId: String(existing.rows[0].id) } : { kind: "conflict" };
      }
      if (order.status !== "pending_review") {
        await client.query("ROLLBACK"); inTransaction = false;
        return { kind: "conflict" };
      }
      await client.query(
        'INSERT INTO "licenses" ("id","order_id","user_id","plan_id","seats","term_days","issued_at","expires_at") VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [input.licenseId, input.orderId, order.user_id, order.plan_id, order.seats, order.term_days, input.issuedAt, new Date(input.issuedAt.getTime() + Number(order.term_days) * 24 * 60 * 60 * 1000)],
      );
      await client.query('UPDATE "orders" SET "status"=\'approved\',"updated_at"=$2 WHERE "id"=$1', [input.orderId, input.issuedAt]);
      await client.query("COMMIT"); inTransaction = false;
      return { kind: "approved", licenseId: input.licenseId };
    } catch (error) {
      if (connected && inTransaction) {
        try { await client.query("ROLLBACK"); } catch { /* preserve the original database error */ }
      }
      throw error;
    } finally { if (connected) await client.end(); }
  }

  async rejectOrder(orderId: string): Promise<{ kind: "rejected" | "not_found" | "conflict" }> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const updated = await client.query(
        'UPDATE "orders" SET "status"=\'rejected\',"updated_at"=NOW() WHERE "id"=$1 AND "status"=\'pending_review\' RETURNING "id"',
        [orderId],
      );
      if (updated.rows[0]) return { kind: "rejected" };
      const existing = await client.query('SELECT "id" FROM "orders" WHERE "id"=$1', [orderId]);
      return existing.rows[0] ? { kind: "conflict" } : { kind: "not_found" };
    } finally { if (connected) await client.end(); }
  }

  async redeemLicense(ownerUserId: string, licenseId: string, redeemedAt: Date): Promise<{ redeemed: boolean; seats?: number; expiresAt?: string }> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
      throw new Error("Invalid owner id");
    }
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'UPDATE "licenses" SET "redeemed_at"=COALESCE("redeemed_at",$3),"redeemed_by_user_id"=$2 WHERE "id"=$1 AND "user_id"=$2 AND "expires_at">$3 AND ("redeemed_by_user_id" IS NULL OR "redeemed_by_user_id"=$2) RETURNING "seats","expires_at"',
        [licenseId, ownerUserId, redeemedAt],
      );
      if (!result.rows[0]) return { redeemed: false };
      return { redeemed: true, seats: Number(result.rows[0].seats), expiresAt: iso(result.rows[0].expires_at) };
    } finally { if (connected) await client.end(); }
  }

  async listAllOrders(): Promise<Record<string, unknown>[]> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'SELECT "orders"."id","orders"."user_id","orders"."username","orders"."plan_id","orders"."seats","orders"."term_days","orders"."amount_minor","orders"."currency","orders"."status","orders"."payment_reference","orders"."created_at","orders"."updated_at","licenses"."id" AS "license_id" FROM "orders" LEFT JOIN "licenses" ON "licenses"."order_id"="orders"."id" ORDER BY "orders"."created_at" DESC',
      );
      return result.rows.map((row) => this.mapOrder(row));
    } finally { if (connected) await client.end(); }
  }

  async findActiveRedeemedLicense(ownerUserId: string, now: Date): Promise<{ id: string; seats: number } | undefined> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
      throw new Error("Invalid owner id");
    }
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'SELECT "id","seats" FROM "licenses" WHERE "user_id"=$1 AND "redeemed_by_user_id"=$1 AND "expires_at">$2 ORDER BY "expires_at" DESC LIMIT 1',
        [ownerUserId, now],
      );
      return result.rows[0] ? { id: String(result.rows[0].id), seats: Number(result.rows[0].seats) } : undefined;
    } finally { if (connected) await client.end(); }
  }

}
