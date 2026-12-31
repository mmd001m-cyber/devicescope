import { Prisma, PrismaClient } from "@prisma/client";

export type DeviceAccessClient = PrismaClient | Prisma.TransactionClient;

export class DeviceAccessError extends Error {
  constructor(message = "Device not found") {
    super(message);
    this.name = "DeviceAccessError";
  }
}

export class ConsentRequiredError extends Error {
  constructor(message = "The device owner has not enabled this feature") {
    super(message);
    this.name = "ConsentRequiredError";
  }
}

const CONSENTABLE_FEATURES = new Set(["location", "activity", "app_usage", "call_log", "emergency_location"]);
/** Retry bounded PostgreSQL serialization conflicts; never retry validation or access errors. */
async function withSerializableRetry<T>(
  db: PrismaClient,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await db.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
      if (!retryable || attempt >= 2) throw error;
    }
  }
}


export async function listOwnedDevices(
  db: DeviceAccessClient,
  ownerUserId: string,
  onlineWithinMs = 5 * 60 * 1000,
) {
  const devices = await db.device.findMany({
    where: { userId: ownerUserId },
    orderBy: { lastSeenAt: "desc" },
    select: {
      id: true,
      name: true,
      model: true,
      androidVersion: true,
      lastSeenAt: true,
      lastSyncAt: true,
      revokedAt: true,
    },
  });
  const onlineAfter = new Date(Date.now() - onlineWithinMs);
  return devices.map((device) => ({
    ...device,
    connectionStatus: device.revokedAt
      ? "revoked" as const
      : device.lastSeenAt && device.lastSeenAt >= onlineAfter
        ? "online" as const
        : "offline" as const,
  }));
}

/**
 * Persists the owner's explicit feature decision and keeps the effective
 * device setting disabled unless Android also reports the OS permission.
 */
export async function recordConsentDecision(
  db: PrismaClient,
  input: {
    ownerUserId: string;
    deviceId: string;
    feature: string;
    granted: boolean;
    osPermissionGranted: boolean;
    noticeVersion: string;
    decidedAt?: Date;
  },
) {
  if (!CONSENTABLE_FEATURES.has(input.feature)) {
    throw new Error("Unsupported consent feature");
  }
  if (!input.noticeVersion.trim() || input.noticeVersion.length > 40) {
    throw new Error("Invalid consent notice version");
  }

  return withSerializableRetry(db, async (tx) => {
    const device = await tx.device.findFirst({
      where: { id: input.deviceId, userId: input.ownerUserId, revokedAt: null },
      select: { id: true },
    });
    if (!device) throw new DeviceAccessError();

    // Keep consent decisions strictly ordered even when two decisions arrive
    // in the same millisecond. This makes "latest consent wins" unambiguous.
    const previous = await tx.consentRecord.findFirst({
      where: { deviceId: input.deviceId, feature: input.feature },
      orderBy: { decidedAt: "desc" },
      select: { decidedAt: true },
    });
    const requestedAt = input.decidedAt?.getTime() ?? Date.now();
    const decidedAt = new Date(Math.max(requestedAt, (previous?.decidedAt.getTime() ?? 0) + 1));
    const effective = input.granted && input.osPermissionGranted;
    const consent = await tx.consentRecord.create({
      data: {
        deviceId: input.deviceId,
        feature: input.feature,
        granted: input.granted,
        noticeVersion: input.noticeVersion,
        decidedAt,
      },
    });

    await tx.userPermission.upsert({
      where: { deviceId_permission: { deviceId: input.deviceId, permission: input.feature } },
      create: {
        deviceId: input.deviceId,
        permission: input.feature,
        granted: input.osPermissionGranted,
        enabledByOwner: input.granted,
        updatedAt: decidedAt,
      },
      update: {
        granted: input.osPermissionGranted,
        enabledByOwner: input.granted,
        updatedAt: decidedAt,
      },
    });

    if (input.feature === "location") {
      await tx.userSettings.upsert({
        where: { deviceId: input.deviceId },
        create: { deviceId: input.deviceId, locationEnabled: effective, updatedAt: decidedAt },
        update: { locationEnabled: effective, updatedAt: decidedAt },
      });
    } else if (input.feature === "activity" || input.feature === "app_usage") {
      await tx.userSettings.upsert({
        where: { deviceId: input.deviceId },
        create: { deviceId: input.deviceId, activityEnabled: effective, updatedAt: decidedAt },
        update: { activityEnabled: effective, updatedAt: decidedAt },
      });
    } else if (input.feature === "call_log") {
      await tx.userSettings.upsert({
        where: { deviceId: input.deviceId },
        create: { deviceId: input.deviceId, callLogEnabled: effective, updatedAt: decidedAt },
        update: { callLogEnabled: effective, updatedAt: decidedAt },
      });
    }

    return { consent, effective };
  });
}

/**
 * Stores a location only when ownership, the latest owner consent, the
 * Android runtime permission, and the owner's feature setting all agree.
 * Duplicate client event IDs are idempotent.
 */
export async function recordConsentedLocation(
  db: PrismaClient,
  input: {
    ownerUserId: string;
    deviceId: string;
    clientEventId: string;
    latitude: number;
    longitude: number;
    accuracyM?: number;
    recordedAt: Date;
  },
) {
  if (!Number.isFinite(input.recordedAt.getTime()) ||
      input.recordedAt.getTime() > Date.now() + 5 * 60 * 1000 ||
      !Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90 ||
      !Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180 ||
      (input.accuracyM !== undefined && (!Number.isFinite(input.accuracyM) || input.accuracyM < 0))) {
    throw new Error("Invalid location coordinates or accuracy");
  }

  return withSerializableRetry(db, async (tx) => {
    const device = await tx.device.findFirst({
      where: { id: input.deviceId, userId: input.ownerUserId, revokedAt: null },
      select: {
        id: true,
        settings: { select: { locationEnabled: true } },
        permissions: {
          where: { permission: "location" },
          select: { granted: true, enabledByOwner: true },
          take: 1,
        },
        consents: {
          where: { feature: "location" },
          orderBy: { decidedAt: "desc" },
          select: { granted: true, decidedAt: true },
          take: 1,
        },
      },
    });
    if (!device) throw new DeviceAccessError();
    const permission = device.permissions[0];
    const latestConsent = device.consents[0];
    if (!device.settings?.locationEnabled || !permission?.granted ||
        !permission.enabledByOwner || !latestConsent?.granted ||
        input.recordedAt < latestConsent.decidedAt) {
      throw new ConsentRequiredError();
    }

    const result = await tx.location.createMany({
      data: [{
        deviceId: input.deviceId,
        clientEventId: input.clientEventId,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyM: input.accuracyM,
        recordedAt: input.recordedAt,
      }],
      skipDuplicates: true,
    });
    const location = await tx.location.findUnique({
      where: { deviceId_clientEventId: { deviceId: input.deviceId, clientEventId: input.clientEventId } },
    });
    if (!location) throw new Error("Location write could not be confirmed");
    return { created: result.count === 1, location };
  });
}
