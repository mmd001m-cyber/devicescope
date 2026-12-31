import { Client } from "pg";

export interface SqlClient {
  connect(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
}

export type SqlClientFactory = (connectionString: string) => SqlClient;

const pgClientFactory: SqlClientFactory = (connectionString) => {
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

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

async function sha256(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Transitional persistence adapter for the existing single Durable Object
 * coordinator. When Hyperdrive is configured, PostgreSQL becomes the source
 * of truth. A missing snapshot is an error; it never silently falls back to
 * an empty Durable Object state.
 */
export class PostgresStateStore {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: SqlClientFactory = pgClientFactory,
    private readonly snapshotId = "safefam-global-state-v1",
  ) {
    if (!connectionString.trim()) throw new Error("Hyperdrive connection string is required");
  }

  async get<T>(): Promise<T | undefined> {
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect();
      connected = true;
      const result = await client.query(
        'SELECT "state", "checksum" FROM "worker_state_snapshots" WHERE "id" = $1',
        [this.snapshotId],
      );
      const row = result.rows[0];
      if (!row) return undefined;
      const actualChecksum = await sha256(canonicalJson(row.state));
      if (actualChecksum !== row.checksum) throw new Error("PostgreSQL state snapshot checksum mismatch");
      return row.state as T;
    } finally {
      if (connected) await client.end();
    }
  }

  async put(state: unknown): Promise<void> {
    const serialized = JSON.stringify(state);
    if (serialized === undefined) throw new Error("Worker state is not JSON serializable");
    const checksum = await sha256(canonicalJson(state));
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect();
      connected = true;
      await client.query(
        'INSERT INTO "worker_state_snapshots" ("id", "state", "checksum", "updated_at") ' +
        'VALUES ($1, $2::jsonb, $3, NOW()) ' +
        'ON CONFLICT ("id") DO UPDATE SET "state" = EXCLUDED."state", ' +
        '"checksum" = EXCLUDED."checksum", "updated_at" = NOW()',
        [this.snapshotId, serialized, checksum],
      );
    } finally {
      if (connected) await client.end();
    }
  }
}
