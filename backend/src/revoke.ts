import { Prisma } from '@prisma/client';
import { grantedForDay } from './consent-time';

const DAY = 86_400_000;

// Deletes stored data collected after a switch-off that reached the server late,
// up to the next grant if there was one.
export async function purgeAfterRevoke(tx: Prisma.TransactionClient, deviceId: string, feature: string, from: Date) {
  const history = await tx.consentRecord.findMany({ where: { deviceId, feature }, orderBy: { decidedAt: 'asc' } });
  const next = history.find((r) => r.granted && r.decidedAt > from)?.decidedAt;
  const window = { gte: from, ...(next && { lt: next }) };
  if (feature === 'location') await tx.location.deleteMany({ where: { deviceId, recordedAt: window } });
  if (feature === 'activity') await tx.activityEvent.deleteMany({ where: { deviceId, occurredAt: window } });
  await tx.deviceFeatureRecord.deleteMany({ where: { deviceId, feature, occurredAt: window } });
  if (feature !== 'appUsage') return;
  // A daily total cannot be split, so a day that was partly switched off is removed whole.
  // Two days of slack covers every time zone.
  const rows = await tx.appUsage.findMany({ where: { deviceId, usageDate: { gte: new Date(from.getTime() - 2 * DAY) } } });
  const ids = rows.filter((r) => !grantedForDay(history, r.usageDate.toISOString().slice(0, 10), r.timezone)).map((r) => r.id);
  await tx.appUsage.deleteMany({ where: { id: { in: ids } } });
}
