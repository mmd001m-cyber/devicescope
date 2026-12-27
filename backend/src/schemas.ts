// Pure input schemas: no Nest, no Prisma, no database.
import { z } from 'zod';
import { today, validZone } from './consent-time';

export const credentials = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(12).max(128) });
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
export const batch = z.object({
  batchId: id,
  usage: z.array(z.object({
    packageName: z.string().regex(/^[A-Za-z][\w.]{1,254}$/),
    date: z.string().date(),
    timezone: z.string().min(1).max(64).refine(validZone),
    foregroundMs: z.number().int().min(0).max(90_000_000),
    lastUsedAt: time.optional(),
    offline,
  }).strict().refine((u) => validZone(u.timezone) && u.date <= today(u.timezone) && Date.now() - Date.parse(u.date) < 365 * 86_400_000))
    .max(200).optional(),
  locations: z.array(z.object({
    clientEventId: id, recordedAt: time, offline,
    latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
    accuracyM: z.number().min(0).max(100_000).optional(),
  }).strict()).max(200).optional(),
  events: z.array(z.discriminatedUnion('type', [
    event('boot', {}), event('screen_on', {}), event('screen_off', {}),
    event('permission_changed', { permission: z.enum(['usage', 'location']), granted: z.boolean() }),
  ])).max(200).optional(),
}).strict();
export const consent = z.object({ feature: z.enum(['appUsage', 'location', 'activity']), granted: z.boolean(), noticeVersion: z.string().min(1).max(20), decidedAt: time.optional() }).strict()
  // Only a switch-off may be backdated; a grant always counts from when the server receives it.
  .refine((c) => !c.granted || c.decidedAt === undefined);
export const pair = z.object({ code: z.string().regex(/^[A-F0-9]{12}$/), name: z.string().trim().min(1).max(60), model: z.string().min(1).max(60), androidVersion: z.string().min(1).max(20) }).strict();
// The web panel may only switch features off; switching on happens on the phone.
export const webSettings = z.object({
  appUsageEnabled: z.literal(false), locationEnabled: z.literal(false), activityEnabled: z.literal(false),
  syncIntervalMin: z.number().int().min(60).max(1440), retentionDays: z.number().int().min(1).max(365),
}).partial().strict();

// Query strings of the read APIs. from/to are inclusive.
const page = { limit: z.coerce.number().int().min(1).max(200).default(50), cursor: id.optional() };
const instant = z.string().datetime({ offset: true });
export const usageQuery = z.object({ ...page, from: z.string().date().optional(), to: z.string().date().optional() }).strict();
export const timeQuery = z.object({ ...page, from: instant.optional(), to: instant.optional() }).strict();
