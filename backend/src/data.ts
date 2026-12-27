import { Controller, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AuthGuard, Authed } from './auth';
import { parse } from './common';
import { timeQuery, usageQuery } from './schemas';
import { audit } from './audit';

const range = (from?: string, to?: string) =>
  from || to ? { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) } : undefined;
// Cursor pagination: one extra row tells whether another page exists.
const slice = (limit: number, cursor?: string) => ({ take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) });
const page = <T extends { id: string }>(rows: T[], limit: number) => ({
  items: rows.slice(0, limit),
  nextCursor: rows.length > limit ? rows[limit - 1].id : null,
});

@Controller('devices/:id')
@UseGuards(AuthGuard)
export class DeviceDataController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  private async own(id: string, userId: string) {
    if (!(await this.db.device.findFirst({ where: { id, userId, revokedAt: null }, select: { id: true } })))
      throw new NotFoundException('Device not found');
  }

  @Get('usage') async usage(@Param('id', ParseUUIDPipe) deviceId: string, @Query() query: unknown, @Req() req: Authed) {
    const { from, to, limit, cursor } = parse(usageQuery, query);
    await this.own(deviceId, req.userId);
    await audit(this.db, req, 'data.usage.view', deviceId);
    const rows = await this.db.appUsage.findMany({
      where: { deviceId, usageDate: range(from, to) },
      orderBy: [{ usageDate: 'desc' }, { id: 'desc' }],
      select: { id: true, packageName: true, usageDate: true, timezone: true, foregroundMs: true, lastUsedAt: true, offline: true },
      ...slice(limit, cursor),
    });
    // BigInt is not JSON serializable; daily totals are far below the safe integer limit.
    return page(rows.map((r) => ({ ...r, usageDate: r.usageDate.toISOString().slice(0, 10), foregroundMs: Number(r.foregroundMs) })), limit);
  }

  @Get('locations') async locations(@Param('id', ParseUUIDPipe) deviceId: string, @Query() query: unknown, @Req() req: Authed) {
    const { from, to, limit, cursor } = parse(timeQuery, query);
    await this.own(deviceId, req.userId);
    await audit(this.db, req, 'data.locations.view', deviceId);
    const rows = await this.db.location.findMany({
      where: { deviceId, recordedAt: range(from, to) },
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, latitude: true, longitude: true, accuracyM: true, recordedAt: true, offline: true },
      ...slice(limit, cursor),
    });
    return page(rows, limit);
  }

  @Get('events') async events(@Param('id', ParseUUIDPipe) deviceId: string, @Query() query: unknown, @Req() req: Authed) {
    const { from, to, limit, cursor } = parse(timeQuery, query);
    await this.own(deviceId, req.userId);
    await audit(this.db, req, 'data.events.view', deviceId);
    const rows = await this.db.activityEvent.findMany({
      where: { deviceId, occurredAt: range(from, to) },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      select: { id: true, type: true, payload: true, occurredAt: true, offline: true },
      ...slice(limit, cursor),
    });
    return page(rows, limit);
  }
}
