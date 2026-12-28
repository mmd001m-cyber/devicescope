import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AuthGuard, Authed } from './auth';
import { Req } from '@nestjs/common';

@Controller('license')
@UseGuards(AuthGuard)
export class LicenseController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
  @Get('me')
  async status(@Req() req: Authed) {
    const now = new Date();
    const [subscriptions, overrides] = await Promise.all([
      this.db.subscription.findMany({
        where: { userId: req.userId },
        include: { plan: { include: { features: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.db.featureEntitlement.findMany({ where: { userId: req.userId }, orderBy: { feature: 'asc' } }),
    ]);
    return {
      checkedAt: now,
      subscriptions: subscriptions.map((s) => ({
        id: s.id, plan: s.plan.code, title: s.plan.title, status: s.status,
        active: s.plan.active && s.status === 'active' && s.startsAt <= now && (!s.endsAt || s.endsAt > now),
        startsAt: s.startsAt, endsAt: s.endsAt,
        features: s.plan.features.filter((f) => f.enabled).map((f) => ({ feature: f.feature, monthlyLimit: f.monthlyLimit })),
      })),
      overrides: overrides.map((e) => ({ feature: e.feature, enabled: e.enabled && e.startsAt <= now && (!e.endsAt || e.endsAt > now), startsAt: e.startsAt, endsAt: e.endsAt, source: e.source })),
    };
  }
}
