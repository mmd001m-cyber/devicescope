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

  async issuePairingCode(ownerUserId: string, codeHash: string, demo: boolean, expiresAt: Date): Promise<"issued" | "not_found" | "demo_used"> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId)) throw new Error("Invalid owner id");
    if (!/^[0-9a-f]{64}$/i.test(codeHash)) throw new Error("Invalid pairing code hash");
    const client = this.createClient(this.connectionString);
    let connected = false, inTransaction = false;
    try {
      await client.connect(); connected = true;
      await client.query("BEGIN"); inTransaction = true;
      const owner = await client.query('SELECT "id","demo_used_at" FROM "users" WHERE "id"=$1 FOR UPDATE', [ownerUserId]);
      if (!owner.rows[0]) { await client.query("ROLLBACK"); inTransaction = false; return "not_found"; }
      if (demo && owner.rows[0].demo_used_at) { await client.query("ROLLBACK"); inTransaction = false; return "demo_used"; }
      await client.query('DELETE FROM "pairing_codes" WHERE "user_id"=$1', [ownerUserId]);
      await client.query('INSERT INTO "pairing_codes" ("code_hash","user_id","demo","expires_at") VALUES ($1,$2,$3,$4)', [codeHash, ownerUserId, demo, expiresAt]);
      await client.query("COMMIT"); inTransaction = false;
      return "issued";
    } catch (error) {
      if (connected && inTransaction) { try { await client.query("ROLLBACK"); } catch { /* preserve original error */ } }
      throw error;
    } finally { if (connected) await client.end(); }
  }

  async pairDevice(input: {
    codeHash: string; id: string; tokenHash: string; name: string; model: string; androidVersion: string;
    now: Date; requireLicense: boolean;
  }): Promise<{ kind: "paired" | "invalid_code" | "demo_used" | "license_required" | "seats_full"; owner?: string; demo?: boolean }> {
    if (!/^[0-9a-f]{64}$/i.test(input.codeHash) || !/^[0-9a-f]{64}$/i.test(input.tokenHash)) throw new Error("Invalid pairing credential hash");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.id)) throw new Error("Invalid device id");
    const client = this.createClient(this.connectionString);
    let connected = false, inTransaction = false;
    try {
      await client.connect(); connected = true;
      await client.query("BEGIN"); inTransaction = true;
      const selected = await client.query(
        'SELECT pc."user_id",pc."demo",pc."expires_at",u."username",u."demo_used_at" FROM "pairing_codes" pc JOIN "users" u ON u."id"=pc."user_id" WHERE pc."code_hash"=$1 AND pc."used_at" IS NULL FOR UPDATE OF pc,u',
        [input.codeHash],
      );
      const pairing = selected.rows[0];
      if (!pairing || new Date(String(pairing.expires_at)).getTime() <= input.now.getTime()) {
        await client.query("ROLLBACK"); inTransaction = false; return { kind: "invalid_code" };
      }
      const userId = String(pairing.user_id), demo = pairing.demo === true;
      if (demo && pairing.demo_used_at) { await client.query("ROLLBACK"); inTransaction = false; return { kind: "demo_used" }; }
      let licenseId: string | null = null;
      if (!demo && input.requireLicense) {
        const license = await client.query(
          'SELECT "id","seats" FROM "licenses" WHERE "user_id"=$1 AND "redeemed_by_user_id"=$1 AND "expires_at">$2 ORDER BY "expires_at" DESC LIMIT 1 FOR UPDATE',
          [userId, input.now],
        );
        if (!license.rows[0]) { await client.query("ROLLBACK"); inTransaction = false; return { kind: "license_required" }; }
        licenseId = String(license.rows[0].id);
        const occupied = await client.query(
          'SELECT COUNT(*)::int AS "occupied" FROM "devices" WHERE "license_id"=$1 AND "revoked_at" IS NULL',
          [licenseId],
        );
        if (Number(occupied.rows[0]?.occupied ?? 0) >= Number(license.rows[0].seats)) {
          await client.query("ROLLBACK"); inTransaction = false; return { kind: "seats_full" };
        }
      }
      await client.query(
        'INSERT INTO "devices" ("id","user_id","owner","name","model","android_version","token_hash","demo","license_id","last_seen_at") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [input.id, userId, String(pairing.username), input.name, input.model, input.androidVersion, input.tokenHash, demo, licenseId, input.now],
      );
      await client.query('DELETE FROM "pairing_codes" WHERE "code_hash"=$1', [input.codeHash]);
      if (demo) await client.query('UPDATE "users" SET "demo_used_at"=$2 WHERE "id"=$1 AND "demo_used_at" IS NULL', [userId, input.now]);
      await client.query("COMMIT"); inTransaction = false;
      return { kind: "paired", owner: String(pairing.username), demo };
    } catch (error) {
      if (connected && inTransaction) { try { await client.query("ROLLBACK"); } catch { /* preserve original error */ } }
      throw error;
    } finally { if (connected) await client.end(); }
  }

  async getActiveAgentDevice(tokenHash: string): Promise<Record<string, unknown> | undefined> {
    if (!/^[0-9a-f]{64}$/i.test(tokenHash)) throw new Error("Invalid device token hash");
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'SELECT "id","user_id","owner","name","model","android_version","token_hash","demo","license_id","demo_started_at","demo_ends_at","last_seen_at","last_sync_at","revoked_at","emergency_mode","emergency_requested_at","emergency_command_id","emergency_acknowledged_at","consents","records","seen_ids","batches","sync_history" FROM "devices" WHERE "token_hash"=$1 AND "revoked_at" IS NULL LIMIT 1',
        [tokenHash],
      );
      const row = result.rows[0];
      if (!row) return undefined;
      const millis = (value: unknown): number | undefined => value == null ? undefined : new Date(String(value)).getTime();
      const object = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
      const array = (value: unknown): any[] => Array.isArray(value) ? value : [];
      return {
        id: String(row.id), userId: String(row.user_id), owner: String(row.owner), name: String(row.name),
        model: String(row.model), androidVersion: String(row.android_version), tokenHash: String(row.token_hash),
        demo: row.demo === true, ...(row.license_id == null ? {} : { licenseId: String(row.license_id) }),
        ...(millis(row.demo_started_at) === undefined ? {} : { demoStartedAt: millis(row.demo_started_at) }),
        ...(millis(row.demo_ends_at) === undefined ? {} : { demoEndsAt: millis(row.demo_ends_at) }),
        lastSeenAt: millis(row.last_seen_at) ?? 0,
        ...(millis(row.last_sync_at) === undefined ? {} : { lastSyncAt: millis(row.last_sync_at) }),
        ...(millis(row.revoked_at) === undefined ? {} : { revokedAt: millis(row.revoked_at) }),
        emergencyMode: row.emergency_mode === true,
        ...(millis(row.emergency_requested_at) === undefined ? {} : { emergencyRequestedAt: millis(row.emergency_requested_at) }),
        ...(row.emergency_command_id == null ? {} : { emergencyCommandId: String(row.emergency_command_id) }),
        ...(millis(row.emergency_acknowledged_at) === undefined ? {} : { emergencyAcknowledgedAt: millis(row.emergency_acknowledged_at) }),
        consents: object(row.consents), records: array(row.records), seenIds: array(row.seen_ids).map(String),
        batches: array(row.batches).map(String), syncLogs: array(row.sync_history) as Array<Record<string, any>>,
      };
    } finally { if (connected) await client.end(); }
  }

  async getOwnedDevice(ownerUserId: string, deviceId: string): Promise<Record<string, unknown> | undefined> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerUserId) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId)) throw new Error("Invalid owner or device id");
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'SELECT "id","user_id","owner","name","model","android_version","token_hash","demo","license_id","demo_started_at","demo_ends_at","last_seen_at","last_sync_at","revoked_at","emergency_mode","emergency_requested_at","emergency_command_id","emergency_acknowledged_at","consents","records","seen_ids","batches","sync_history" FROM "devices" WHERE "id"=$1 AND "user_id"=$2',
        [deviceId, ownerUserId],
      );
      const row = result.rows[0];
      if (!row) return undefined;
      const millis = (value: unknown): number | undefined => value == null ? undefined : new Date(String(value)).getTime();
      const object = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
      const array = (value: unknown): any[] => Array.isArray(value) ? value : [];
      return {
        id: String(row.id), userId: String(row.user_id), owner: String(row.owner), name: String(row.name),
        model: String(row.model), androidVersion: String(row.android_version), tokenHash: String(row.token_hash),
        demo: row.demo === true, ...(row.license_id == null ? {} : { licenseId: String(row.license_id) }),
        ...(millis(row.demo_started_at) === undefined ? {} : { demoStartedAt: millis(row.demo_started_at) }),
        ...(millis(row.demo_ends_at) === undefined ? {} : { demoEndsAt: millis(row.demo_ends_at) }),
        lastSeenAt: millis(row.last_seen_at) ?? 0,
        ...(millis(row.last_sync_at) === undefined ? {} : { lastSyncAt: millis(row.last_sync_at) }),
        ...(millis(row.revoked_at) === undefined ? {} : { revokedAt: millis(row.revoked_at) }),
        emergencyMode: row.emergency_mode === true,
        ...(millis(row.emergency_requested_at) === undefined ? {} : { emergencyRequestedAt: millis(row.emergency_requested_at) }),
        ...(row.emergency_command_id == null ? {} : { emergencyCommandId: String(row.emergency_command_id) }),
        ...(millis(row.emergency_acknowledged_at) === undefined ? {} : { emergencyAcknowledgedAt: millis(row.emergency_acknowledged_at) }),
        consents: object(row.consents), records: array(row.records), seenIds: array(row.seen_ids).map(String),
        batches: array(row.batches).map(String), syncLogs: array(row.sync_history) as Array<Record<string, any>>,
      };
    } finally { if (connected) await client.end(); }
  }

  async saveAgentDevice(device: Record<string, any>, expectedTokenHash = String(device.tokenHash)): Promise<void> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(device.id)) ||
        !/^[0-9a-f]{64}$/i.test(String(device.tokenHash))) throw new Error("Invalid agent device state");
    const date = (value: unknown): Date | null => typeof value === "number" && Number.isFinite(value) ? new Date(value) : null;
    const client = this.createClient(this.connectionString);
    let connected = false;
    try {
      await client.connect(); connected = true;
      const result = await client.query(
        'UPDATE "devices" SET "token_hash"=$2,"demo_started_at"=$3,"demo_ends_at"=$4,"last_seen_at"=$5,"last_sync_at"=$6,"revoked_at"=$7,"emergency_mode"=$8,"emergency_requested_at"=$9,"emergency_command_id"=$10,"emergency_acknowledged_at"=$11,"consents"=$12::jsonb,"records"=$13::jsonb,"seen_ids"=$14::jsonb,"batches"=$15::jsonb,"sync_history"=$16::jsonb WHERE "id"=$1 AND "token_hash"=$17 AND "revoked_at" IS NULL RETURNING "id"',
        [device.id, device.tokenHash, date(device.demoStartedAt), date(device.demoEndsAt), date(device.lastSeenAt), date(device.lastSyncAt),
          date(device.revokedAt), device.emergencyMode === true, date(device.emergencyRequestedAt), device.emergencyCommandId ?? null,
          date(device.emergencyAcknowledgedAt), JSON.stringify(device.consents ?? {}), JSON.stringify(device.records ?? []),
          JSON.stringify(device.seenIds ?? []), JSON.stringify(device.batches ?? []), JSON.stringify(device.syncLogs ?? []), expectedTokenHash],
      );
      if (!result.rows[0]) throw new Error("Agent device disappeared during update");
    } finally { if (connected) await client.end(); }
  }

}
