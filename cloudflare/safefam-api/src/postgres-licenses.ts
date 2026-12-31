import { Client } from "pg";

export interface LicenseQueryClient {
  connect(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
}
export type LicenseQueryClientFactory = (connectionString: string) => LicenseQueryClient;

const defaultClientFactory: LicenseQueryClientFactory = (connectionString) => {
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

function asIso(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid license timestamp");
  return date.toISOString();
}

/** Owner-scoped normalized PostgreSQL read repository for account licenses. */
export class PostgresLicenseRepository {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: LicenseQueryClientFactory = defaultClientFactory,
  ) {
    if (!connectionString.trim()) throw new Error("Hyperdrive connection string is required");
  }

  async listOwnedLicenses(ownerUserId: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
      throw new Error("Invalid owner id");
    }
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect();
      connected = true;
      const result = await client.query(
        'SELECT "id", "order_id", "plan_id", "seats", "issued_at", "expires_at", "redeemed_at" ' +
        'FROM "licenses" WHERE "user_id" = $1 ORDER BY "issued_at" DESC',
        [ownerUserId],
      );
      const now = Date.now();
      return result.rows.map((row) => {
        const expiresAt = asIso(row.expires_at);
        return {
          id: String(row.id),
          orderId: String(row.order_id),
          planId: String(row.plan_id),
          seats: Number(row.seats),
          issuedAt: asIso(row.issued_at),
          expiresAt,
          redeemed: row.redeemed_at !== null && row.redeemed_at !== undefined,
          active: Date.parse(expiresAt) > now,
        };
      });
    } finally {
      if (connected) await client.end();
    }
  }
}
