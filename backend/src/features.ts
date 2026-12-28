import { Body, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { AuthGuard, Authed } from './auth';
import { audit } from './audit';
import { parse } from './common';
import { DeviceGuard } from './device';
import { grantedAt } from './consent-time';
import { lockDevice } from './lock';
import { featureRecordBatch, timeQuery } from './schemas';
import { hasFeatureEntitlement } from './licensing';

type FeatureKey = 'location' | 'screen' | 'microphone' | 'camera' | 'files' | 'gallery' | 'sms' | 'callLog' | 'contacts' | 'deviceInfo' | 'appInventory' | 'notifications' | 'activity' | 'deviceManagement';
type DeviceRequest = Request & { deviceId: string };
const catalog: { key: FeatureKey; title: string; setting: string; access: string; ownerAction: string; policy: string }[] = [
  { key: 'location', title: 'موقعیت مکانی', setting: 'locationEnabled', access: 'runtime-permission', ownerAction: 'اجازه موقعیت و شروع قابل مشاهده', policy: 'دسترسی پس‌زمینه تابع محدودیت‌های Android است.' },
  { key: 'screen', title: 'اشتراک‌گذاری صفحه', setting: 'screenEnabled', access: 'media-projection', ownerAction: 'تأیید هر نشست از پنجره رسمی Android', policy: 'بدون ضبط یا اشتراک‌گذاری پنهانی؛ نشست قابل توقف است.' },
  { key: 'microphone', title: 'میکروفن', setting: 'microphoneEnabled', access: 'runtime-permission-and-foreground-service', ownerAction: 'شروع ضبط با اقدام مستقیم و اعلان آشکار', policy: 'فعال‌سازی از راه دور یا ضبط پس‌زمینه پنهان ممنوع است.' },
  { key: 'camera', title: 'دوربین', setting: 'cameraEnabled', access: 'runtime-permission-and-foreground-service', ownerAction: 'بازکردن دوربین با اقدام مستقیم کاربر', policy: 'عکس/ویدئو فقط پس از تأیید صریح کاربر به اشتراک گذاشته می‌شود.' },
  { key: 'files', title: 'فایل‌ها', setting: 'filesEnabled', access: 'storage-access-framework', ownerAction: 'انتخاب فایل یا پوشه در انتخابگر سیستمی', policy: 'دسترسی فقط به فایل‌های انتخاب‌شده.' },
  { key: 'gallery', title: 'گالری', setting: 'galleryEnabled', access: 'android-photo-picker', ownerAction: 'انتخاب تصاویر در Photo Picker', policy: 'بدون اسکن پنهانی کل گالری.' },
  { key: 'sms', title: 'پیامک‌ها', setting: 'smsEnabled', access: 'restricted-role-or-user-export', ownerAction: 'انتخاب و خروجی‌گرفتن توسط صاحب دستگاه', policy: 'مجوز SMS محدود است؛ دور زدن Google Play یا نقش پیش‌فرض ممنوع.' },
  { key: 'callLog', title: 'گزارش تماس', setting: 'callLogEnabled', access: 'restricted-role-or-user-export', ownerAction: 'مجوز/نقش واجد شرایط یا خروجی انتخابی کاربر', policy: 'دسترسی Call Log تابع سیاست Android و Google Play است.' },
  { key: 'contacts', title: 'مخاطبین', setting: 'contactsEnabled', access: 'runtime-permission', ownerAction: 'مجوز صریح و انتخاب مخاطبین', policy: 'فقط داده مجاز و انتخاب‌شده؛ امکان لغو فوری.' },
  { key: 'deviceInfo', title: 'اطلاعات دستگاه', setting: 'deviceInfoEnabled', access: 'platform-api', ownerAction: 'فعال‌سازی در تنظیمات دستگاه', policy: 'فقط مشخصات غیرحساس و حداقل داده لازم.' },
  { key: 'appInventory', title: 'برنامه‌های نصب‌شده', setting: 'appInventoryEnabled', access: 'usage-access-or-scoped-queries', ownerAction: 'اعطای Usage Access یا مشاهده فهرست محدود', policy: 'از QUERY_ALL_PACKAGES بدون توجیه واجد شرایط استفاده نمی‌شود.' },
  { key: 'notifications', title: 'اعلان‌ها', setting: 'notificationsEnabled', access: 'notification-listener-special-access', ownerAction: 'فعال‌سازی دستی Notification Access در تنظیمات Android', policy: 'قابل مشاهده، قابل لغو و با حداقل‌سازی محتوای حساس اعلان.' },
  { key: 'activity', title: 'رویدادهای فعالیت', setting: 'activityEnabled', access: 'platform-events', ownerAction: 'رضایت جداگانه و وضعیت پایش آشکار', policy: 'فقط رویدادهای محدود و تعریف‌شده.' },
  { key: 'deviceManagement', title: 'مدیریت دستگاه', setting: 'deviceManagementEnabled', access: 'owner-mediated-controls', ownerAction: 'هر اقدام مدیریتی با تأیید صاحب دستگاه', policy: 'قابلیت‌های Device Owner فقط در استقرار مجاز؛ بدون قفل/پاک‌سازی مخفیانه.' },
];

@Controller('features')
export class FeatureCatalogController {
  @Get('catalog') list() { return catalog; }
}

@Controller('agent/features')
@UseGuards(DeviceGuard)
export class AgentFeatureController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}

  @Get()
  async status(@Req() req: DeviceRequest) {
    const device = await this.db.device.findUniqueOrThrow({ where: { id: req.deviceId }, select: { userId: true } });
    const settings = await this.db.userSettings.upsert({ where: { deviceId: req.deviceId }, update: {}, create: { deviceId: req.deviceId } });
    return Promise.all(catalog.map(async (f) => {
      const licensed = await hasFeatureEntitlement(this.db, device.userId, f.key);
      return { ...f, licensed, enabled: licensed && Boolean((settings as unknown as Record<string, unknown>)[f.setting]) };
    }));
  }

  // This endpoint accepts metadata only. Media bytes, message bodies, contact details and file contents
  // must never be uploaded through this generic telemetry channel.
  @Post('records')
  async ingest(@Body() body: unknown, @Req() req: DeviceRequest) {
    const { records } = parse(featureRecordBatch, body);
    return this.db.$transaction(async (tx) => {
      await lockDevice(tx, req.deviceId);
      const device = await tx.device.findUnique({ where: { id: req.deviceId } });
      if (!device || device.revokedAt || device.tokenRevokedAt) throw new ForbiddenException('Device is revoked');
      if (device.demo) throw new ForbiddenException('Feature records are unavailable in demo mode');
      const settings = await tx.userSettings.findUnique({ where: { deviceId: req.deviceId } });
      const features = [...new Set(records.map((r) => r.feature))];
      const licensed = new Set<string>();
      for (const feature of features) if (await hasFeatureEntitlement(tx, device.userId, feature)) licensed.add(feature);
      const history = await tx.consentRecord.findMany({ where: { deviceId: req.deviceId, feature: { in: features } }, orderBy: { decidedAt: 'asc' } });
      const accepted = records.filter((r) => {
        const f = catalog.find((x) => x.key === r.feature)!;
        return licensed.has(r.feature) && Boolean((settings as unknown as Record<string, unknown> | null)?.[f.setting]) &&
          grantedAt(history.filter((h) => h.feature === r.feature), Date.parse(r.occurredAt));
      });
      const saved = await tx.deviceFeatureRecord.createMany({
        data: accepted.map((r) => ({ deviceId: req.deviceId, clientEventId: r.clientEventId, feature: r.feature, occurredAt: new Date(r.occurredAt), offline: r.offline ?? false, metadata: r.metadata as Prisma.InputJsonValue })),
        skipDuplicates: true,
      });
      return { accepted: saved.count, rejected: records.length - accepted.length, duplicates: accepted.length - saved.count };
    });
  }
}

@Controller('devices/:id/feature-records')
@UseGuards(AuthGuard)
export class DeviceFeatureDataController {
  constructor(@Inject(PrismaClient) private db: PrismaClient) {}
  @Get()
  async list(@Param('id', ParseUUIDPipe) deviceId: string, @Query() query: unknown, @Req() req: Authed) {
    const { from, to, limit = 50, cursor } = parse(timeQuery, query);
    if (!(await this.db.device.findFirst({ where: { id: deviceId, userId: req.userId, revokedAt: null }, select: { id: true } })))
      throw new NotFoundException('Device not found');
    await audit(this.db, req, 'data.feature-records.view', deviceId);
    const rows = await this.db.deviceFeatureRecord.findMany({
      where: { deviceId, ...(from || to ? { occurredAt: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) } } : {}) },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null };
  }
}
