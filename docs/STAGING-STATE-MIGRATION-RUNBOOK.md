# DeviceScope — راهنمای مهاجرت آزمایشی state به PostgreSQL

## وضعیت و محدوده

این runbook فقط برای **staging** است. API عملیاتی فعلی همچنان از Durable Object استفاده می‌کند. هیچ cutover، deploy یا تغییر Production در این فرایند خودکار نیست.

## داده‌های حساس

Snapshot شامل شناسه حساب‌ها، نام کاربری، salt و هش رمز عبور، هش نشست‌ها و توکن دستگاه، کدهای جفت‌سازی هش‌شده، سوابق فعالیت و مکان، سفارش‌ها و تیکت‌های پشتیبانی است. فایل را مانند نسخه پشتیبان محرمانه نگهداری کنید:
- فایل را در مخزن Git قرار ندهید؛ الگوی `*.worker-state.json` در `.gitignore` قرار دارد.
- فقط از محیط امن و رمزگذاری‌شده برای نگهداری یا انتقال استفاده کنید.
- Snapshot را در پیام، ایمیل عمومی یا ابزارهای اشتراک‌گذاری عمومی نفرستید.
- پس از پایان دوره بازبینی، فایل را طبق سیاست نگهداری امن حذف کنید.

## ۱. تهیه Snapshot در staging

1. از خالی بودن دیتابیس staging مطمئن شوید.
2. مطمئن شوید متغیر `ENVIRONMENT=staging` روی Worker staging تنظیم است؛ کد endpoint در محیطی غیر از staging حتی با داشتن توکن نیز export را رد می‌کند.
3. فقط در Worker staging، متغیر `ENABLE_STATE_EXPORT=true` را موقتاً فعال کنید.
4. مطمئن شوید `ADMIN_API_TOKEN` به‌صورت Worker secret تنظیم شده است.
5. از محیط مدیریتی امن، درخواست زیر را اجرا کنید:

```bash
umask 077
curl --fail --silent --show-error \
  -H "x-admin-token: $ADMIN_API_TOKEN" \
  "$DEVICESCOPE_API/api/v1/admin/export-state" \
  -o devicescope.worker-state.json
sha256sum devicescope.worker-state.json
```

Endpoint:
- در حالت پیش‌فرض غیرفعال است.
- بدون توکن مدیر پاسخ نمی‌دهد.
- اگر عملیات بازیابی حساب در state باقی مانده باشد، با پاسخ 409 متوقف می‌شود تا کد بازیابی خام وارد snapshot نشود.
- Snapshot بزرگ‌تر از ۵ MiB را رد می‌کند.
- فقط وقتی `ENVIRONMENT=staging` باشد و از Worker staging استفاده شود.

بلافاصله پس از دریافت فایل، `ENABLE_STATE_EXPORT` را غیرفعال کنید. هیچ exportای از Production در این مرحله انجام ندهید.

## ۲. آماده‌سازی دیتابیس staging

با PostgreSQL خالی و متغیر `DATABASE_URL` معتبر:

```bash
cd backend
npm ci
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
```

Migration جدید ساختار حساب Worker، نشست‌ها، pairing، دستگاه، سفارش، لایسنس، تیکت و محدودیت نرخ را با مدل Prisma هماهنگ می‌کند. ردیف‌های قدیمی email-only در دیتابیس‌های قبلی به نام کاربری legacy منتقل و با `password_reset_required=true` علامت‌گذاری می‌شوند؛ آن‌ها نباید بدون فرایند بازیابی امن اجازه ورود بگیرند.

## ۳. Dry-run و واردسازی

ابتدا فقط گزارش و checksum را بررسی کنید:

```bash
npm run db:import-worker-state -- /secure/path/devicescope.worker-state.json
```

اگر تعداد رکوردها و ارجاعات درست بود، واردسازی را صریحاً اجرا کنید:

```bash
npm run db:import-worker-state -- /secure/path/devicescope.worker-state.json --apply
npm run db:verify-import
```

ویژگی‌های محافظتی importer:
- فقط فرمت `devicescope-worker-state-v1` را می‌پذیرد.
- شناسه‌ها، هش‌ها و ارجاعات بین حساب، دستگاه، سفارش و لایسنس را بررسی می‌کند.
- فقط روی دیتابیس خالی کار می‌کند.
- عملیات نوشتن را در یک تراکنش Serializable انجام می‌دهد؛ شکست باعث rollback کامل می‌شود.
- اگر عملیات بازیابی حساب در snapshot وجود داشته باشد، متوقف می‌شود؛ کد بازیابی خام در PostgreSQL کپی نمی‌شود.
- مجوزهای runtime اندروید در snapshot موجود نیستند؛ بنابراین permissionهای OS و تنظیمات مؤثر جمع‌آوری هنگام import خاموش می‌مانند.
- سوابق sync قدیمی به‌صورت JSON حفظ می‌شوند؛ شناسه batch ساختگی تولید نمی‌شود.
- اجرای اسکریپت با `NODE_ENV=production` ممنوع است.

## ۴. فعال‌سازی اتصال آزمایشی Hyperdrive

پس از migration و واردسازی موفق، فقط در Worker staging شناسه واقعی Hyperdrive را در `wrangler.jsonc` قرار دهید. شناسه باید از حساب Cloudflare مالک پروژه ساخته شود؛ مقدار نمونه یا شناسه ساختگی وارد نکنید:

```jsonc
{
  "compatibility_flags": ["nodejs_compat"],
  "hyperdrive": [
    { "binding": "HYPERDRIVE", "id": "YOUR_REAL_HYPERDRIVE_CONFIG_ID" }
  ]
}
```

Worker از `pg` نسخه 8.16.3 یا بالاتر استفاده می‌کند. وقتی binding وجود داشته باشد، PostgreSQL snapshot منبع state API می‌شود و Durable Object فقط درخواست‌ها را به‌ترتیب هماهنگ می‌کند. اگر ردیف snapshot وجود نداشته باشد یا checksum آن ناسازگار باشد، API با 503 متوقف می‌شود و به state خالی یا نسخه قدیمی برنمی‌گردد.

**محدودیت معماری این مرحله:** مسیر احراز هویت و state سازگاری هنوز از `worker_state_snapshots` استفاده می‌کند. با این حال، فهرست دستگاه‌های حساب در `GET /api/v1/devices` هنگام فعال بودن Hyperdrive از جدول نرمال‌شده `devices` خوانده می‌شود و query با `user_id` مالک محدود است. سایر endpointها (از جمله جفت‌سازی، لغو دستگاه، رضایت و همگام‌سازی رویدادها) هنوز از JSON snapshot استفاده می‌کنند. repositoryهای خواندن/نوشتن نرمال‌شده برای این مسیرها باید مرحله‌ای اضافه و جداگانه آزموده شوند.

## ۵. تطبیق و تأیید

پیش از هر تصمیم معماری:
- checksum فایل اصلی را با گزارش dry-run و نسخه ذخیره‌شده تطبیق دهید.
- تعداد حساب‌ها، نشست‌ها، دستگاه‌ها، سفارش‌ها، لایسنس‌ها، تیکت‌ها و رویدادهای مکانی/فعالیت را مقایسه کنید.
- چند حساب و دستگاه را با نمونه‌گیری کنترل‌شده بررسی کنید.
- اطمینان حاصل کنید هیچ permission اندرویدی ناخواسته فعال نشده است.
- صحت بازیابی حساب، ابطال نشست و توکن دستگاه را در محیط staging بررسی کنید.
- backup/restore دیتابیس را مستقل آزمایش کنید.

## ۶. Rollback و cutover

این importer هیچ تغییری در Durable Object مبدأ ایجاد نمی‌کند. اگر هر بررسی ناموفق بود:
1. API را روی Durable Object فعلی نگه دارید.
2. staging را از snapshot و در صورت نیاز از نو بسازید.
3. خطا را رفع و dry-run را تکرار کنید.
4. تا پایان بررسی مستقل، داده مبدأ را حذف یا تغییر ندهید.

این runbook به‌تنهایی cutover انجام نمی‌دهد. کد مسیر Hyperdrive آماده است، اما تا زمانی که شناسه واقعی Hyperdrive حساب مالک در پیکربندی staging قرار نگیرد و اتصال آزمایش نشود، Worker همچنان از Durable Object به‌عنوان منبع state استفاده می‌کند. پیاده‌سازی repositoryهای نرمال‌شده، مقایسه خواندن/نوشتن، مانیتورینگ و تأیید جداگانه مالک پیش از هر انتقال ترافیک لازم است.
