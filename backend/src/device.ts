import { Inject, Body, CanActivate, ConflictException, Controller, ForbiddenException, ExecutionContext, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { consent, envelope, pair, pairingRequest, sosTest, splitBatch, webSettings } from './schemas';
import { audit } from './audit';
import { DEMO_MS, DEMO_UPLOAD_GRACE_MS, inDemoWindow } from './demo';
import { AuthGuard, Authed } from './auth';
import { parse } from './common';
import { RateLimiter } from './limit';
import { grantedAt, grantedForDay } from './consent-time';
import { lockDevice } from './lock';
import { purgeAfterRevoke } from './revoke';
import { hasFeatureEntitlement } from './licensing';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const FEATURES = { appUsage: 'appUsageEnabled', location: 'locationEnabled', activity: 'activityEnabled', screen: 'screenEnabled', microphone: 'microphoneEnabled', camera: 'cameraEnabled', files: 'filesEnabled', gallery: 'galleryEnabled', sms: 'smsEnabled', callLog: 'callLogEnabled', contacts: 'contactsEnabled', deviceInfo: 'deviceInfoEnabled', appInventory: 'appInventoryEnabled', notifications: 'notificationsEnabled', deviceManagement: 'deviceManagementEnabled' } as const;
type Feature = keyof typeof FEATURES;
type DeviceReq = Request & { deviceId: string };

@Injectable()
export class DeviceGuard implements CanActivate {
  private limiter = new RateLimiter();
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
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
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  @Post('devices/pairing-code') @UseGuards(AuthGuard)
  async code(@Body() body: unknown, @Req() req: Authed) {
    const { demo = false } = parse(pairingRequest, body ?? {});
    if (demo && (await this.db.user.findUnique({ where: { id: req.userId } }))?.demoUsedAt)
      throw new ConflictException('Demo already used');
    const code = randomBytes(6).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    await this.db.$transaction([
      this.db.pairingCode.deleteMany({ where: { userId: req.userId } }),
      this.db.pairingCode.create({ data: { codeHash: sha(code), userId: req.userId, expiresAt, demo } }),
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
      const { userId, demo } = await tx.pairingCode.findUniqueOrThrow({ where: { codeHash } });
      if (demo) {
        // One demo per account; the conditional update settles concurrent pairings.
        const used = await tx.user.updateMany({ where: { id: userId, demoUsedAt: null }, data: { demoUsedAt: new Date() } });
        if (!used.count) throw new ConflictException('Demo already used');
      }
      const d = await tx.device.create({ data: { ...info, demo, userId, tokenHash: sha(token), settings: { create: {} } } });
      await tx.auditLog.create({ data: { userId, deviceId: d.id, action: 'device.pair' } });
      const { username: owner } = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      return { deviceId: d.id, token, demo, owner };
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


@Controller('devices')
@UseGuards(AuthGuard)
export class DeviceListController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  // Only the authenticated owner can see devices paired to their account.
  @Get()
  async list(@Req() req: Authed) {
    const devices = await this.db.device.findMany({
      where: { userId: req.userId },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true, name: true, model: true, androidVersion: true,
        lastSeenAt: true, lastSyncAt: true, revokedAt: true,
        tokenRevokedAt: true, demo: true, demoEndsAt: true,
        settings: true,
      },
    });
    return devices.map((d) => ({
      ...d,
      connectionStatus: d.revokedAt || d.tokenRevokedAt ? 'revoked'
        : d.lastSeenAt && Date.now() - d.lastSeenAt.getTime() < 5 * 60_000 ? 'online'
        : d.lastSeenAt ? 'offline' : 'never_seen',
    }));
  }

  @Get(':id/permissions')
  async permissions(@Param('id', ParseUUIDPipe) deviceId: string, @Req() req: Authed) {
    const device = await this.db.device.findFirst({
      where: { id: deviceId, userId: req.userId },
      select: { id: true, settings: true, consents: { orderBy: { decidedAt: 'desc' } } },
    });
    if (!device) throw new NotFoundException('Device not found');
    const latest = new Map<string, (typeof device.consents)[number]>();
    for (const consent of device.consents) if (!latest.has(consent.feature)) latest.set(consent.feature, consent);
    return {
      settings: device.settings,
      permissions: [...latest.values()].map(({ feature, granted, noticeVersion, decidedAt }) =>
        ({ feature, granted, noticeVersion, decidedAt })),
    };
  }
}

@Controller('devices/:id')
@UseGuards(AuthGuard)
export class DeviceSettingsController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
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
    return this.db.$transaction(async (tx) => {
      await lockDevice(tx, deviceId);
      const settings = await tx.userSettings.upsert({ where: { deviceId }, update: data, create: { deviceId, ...data } });
      await tx.consentRecord.createMany({ data: off.map((feature) => ({ deviceId, feature, granted: false, noticeVersion: 'web-revoke', decidedAt: new Date() })) });
      await audit(tx, req, 'device.settings', deviceId, data);
      return settings;
    });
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
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  @Get('settings') async settings(@Req() req: DeviceReq) {
    const { deviceId } = req;
    const settings = await this.db.userSettings.upsert({ where: { deviceId }, update: {}, create: { deviceId } });
    const { demo, demoEndsAt } = await this.db.device.findUniqueOrThrow({ where: { id: deviceId } });
    return { ...settings, demo, demoEndsAt };
  }

  // A test only: it is recorded for the panel and no message is sent to anyone.
  @Post('sos-test') @HttpCode(200)
  async sos(@Body() body: unknown, @Req() req: DeviceReq) {
    const { clientEventId } = parse(sosTest, body);
    const { deviceId } = req;
    const d = await this.db.device.findUniqueOrThrow({ where: { id: deviceId } });
    const now = new Date();
    if (!d.demo || !inDemoWindow(d.demoEndsAt, now.getTime())) throw new ForbiddenException('No active demo');
    await this.db.activityEvent.createMany({ data: [{ deviceId, clientEventId, type: 'sos_test', occurredAt: now, payload: {} }], skipDuplicates: true });
    return { delivered: false, test: true };
  }

  @Post('consent') @HttpCode(200)
  async consent(@Body() body: unknown, @Req() req: DeviceReq) {
    const { feature, granted, noticeVersion, decidedAt: reported } = parse(consent, body);
    const { deviceId } = req;
    await this.db.$transaction(async (tx) => {
      await lockDevice(tx, deviceId);
      const now = new Date();
      // A switch-off made offline counts from when it happened; a future phone clock is capped.
      const decidedAt = reported ? new Date(Math.min(Date.parse(reported), now.getTime())) : now;
      const record = { deviceId, feature, noticeVersion };
      const device = await tx.device.findUniqueOrThrow({ where: { id: deviceId } });
      if (granted && device.demo) {
        if (feature === 'appUsage') throw new ForbiddenException('Not part of the demo');
        if (device.demoEndsAt && device.demoEndsAt <= now) throw new ForbiddenException('Demo ended');
        // The two minutes start at the first permission, not while the screens are being read.
        if (!device.demoEndsAt) await tx.device.update({ where: { id: deviceId }, data: { demoEndsAt: new Date(now.getTime() + DEMO_MS) } });
      }
      await tx.consentRecord.create({ data: { ...record, granted, decidedAt } });
      if (!granted) {
        // A switch-off always leaves the feature off, even if a later grant arrived before it.
        const latest = await tx.consentRecord.findFirst({ where: { deviceId, feature }, orderBy: { decidedAt: 'desc' } });
        if (latest?.granted) await tx.consentRecord.create({ data: { ...record, granted: false, decidedAt: now } });
      }
      const data = { [FEATURES[feature]]: granted };
      await tx.userSettings.upsert({ where: { deviceId }, update: data, create: { deviceId, ...data } });
      if (reported) await purgeAfterRevoke(tx, deviceId, feature, decidedAt);
    });
  }

  @Post('sync') @HttpCode(200)
  async sync(@Body() body: unknown, @Req() req: DeviceReq) {
    const { batchId, usage, locations, events, invalid } = splitBatch(parse(envelope, body));
    const { deviceId } = req;
    const startedAt = new Date();
    const key = { deviceId_batchId: { deviceId, batchId } };
    const previous = () => this.db.syncLog.findUnique({ where: key });
    const replay = (l: { accepted: number; duplicates: number; rejected: number }) =>
      ({ accepted: l.accepted, duplicates: l.duplicates, rejected: l.rejected, invalid, replayed: true });
    const seen = await previous();
    if (seen) return replay(seen);
    try {
      return await this.db.$transaction(async (tx) => {
        await lockDevice(tx, deviceId);
        // Checked again under the lock: the guard ran before a concurrent revoke may have finished.
        const device = await tx.device.findUnique({ where: { id: deviceId } });
        if (!device || device.revokedAt || device.tokenRevokedAt) throw new UnauthorizedException();
        const s = await tx.userSettings.findUnique({ where: { deviceId } });
        const [usageLicensed, paidLocationLicensed, paidActivityLicensed] = await Promise.all([
          hasFeatureEntitlement(tx, device.userId, 'appUsage'),
          hasFeatureEntitlement(tx, device.userId, 'location'),
          hasFeatureEntitlement(tx, device.userId, 'activity'),
        ]);
        // The time-limited demo grants only its documented location and activity modules.
        // All non-demo devices remain deny-by-default without a paid entitlement.
        const locationLicensed = device.demo || paidLocationLicensed;
        const activityLicensed = device.demo || paidActivityLicensed;
        let accepted = 0, duplicates = 0, rejected = invalid.length;
        const records = await tx.consentRecord.findMany({ where: { deviceId }, orderBy: { decidedAt: 'asc' } });
        const history = (f: Feature) => records.filter((r) => r.feature === f);
        const open = !device.demo || (!!device.demoEndsAt && Date.now() <= device.demoEndsAt.getTime() + DEMO_UPLOAD_GRACE_MS);
        const timely = (ms: number) => !device.demo || (open && inDemoWindow(device.demoEndsAt, ms));

        const usageHistory = history('appUsage');
        for (const u of usage) {
          if (device.demo || !usageLicensed || !s?.appUsageEnabled || !grantedForDay(usageHistory, u.date, u.timezone)) { rejected++; continue; }
          const where = { deviceId, packageName: u.packageName, usageDate: new Date(u.date) };
          const values = { timezone: u.timezone, foregroundMs: u.foregroundMs, lastUsedAt: u.lastUsedAt, offline: u.offline };
          // One row per device, app and day holding the largest daily total seen.
          let { count } = await tx.appUsage.createMany({ data: [{ ...where, ...values }], skipDuplicates: true });
          if (!count) ({ count } = await tx.appUsage.updateMany({ where: { ...where, foregroundMs: { lt: u.foregroundMs } }, data: values }));
          if (count) accepted++; else duplicates++;
        }

        const locationHistory = history('location');
        const places = s?.locationEnabled && locationLicensed ? locations.filter((l) => timely(Date.parse(l.recordedAt)) && grantedAt(locationHistory, Date.parse(l.recordedAt))) : [];
        const savedPlaces = await tx.location.createMany({ data: places.map((l) => ({ ...l, deviceId })), skipDuplicates: true });

        const activityHistory = history('activity');
        const allowed = s?.activityEnabled && activityLicensed ? events.filter((e) => timely(Date.parse(e.occurredAt)) && grantedAt(activityHistory, Date.parse(e.occurredAt))) : [];
        const savedEvents = await tx.activityEvent.createMany({
          data: allowed.map((e) => ({ deviceId, clientEventId: e.clientEventId, type: e.type, occurredAt: e.occurredAt, payload: e.payload as Prisma.InputJsonValue, offline: e.offline })),
          skipDuplicates: true,
        });
        accepted += savedPlaces.count + savedEvents.count;
        duplicates += places.length - savedPlaces.count + allowed.length - savedEvents.count;
        rejected += locations.length - places.length + events.length - allowed.length;
        const finishedAt = new Date();
        await tx.syncLog.create({ data: { deviceId, batchId, status: rejected ? 'partial' : 'success', accepted, duplicates, rejected, startedAt, finishedAt } });
        await tx.device.update({ where: { id: deviceId }, data: { lastSyncAt: finishedAt } });
        return { accepted, duplicates, rejected, invalid, replayed: false };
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
