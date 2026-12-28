// Pure input schemas: no Nest, no Prisma, no database.
import { z } from 'zod';
import { today, validZone } from './consent-time';

// Stored lowercase, unique in the database, and never changed after registration.
export const username = z.string().toLowerCase().regex(/^[a-z][a-z0-9_.]{3,29}$/);
const password = z.string().min(12).max(128);
export const credentials = z.object({ username, password });
export const usernameQuery = z.object({ username }).strict();
const words = z.string().max(200).transform((v) => v.trim().toLowerCase().split(/\s+/).join(' '));
export const recovery = z.object({ username, words, newPassword: password }).strict();
export const passwordOnly = z.object({ password: z.string().min(1).max(128) }).strict();
export const passwordChange = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) }).strict();
export const login = credentials.extend({ remember: z.boolean().optional() });
export const pairingRequest = z.object({ demo: z.boolean().optional() }).strict();
export const sosTest = z.object({ clientEventId: z.guid() }).strict();
export const rename = z.object({ name: z.string().trim().min(1).max(60) });

// Zod 3 behaviour kept: seconds are required.
const time = z.string().datetime({ offset: true }).regex(/T\d{2}:\d{2}:\d{2}/).refine((v) => {
  const age = Date.now() - Date.parse(v);
  return age > -300_000 && age < 365 * 86_400_000;
});
// guid, not uuid: Zod 4 uuid() also enforces RFC version bits, which Zod 3 did not.
const id = z.guid();
const offline = z.boolean().optional();
const event = <T extends string, P extends z.ZodRawShape>(type: T, payload: P) =>
  z.object({ clientEventId: id, occurredAt: time, offline, type: z.literal(type), payload: z.object(payload).strict() }).strict();
const usageItem = z.object({
  packageName: z.string().regex(/^[A-Za-z][\w.]{1,254}$/),
  date: z.string().date(),
  timezone: z.string().min(1).max(64).refine(validZone),
  foregroundMs: z.number().int().min(0).max(90_000_000),
  lastUsedAt: time.optional(),
  offline,
}).strict().refine((u) => validZone(u.timezone) && u.date <= today(u.timezone) && Date.now() - Date.parse(u.date) < 365 * 86_400_000);
const locationItem = z.object({
  clientEventId: id, recordedAt: time, offline,
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(100_000).optional(),
}).strict();
const eventItem = z.discriminatedUnion('type', [
  event('boot', {}), event('screen_on', {}), event('screen_off', {}),
  event('permission_changed', { permission: z.enum(['usage', 'location']), granted: z.boolean() }),
]);
const list = <T extends z.ZodType>(item: T) => z.array(item).max(200).optional();
export const batch = z.object({ batchId: id, usage: list(usageItem), locations: list(locationItem), events: list(eventItem) }).strict();
// The sync API checks the envelope as a whole and each record on its own,
// so one bad record cannot block the rest of the phone's queue.
export const envelope = z.object({ batchId: id, usage: list(z.unknown()), locations: list(z.unknown()), events: list(z.unknown()) }).strict();
export function splitBatch({ batchId, usage = [], locations = [], events = [] }: z.infer<typeof envelope>) {
  const invalid: { list: 'usage' | 'locations' | 'events'; index: number }[] = [];
  const valid = <T>(name: 'usage' | 'locations' | 'events', item: z.ZodType<T>, rows: unknown[]) =>
    rows.flatMap((row, index) => {
      const r = item.safeParse(row);
      if (!r.success) invalid.push({ list: name, index });
      return r.success ? [r.data] : [];
    });
  return {
    batchId,
    usage: valid('usage', usageItem, usage),
    locations: valid('locations', locationItem, locations),
    events: valid('events', eventItem, events),
    invalid,
  };
}
export const featureKeys = ['location', 'screen', 'microphone', 'camera', 'files', 'gallery', 'sms', 'callLog', 'contacts', 'deviceInfo', 'appInventory', 'notifications', 'activity', 'deviceManagement'] as const;
export const featureKey = z.enum(featureKeys);
export const consent = z.object({ feature: z.enum(['appUsage', ...featureKeys]), granted: z.boolean(), noticeVersion: z.string().min(1).max(20), decidedAt: time.optional() }).strict()
  // Only a switch-off may be backdated; a grant always counts from when the server receives it.
  .refine((c) => !c.granted || c.decidedAt === undefined);
export const pair = z.object({ code: z.string().regex(/^[A-F0-9]{12}$/), name: z.string().trim().min(1).max(60), model: z.string().min(1).max(60), androidVersion: z.string().min(1).max(20) }).strict();
// The web panel may only switch features off; switching on happens on the phone.
export const webSettings = z.object({
  appUsageEnabled: z.literal(false), locationEnabled: z.literal(false), activityEnabled: z.literal(false),
  screenEnabled: z.literal(false), microphoneEnabled: z.literal(false), cameraEnabled: z.literal(false),
  filesEnabled: z.literal(false), galleryEnabled: z.literal(false), smsEnabled: z.literal(false),
  callLogEnabled: z.literal(false), contactsEnabled: z.literal(false), deviceInfoEnabled: z.literal(false),
  appInventoryEnabled: z.literal(false), notificationsEnabled: z.literal(false), deviceManagementEnabled: z.literal(false),
  syncIntervalMin: z.number().int().min(60).max(1440), retentionDays: z.number().int().min(1).max(365),
}).partial().strict();

// Query strings of the read APIs. from/to are inclusive.
const page = { limit: z.coerce.number().int().min(1).max(200).default(50), cursor: id.optional() };
const instant = z.string().datetime({ offset: true });
export const usageQuery = z.object({ ...page, from: z.string().date().optional(), to: z.string().date().optional() }).strict();
export const timeQuery = z.object({ ...page, from: instant.optional(), to: instant.optional() }).strict();

const metadataKey = z.enum(['durationMs', 'mimeType', 'byteSize', 'width', 'height', 'orientation', 'appCount', 'osVersion', 'sdkInt', 'manufacturer', 'model', 'permission', 'enabled', 'status', 'source', 'accuracyM', 'eventType', 'notificationCount', 'selectedCount', 'fileCount', 'redacted', 'count']);
const metadataValue = z.union([z.string().regex(/^[a-zA-Z0-9_.:/+-]{1,128}$/), z.number().finite(), z.boolean(), z.null()]);
export const featureRecordBatch = z.object({
  records: z.array(z.object({
    clientEventId: id,
    feature: featureKey,
    occurredAt: time,
    offline,
    metadata: z.partialRecord(metadataKey, metadataValue).refine((v) => Object.keys(v).length <= 16 && JSON.stringify(v).length <= 2048),
  }).strict()).max(100),
}).strict().refine((v) => new Set(v.records.map((r) => r.clientEventId)).size === v.records.length);
