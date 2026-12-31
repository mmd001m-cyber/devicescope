import { Client } from "pg";

export interface DeviceQueryClient {
  connect(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
}
export type DeviceQueryClientFactory = (connectionString: string) => DeviceQueryClient;

const defaultClientFactory: DeviceQueryClientFactory = (connectionString) => {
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

function asIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid timestamp returned for device");
  return date.toISOString();
}

/**
 * Normalized PostgreSQL read repository for the authenticated device list.
 * Every query is scoped by the authenticated owner UUID; never fetch all
 * devices and filter them in application memory.
 */
export class PostgresDeviceRepository {
  constructor(
    private readonly connectionString: string,
    private readonly createClient: DeviceQueryClientFactory = defaultClientFactory,
  ) {
    if (!connectionString.trim()) throw new Error("Hyperdrive connection string is required");
  }

  async listOwnedDevices(ownerUserId: string, onlineWithinMs = 5 * 60 * 1000) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) {
      throw new Error("Invalid owner id");
    }
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect();
      connected = true;
      const result = await client.query(
        'SELECT "id", "name", "model", "android_version", "last_seen_at", "last_sync_at", "revoked_at" ' +
        'FROM "devices" WHERE "user_id" = $1 ORDER BY "last_seen_at" DESC NULLS LAST',
        [ownerUserId],
      );
      const onlineAfter = Date.now() - onlineWithinMs;
      return result.rows.map((row) => {
        const lastSeenAt = asIso(row.last_seen_at);
        const lastSyncAt = asIso(row.last_sync_at);
        const revokedAt = asIso(row.revoked_at);
        return {
          id: String(row.id),
          name: String(row.name),
          model: String(row.model),
          androidVersion: String(row.android_version),
          connectionStatus: revokedAt
            ? "revoked" as const
            : lastSeenAt && Date.parse(lastSeenAt) >= onlineAfter
              ? "online" as const
              : "offline" as const,
          lastSeenAt,
          lastSyncAt,
        };
      });
    } finally {
      if (connected) await client.end();
    }
  }
  async revokeOwnedDevice(ownerUserId: string, deviceId: string, replacementTokenHash: string, revokedAt: Date): Promise<{ kind: "revoked" | "replayed" | "not_found"; revokedAt?: string }> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId)) {
      throw new Error("Invalid owner or device id");
    }
    if (!/^[0-9a-f]{64}$/i.test(replacementTokenHash)) throw new Error("Invalid replacement token hash");
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const updated = await client.query(
        'UPDATE "devices" SET "revoked_at"=$4,"token_hash"=$3,"consents"=\'{}\'::jsonb,"emergency_mode"=FALSE,"emergency_command_id"=NULL,"emergency_requested_at"=NULL,"emergency_acknowledged_at"=NULL WHERE "id"=$1 AND "user_id"=$2 AND "revoked_at" IS NULL RETURNING "revoked_at"',
        [deviceId, ownerUserId, replacementTokenHash, revokedAt],
      );
      if (updated.rows[0]) return { kind: "revoked", revokedAt: asIso(updated.rows[0].revoked_at) ?? revokedAt.toISOString() };
      const existing = await client.query(
        'SELECT "revoked_at" FROM "devices" WHERE "id"=$1 AND "user_id"=$2',
        [deviceId, ownerUserId],
      );
      if (!existing.rows[0]) return { kind: "not_found" };
      const existingRevokedAt = asIso(existing.rows[0].revoked_at);
      if (!existingRevokedAt) throw new Error("Device revocation state is inconsistent");
      return { kind: "replayed", revokedAt: existingRevokedAt };
    } finally { if (connected) await client.end(); }
  }

}
