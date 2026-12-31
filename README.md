# DeviceScope

سامانه مدیریت شفاف و رضایت‌محور دستگاه‌های اندرویدی، شامل پنل وب، API لبه‌ای Cloudflare، عامل Android و زیرساخت PostgreSQL/Prisma.

## ساختار مخزن

- `web/`: پنل وب فارسی
- `cloudflare/safefam-api/`: API و منطق دستگاه/حساب روی Cloudflare Worker و Durable Objects
- `cloudflare/user-manager/`: سرویس مستقل مدیریت کدهای بازیابی
- `android/`: عامل اندروید و همگام‌سازی مجاز
- `backend/prisma/`: مدل داده و migrationهای PostgreSQL
- `backend/src/services/`: سرویس‌های دسترسی دستگاه و سیاست رضایت
- `docs/`: قرارداد API، نقشه معماری و گزارش وضعیت تکمیل

## توسعه محلی

پیش‌نیازها: Node.js 22، Docker و Docker Compose v2.

```bash
docker compose -f deploy/docker-compose.dev.yml up -d --wait
cd backend
cp .env.example .env
npm install
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npm run db:seed
npm run db:verify
npm run typecheck
```

آزمون‌های Worker:

```bash
cd cloudflare/safefam-api
npm install
npm test
```

آزمون یکپارچه فاز دیتابیس:

```bash
bash scripts/verify-phase2.sh
```


### واردسازی امن state فعلی Worker به PostgreSQL آزمایشی

ابتدا فقط در محیط staging، متغیر `ENABLE_STATE_EXPORT=true` را موقتاً فعال کنید و `ADMIN_API_TOKEN` را به‌عنوان Worker secret تنظیم داشته باشید. سپس از یک محیط امن درخواست زیر را بزنید (توکن را در مرورگر یا مخزن قرار ندهید):

```bash
curl --fail --silent --show-error \
  -H "x-admin-token: $ADMIN_API_TOKEN" \
  "$DEVICESCOPE_API/api/v1/admin/export-state" \
  -o devicescope.worker-state.json
```

بعد از دریافت و بررسی فایل، فوراً export را با غیرفعال کردن متغیر `ENABLE_STATE_EXPORT` ببندید. endpoint فقط با هر دو شرط فعال‌سازی و توکن مدیر کار می‌کند، عملیات بازیابی حسابِ در حال نگهداری را رد می‌کند و snapshot بزرگ‌تر از ۵ MiB را نمی‌پذیرد.

پس از تهیه snapshot امن از Durable Object و اطمینان از خالی بودن دیتابیس staging:

```bash
cd backend
npm run db:import-worker-state -- /path/to/devicescope.worker-state.json
npm run db:import-worker-state -- /path/to/devicescope.worker-state.json --apply
```

اجرای اول فقط dry-run و checksum/count گزارش می‌کند. اجرای دوم فقط با `--apply`، در تراکنش و روی دیتابیس خالی انجام می‌شود. اسکریپت در محیط production اجرا نمی‌شود و اگر عملیات بازیابی حساب هنوز فعال باشد، import را متوقف می‌کند. snapshot حاوی داده خصوصی است؛ فایل آن در Git نادیده گرفته شده و باید خارج از مخزن، رمزگذاری و با دسترسی محدود نگهداری شود. این ابزار به‌تنهایی cutover انجام نمی‌دهد و API همچنان از Durable Object استفاده می‌کند.

راهنمای مرحله‌به‌مرحله export، واردسازی staging، کنترل checksum و rollback در [runbook مهاجرت امن](docs/STAGING-STATE-MIGRATION-RUNBOOK.md) آمده است.

## معماری و وضعیت فعلی

نقشه اجرایی و تصمیم‌های معماری در [برنامه معماری یکپارچه](docs/EXECUTION-PLAN-UNIFIED-ARCHITECTURE.md) آمده است. قرارداد API موجود در [خط مبنای API](docs/API-CLIENT-CONTRACT-BASELINE.md) ثبت شده است.

**توجه:** API فعال هنوز state اصلی را در Durable Object مرکزی نگه می‌دارد. PostgreSQL/Prisma در CI و سرویس‌های بک‌اند آزمایش شده‌اند، اما اتصال Worker به PostgreSQL عملیاتی و مهاجرت داده هنوز انجام نشده است. جزئیات دقیق قابلیت‌های تکمیل‌شده و موانع باقی‌مانده در [گزارش تکمیل بخش‌های غیر از APK](docs/NON_APK_COMPLETION_STATUS.md) ثبت شده است.

## امنیت و حریم خصوصی

- جمع‌آوری اطلاعات فقط با رضایت روشن صاحب دستگاه و مجوزهای Android انجام می‌شود.
- رضایت لغوشده نباید با رضایت مجدد، داده‌های قدیمی را معتبر کند.
- هیچ قابلیت مخفیانه، keylogging، استخراج محتوای پیام خصوصی یا دور زدن کنترل‌های Android در دامنه پروژه نیست.
- Secrets و تنظیمات Production در مخزن ذخیره نمی‌شوند.

## شاخه توسعه

کارهای فعلی روی شاخه `work/devicescope-unified-backend-redesign` انجام می‌شوند. تا زمان تأیید صریح مالک پروژه، Merge به `main`، Deploy، تغییر Secrets و مهاجرت داده‌های عملیاتی انجام نمی‌شود.
