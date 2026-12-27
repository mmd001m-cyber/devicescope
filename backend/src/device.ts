import { Body, CanActivate, ConflictException, Controller, ExecutionContext, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AuthGuard, Authed } from './auth';
import { parse } from './common';
import { RateLimiter } from './limit';
import { grantedAt, grantedForDay, today, validZone } from './consent-time';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const FEATURES = { appUsage: 'appUsageEnabled', location: 'locationEnabled', activity: 'activityEnabled' } as const;
type Feature = keyof typeof FEATURES;
type DeviceReq = Request & { deviceId: string };

const time = z.string().datetime({ offset: true }).refine((v) => {
  const age = Date.now() - Date.parse(v);
  return age > -300_000 && age < 365 * 86_400_000;
});
const id = z.string().uuid();
const event = <T extends string, P extends z.ZodRawShape>(type: T, payload: P) =>
  z.object({ clientEventId: id, occurredAt: time, type: z.literal(type), payload: z.object(payload).strict() }).strict();
const batch = z.object({
  batchId: id,
  usage: z.array(z.object({
    packageName: z.string().regex(/^[A-Za-z][\w.]{1,254}$/),
    date: z.string().date(),
    timezone: z.string().min(1).max(64).refine(validZone),
    foregroundMs: z.number().int().min(0).max(90_000_000),
    lastUsedAt: time.optional(),
  }).strict().refine((u) => validZone(u.timezone) && u.date <= today(u.timezone) && Date.now() - Date.parse(u.date) < 365 * 86_400_000))
    .max(200).optional(),
  locations: z.array(z.object({
    clientEventId: id, recordedAt: time,
    latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
    accuracyM: z.number().min(0).max(100_000).optional(),
  }).strict()).max(200).optional(),
  events: z.array(z.discriminatedUnion('type', [
    event('boot', {}), event('screen_on', {}), event('screen_off', {}),
    event('permission_changed', { permission: z.enum(['usage', 'location']), granted: z.boolean() }),
  ])).max(200).optional(),
}).strict();
const consent = z.object({ feature: z.enum(['appUsage', 'location', 'activity']), granted: z.boolean(), noticeVersion: z.string().min(1).max(20) }).strict();
const pair = z.object({ code: z.string().regex(/^[A-F0-9]{12}$/), name: z.string().trim().min(1).max(60), model: z.string().min(1).max(60), androidVersion: z.string().min(1).max(20) }).strict();
// The web panel may only switch features off; switching on happens on the phone.
const webSettings = z.object({
  appUsageEnabled: z.literal(false), locationEnabled: z.literal(false), activityEnabled: z.literal(false),
  syncPaused: z.boolean(), syncIntervalMin: z.number().int().min(60).max(1440), retentionDays: z.number().int().min(1).max(365),
}).partial().strict();

@Injectable()
export class DeviceGuard implements CanActivate {
  private limiter = new RateLimiter();
  constructor(private db: PrismaClient) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<DeviceReq>();
    const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const d = token ? await this.db.device.findUnique({ where: { tokenHash: sha(token) } }) : null;
    if (!d || d.revokedAt || d.tokenRevokedAt) throw new UnauthorizedException();
    this.limiter.hit(d.id, 120);
    await this.db.device.updateMany({ where: { id: d.id }, data: { lastSeenAt: new Date() } });
    req.deviceId = d.id;
    return true;
  }
}

@Controller()
export class PairingController {
  private limiter = new RateLimiter();
  constructor(private db: PrismaClient) {}

  @Post('devices/pairing-code') @UseGuards(AuthGuard)
  async code(@Req() req: Authed) {
    const code = randomBytes(6).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    await this.db.$transaction([
      this.db.pairingCode.deleteMany({ where: { userId: req.userId } }),
      this.db.pairingCode.create({ data: { codeHash: sha(code), userId: req.userId, expiresAt } }),
    ]);
    return { code, expiresAt };
  }

  @Post('pairing')
  async pair(@Body() body: unknown, @Req() req: Request) {
    this.limiter.hit(`pair:${req.ip}`, 10);
    const { code, ...info } = parse(pair, body);
    const token = randomBytes(32).toString('hex');
    return this.db.$transaction(async (tx) => {
      const codeHash = sha(code);
      const { count } = await tx.pairingCode.updateMany({ where: { codeHash, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (!count) throw new UnauthorizedException('Invalid or expired code');
      const { userId } = await tx.pairingCode.findUniqueOrThrow({ where: { codeHash } });
      const d = await tx.device.create({ data: { ...info, userId, tokenHash: sha(token), settings: { create: {} } } });
      await tx.auditLog.create({ data: { userId, deviceId: d.id, action: 'device.pair' } });
      return { deviceId: d.id, token };
    });
  }

  @Post('devices/:id/revoke-token') @HttpCode(200) @UseGuards(AuthGuard)
  async revoke(@Param('id', ParseUUIDPipe) deviceId: string, @Req() req: Authed) {
    await this.db.$transaction(async (tx) => {
      const { count } = await tx.device.updateMany({ where: { id: deviceId, userId: req.userId, revokedAt: null }, data: { tokenRevokedAt: new Date() } });
      if (!count) throw new NotFoundException('Device not found');
      await tx.auditLog.create({ data: { userId: req.userId, deviceId, action: 'device.revoke-token' } });
    });
  }
}

@Controller('devices/:id')
@UseGuards(AuthGuard)
export class DeviceSettingsController {
  constructor(private db: PrismaClient) {}
  private async own(deviceId: string, userId: string) {
    const d = await this.db.device.findFirst({ where: { id: deviceId, userId, revokedAt: null } });
    if (!d) throw new NotFoundException('Device not found');
    return d;
  }
  @Get('settings') async get(@Param('id', ParseUUIDPipe) deviceId: string, @Req() req: Authed) {
    await this.own(deviceId, req.userId);
    return this.db.userSettings.upsert({ where: { deviceId }, update: {}, create: { deviceId } });
  }
  @Patch('settings') async patch(@Param('id', ParseUUIDPipe) deviceId: string, @Body() body: unknown, @Req() req: Authed) {
    const data = parse(webSettings, body);
    await this.own(deviceId, req.userId);
    const off = (Object.keys(FEATURES) as Feature[]).filter((f) => data[FEATURES[f]] === false);
    const [settings] = await this.db.$transaction([
      this.db.userSettings.upsert({ where: { deviceId }, update: data, create: { deviceId, ...data } }),
      this.db.consentRecord.createMany({ data: off.map((feature) => ({ deviceId, feature, granted: false, noticeVersion: 'web-revoke', decidedAt: new Date() })) }),
    ]);
    return settings;
  }
  @Get('sync-status') async status(@Param('id', ParseUUIDPipe) deviceId: string, @Req() req: Authed) {
    const { lastSyncAt, lastSeenAt, tokenRevokedAt } = await this.own(deviceId, req.userId);
    const recent = await this.db.syncLog.findMany({ where: { deviceId }, orderBy: { startedAt: 'desc' }, take: 20 });
    return { lastSyncAt, lastSeenAt, tokenRevokedAt, recent };
  }
}

@Controller('agent')
@UseGuards(DeviceGuard)
export class AgentController {
  constructor(private db: PrismaClient) {}

  @Get('settings') settings(@Req() req: DeviceReq) {
    return this.db.userSettings.upsert({ where: { deviceId: req.deviceId }, update: {}, create: { deviceId: req.deviceId } });
  }

  @Post('consent') @HttpCode(200)
  async consent(@Body() body: unknown, @Req() req: DeviceReq) {
    const { feature, granted, noticeVersion } = parse(consent, body);
    const { deviceId } = req;
    const data = { [FEATURES[feature]]: granted };
    await this.db.$transaction([
      this.db.userSettings.upsert({ where: { deviceId }, update: data, create: { deviceId, ...data } }),
      this.db.consentRecord.create({ data: { deviceId, feature, granted, noticeVersion, decidedAt: new Date() } }),
    ]);
  }

  @Post('sync') @HttpCode(200)
  async sync(@Body() body: unknown, @Req() req: DeviceReq) {
    const { batchId, usage = [], locations = [], events = [] } = parse(batch, body);
    const { deviceId } = req;
    const startedAt = new Date();
    const key = { deviceId_batchId: { deviceId, batchId } };
    const previous = () => this.db.syncLog.findUnique({ where: key });
    const replay = (l: { accepted: number; duplicates: number; rejected: number }) =>
      ({ accepted: l.accepted, duplicates: l.duplicates, rejected: l.rejected, replayed: true });
    const seen = await previous();
    if (seen) return replay(seen);
    try {
      return await this.db.$transaction(async (tx) => {
        const s = await tx.userSettings.findUnique({ where: { deviceId } });
        if (s?.syncPaused) throw new ConflictException('Sync is paused');
        let accepted = 0, duplicates = 0, rejected = 0;
        const records = await tx.consentRecord.findMany({ where: { deviceId }, orderBy: { decidedAt: 'asc' } });
        const history = (f: Feature) => records.filter((r) => r.feature === f);

        const usageHistory = history('appUsage');
        for (const u of usage) {
          if (!s?.appUsageEnabled || !grantedForDay(usageHistory, u.date, u.timezone)) { rejected++; continue; }
          const where = { deviceId, packageName: u.packageName, usageDate: new Date(u.date) };
          const values = { timezone: u.timezone, foregroundMs: u.foregroundMs, lastUsedAt: u.lastUsedAt };
          // One row per device, app and day holding the largest daily total seen.
          let { count } = await tx.appUsage.createMany({ data: [{ ...where, ...values }], skipDuplicates: true });
          if (!count) ({ count } = await tx.appUsage.updateMany({ where: { ...where, foregroundMs: { lt: u.foregroundMs } }, data: values }));
          if (count) accepted++; else duplicates++;
        }

        const locationHistory = history('location');
        const places = s?.locationEnabled ? locations.filter((l) => grantedAt(locationHistory, Date.parse(l.recordedAt))) : [];
        const savedPlaces = await tx.location.createMany({ data: places.map((l) => ({ ...l, deviceId })), skipDuplicates: true });

        const activityHistory = history('activity');
        const allowed = s?.activityEnabled ? events.filter((e) => grantedAt(activityHistory, Date.parse(e.occurredAt))) : [];
        const savedEvents = await tx.activityEvent.createMany({
          data: allowed.map((e) => ({ deviceId, clientEventId: e.clientEventId, type: e.type, occurredAt: e.occurredAt, payload: e.payload as Prisma.InputJsonValue })),
          skipDuplicates: true,
        });
        accepted += savedPlaces.count + savedEvents.count;
        duplicates += places.length - savedPlaces.count + allowed.length - savedEvents.count;
        rejected += locations.length - places.length + events.length - allowed.length;
        const finishedAt = new Date();
        await tx.syncLog.create({ data: { deviceId, batchId, status: rejected ? 'partial' : 'success', accepted, duplicates, rejected, startedAt, finishedAt } });
        await tx.device.update({ where: { id: deviceId }, data: { lastSyncAt: finishedAt } });
        return { accepted, duplicates, rejected, replayed: false };
      });
    } catch (e) {
      // A concurrent retry of the same batch won the unique key.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const won = await previous();
        if (won) return replay(won);
      }
      throw e;
    }
  }
}
