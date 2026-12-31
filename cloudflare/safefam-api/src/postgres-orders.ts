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
}
