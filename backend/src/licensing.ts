import { Prisma, PrismaClient } from '@prisma/client';

export async function hasFeatureEntitlement(
  db: Prisma.TransactionClient | PrismaClient,
  userId: string,
  feature: string,
  now = new Date(),
): Promise<boolean> {
  const override = await db.featureEntitlement.findUnique({ where: { userId_feature: { userId, feature } } });
  if (override) return override.enabled && override.startsAt <= now && (!override.endsAt || override.endsAt > now);

  const subscription = await db.subscription.findFirst({
    where: {
      userId,
      status: 'active',
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      plan: { active: true, features: { some: { feature, enabled: true } } },
    },
    select: { id: true },
  });
  return subscription !== null;
}
