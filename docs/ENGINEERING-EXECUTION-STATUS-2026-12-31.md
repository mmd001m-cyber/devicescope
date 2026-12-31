# DeviceScope — گزارش جامع مأموریت مهندسی و برنامه اجرای باقیمانده

**تاریخ ثبت:** 2026-12-31  
**مخزن:** `mmd001m-cyber/devicescope` (خصوصی)  
**شاخه هدف:** `work/devicescope-unified-backend-redesign`  
**Roadmap مرجع:** [ROADMAP-MASTER-2026-12-31.md](./ROADMAP-MASTER-2026-12-31.md)  
**Commit مرجع ثبت‌شده در Roadmap:** `28d02a9acc3633582d24c7f4b1027c3728784780`  
**وضعیت این سند:** گزارش عملیاتی وضعیت و برنامه ادامه کار؛ نه گواه تکمیل یا تأیید تست‌هایی که اجرا نشده‌اند.

---

## 1. مأموریت و اختیارات واگذارشده

مالک پروژه از مهندس ارشد توسعه خواسته است مسیر باقی‌مانده DeviceScope از تحلیل تا تحویل، مرحله‌بندی و اجرا شود. دامنه مسئولیت:

1. ممیزی ساختار مخزن، معماری، شاخه‌ها، کدها، قراردادهای API، دیتابیس، Android و CI.
2. تبدیل Roadmap به گام‌های کوچک، قابل‌اندازه‌گیری و قابل‌آزمون.
3. حفظ قابلیت‌های سالم موجود و تکمیل تدریجی بخش‌های ناقص، بدون بازنویسی بی‌دلیل.
4. طراحی و اجرای تغییرات در شاخه کاری، با تست‌های متناسب و ثبت نتایج.
5. تکمیل چرخه دستگاه، احراز هویت، رضایت، داده و همگام‌سازی، پنل وب، Android و زیرساخت staging.
6. بررسی کنترل دسترسی، مالکیت داده، امنیت توکن‌ها، race condition، replay، idempotency و rollback.
7. ثبت تصمیم‌ها، تغییرات، نتایج CI، موانع و گام بعد در Git.
8. گزارش صادقانه و تفکیک‌شده درباره «کد موجود»، «تست اجراشده»، «تست موفق» و «اتصال/deploy واقعی».

### مرز اختیارات و توقف امن

اختیار توسعه و مدیریت شاخه کاری به معنی مجوز انجام عملیات پرریسک در محیط واقعی نیست. بدون تأیید صریح و جداگانه مالک، موارد زیر انجام نمی‌شوند:

- merge به `main` یا شاخه انتشار؛
- deploy یا انتشار عمومی/عملیاتی؛
- تغییر secrets، متغیرهای حساس یا تنظیمات حساب واقعی Cloudflare؛
- ساخت/تغییر Hyperdrive واقعی یا اتصال به دیتابیس عملیاتی؛
- import، cutover یا migration روی Production؛
- حذف داده یا خاموش‌کردن سرویس عملیاتی؛
- امضای release با کلید مالک یا انتشار APK نهایی.

هیچ secret، token، کلید امضا یا داده خصوصی نباید در Git یا پیام گفتگو قرار گیرد. در صورت نبود دسترسی فنی لازم، مقدار حدسی ساخته نمی‌شود و مانع مستند خواهد شد.

---

## 2. دسترسی‌ها و وضعیت محیط‌ها

### 2.1 دسترسی GitHub

بررسی metadata مخزن از طریق اتصال GitHub انجام شد:

| مورد | نتیجه |
|---|---|
| مخزن | `mmd001m-cyber/devicescope` |
| Visibility | Private |
| Default branch | `main` |
| شاخه کاری | `work/devicescope-unified-backend-redesign` |
| مجوز اتصال گزارش‌شده توسط GitHub | `admin=true`, `maintain=true`, `push=true`, `pull=true` |
| امکان خواندن فایل‌ها | تأییدشده |
| امکان نوشتن فایل در شاخه کاری | از طریق GitHub API در دسترس |

این مجوزها مربوط به اتصال GitHub حاضرند و نباید با دسترسی مستقیم به حساب Cloudflare، دیتابیس یا دستگاه Android اشتباه گرفته شوند.

### 2.2 وضعیت محیط‌ها طبق اعلام مالک

مالک اعلام کرده است:

- GitHub Actions: آماده؛
- Cloudflare/PostgreSQL Staging: آماده؛
- دستگاه Android: آماده.

این موارد به‌عنوان وضعیت اعلام‌شده مالک ثبت می‌شوند؛ اما از داخل ابزارهای فعلی، دسترسی مستقیم عملیاتی به داشبورد Cloudflare، PostgreSQL یا دستگاه Android در اختیار نیست. بنابراین آماده‌بودن آن‌ها هنوز با اتصال مستقیم، اجرای migration، تست روی دستگاه یا مشاهده log تأیید نشده است. در صورت فراهم‌شدن workflow یا خروجی قابل‌دسترسی، این وضعیت باید راستی‌آزمایی شود.

### 2.3 محدودیت ابزار اجرایی فعلی

- اتصال GitHub برای خواندن و نوشتن مستندات/فایل‌ها در دسترس است.
- ابزار shell محلی برای clone، اجرای مستقیم تست‌ها و build در این نشست موجود نیست.
- ابزار مستقیم کنترل Cloudflare یا Android در ابزارهای متصل فعلی شناسایی نشده است.
- GitHub Actions مسیر قابل‌استفاده برای اجرای تست از راه دور است؛ ولی تخصیص runner در آخرین تلاش‌ها پیش از اجرای stepها شکست خورده است.

---

## 3. معماری و خط مبنای پروژه

اجزای اصلی ثبت‌شده در Roadmap:

| مسیر | مسئولیت |
|---|---|
| `web/` | پنل وب فارسی |
| `cloudflare/safefam-api/` | API اصلی و منطق Worker |
| `cloudflare/user-manager/` | سرویس مدیریت کدهای بازیابی |
| `android/` | عامل Android |
| `backend/prisma/` | مدل داده و migrationهای PostgreSQL |
| `backend/src/services/` | سرویس‌های دسترسی دستگاه و رضایت |
| `docs/` | معماری، قرارداد API، runbook و گزارش وضعیت |
| `.github/workflows/phase2.yml` | workflow آزمون‌های فاز دوم |

### معماری مقصد

- PostgreSQL منبع اصلی داده پایدار؛
- Prisma برای schema و migration نسخه‌دار؛
- Cloudflare Workers برای API، احراز هویت، کنترل دسترسی و orchestration؛
- Hyperdrive برای اتصال Worker به PostgreSQL؛
- Durable Objects با نقش محدود هماهنگی/سریال‌سازی، نه مخزن جامع کاربران و دستگاه‌ها؛
- Android Agent آشکار و رضایت‌محور؛
- پنل وب متصل به API واحد.

### تصمیم‌های فنی و امنیتی مهم

1. مهاجرت مرحله‌ای از snapshot/legacy state به PostgreSQL؛
2. عدم ایجاد دو منبع حقیقت و پرهیز از dual-write ناامن؛
3. محدودسازی queryها به مالک داده از داخل SQL؛
4. transaction، constraint، idempotency و کنترل concurrency برای عملیات حساس؛
5. ذخیره hash توکن و امکان revoke/rotation؛
6. fail-closed در صورت خطای DB یا checksum نامعتبر؛
7. staging قبل از هر تصمیم production؛
8. عدم فعال‌سازی permissionهای ناشناخته Android به‌صورت خودکار؛
9. رضایت روشن و قابل لغو؛
10. ممنوعیت پایش مخفیانه، keylogging، ضبط مخفیانه و استخراج محتوای خصوصی برنامه‌های ثالث.

---

## 4. آنچه طبق ممیزی Roadmap در کد موجود گزارش شده است

این بخش خلاصه وضعیت توصیف‌شده در Roadmap است؛ هر مورد باید در ادامه با شاخه و تست جاری دوباره تطبیق داده شود.

### 4.1 حساب و احراز هویت

- ثبت‌نام و ورود با نام کاربری/رمز؛
- هش رمز با PBKDF2 و salt مستقل؛
- نشست مرورگر با کوکی `HttpOnly; Secure; SameSite=Strict`؛
- خروج و ابطال نشست‌ها؛
- بازیابی حساب با کد یک‌بارمصرف قوی؛
- rate limiting؛
- **باقی‌مانده:** انتقال کامل users/sessions و مسیرهای مرتبط از snapshot سازگاری به مدل normalized PostgreSQL.

### 4.2 دستگاه و Android

- pairing با کد کوتاه‌عمر و توکن اختصاصی؛
- ذخیره امن توکن با Android Keystore و AES-GCM؛
- WorkManager برای sync دوره‌ای؛
- گزارش UsageStats با مجوز Android؛
- مکان اضطراری با foreground notification و مجوز/رضایت؛
- دریافت فرمان/تنظیمات و ثبت acknowledgement؛
- revoke/unpair و پاک‌سازی اعتبارنامه محلی؛
- **باقی‌مانده:** انتقال pairing/create و تمام read/writeهای چرخه دستگاه به PostgreSQL، و آزمون واقعی روی دستگاه.

### 4.3 رضایت و حریم خصوصی

- ثبت رضایت روی دستگاه؛
- رد رویدادهای پیش از رضایت معتبر؛
- پاک‌سازی صف محلی پس از لغو رضایت؛
- کنترل timestamp؛
- تست رقابت هم‌زمان تصمیم‌های رضایت؛
- **باقی‌مانده:** انتقال کامل consent، telemetry و sync batches به مدل نرمال‌شده و آزمون end-to-end.

### 4.4 سفارش، پرداخت و لایسنس

- سفارش و مشاهده سفارش‌های کاربر؛
- ثبت شناسه تراکنش برای بررسی دستی؛
- صدور لایسنس پس از تأیید مدیر و امضای HMAC؛
- کنترل‌های مالکیت و idempotency در مسیرهای PostgreSQL گزارش شده‌اند؛
- **باقی‌مانده:** اتصال درگاه پرداخت واقعی/تأیید خودکار، در صورت نیاز محصول و پس از تعیین provider و الزامات آن.

### 4.5 پنل وب و مدیریت

- صفحات اصلی دستگاه، سفارش، لایسنس و پشتیبانی به API متصل شده‌اند؛
- آمار داشبورد از API احراز هویت‌شده؛
- **باقی‌مانده:** ممیزی تمام دکمه‌ها و placeholderها، UX و E2E، RBAC/MFA/audit و تکمیل پنل مدیریت.

### 4.6 PostgreSQL و Hyperdrive

- Prisma schema و migrationهای نسخه‌دار وجود دارند؛
- importer با dry-run پیش‌فرض و verify گزارش شده است؛
- adapter مربوط به PostgreSQL و checksum snapshot وجود دارد؛
- بخش‌هایی از devices/licenses/orders به queryهای normalized منتقل شده‌اند؛
- **باقی‌مانده:** pairing/create، users/sessions، consent/telemetry و sync؛ تنظیم binding واقعی Hyperdrive؛ staging import و reconciliation واقعی.

### 4.7 Android release

- قابلیت‌های پایه Agent طبق Roadmap موجودند؛
- **باقی‌مانده:** build variants، حذف endpoint ثابت staging از artifact نهایی، آزمون نصب/ارتقا و جریان‌های اصلی روی دستگاه واقعی، و ساخت APK release با کلید امن مالک.

---

## 5. وضعیت پیشرفت واقعی تا این لحظه

### 5.1 کارهایی که در این مأموریت انجام شده‌اند

1. Roadmap اصلی در شاخه کاری خوانده و مبنای برنامه‌ریزی قرار داده شده است.
2. ساختار معماری، بخش‌های موجود، تصمیم‌های فنی و فازهای باقی‌مانده استخراج شده‌اند.
3. دسترسی GitHub و مجوزهای اتصال بررسی شده‌اند.
4. workflow مربوط به فاز دوم شناسایی شده است.
5. اجرای CI قبلی و شکست‌های گزارش‌شده بررسی شده‌اند.
6. تلاش برای اجرای مجدد jobهای ناموفق انجام شده است.
7. پس از retry، attempt جدید ساخته شده اما job باز هم پیش از اولین step متوقف شده است.
8. برنامه فازبندی و معیارهای پذیرش برای ادامه مسیر تعیین شده‌اند.
9. این سند جامع برای ثبت وضعیت، برنامه و موانع در Git آماده شده است.

### 5.2 مواردی که هنوز انجام نشده‌اند

- در این مأموریت تا زمان ثبت این سند، تغییر کد محصول یا migration جدیدی commit نشده است.
- تست‌های کامل کد فعلی در محیط محلی اجرا نشده‌اند.
- تست‌های CI اخیر به دلیل شکست تخصیص runner به مرحله اجرای stepها نرسیده‌اند.
- staging migration واقعی انجام نشده است.
- Hyperdrive واقعی در حساب مالک از این نشست ساخته/تنظیم نشده است.
- تست end-to-end روی دستگاه Android انجام نشده است.
- APK نهایی build، امضا و تحویل نشده است.
- deploy یا merge به main انجام نشده است.

### 5.3 وضعیت CI و شواهد

Workflow: `.github/workflows/phase2.yml`

- یک baseline موفق قبلی با شناسه run گزارش‌شده `52999155176` وجود دارد؛ این نتیجه جایگزین تست commitهای بعدی نیست.
- runهای ناموفق قبلی: `53013752575`، `53014989829`، `53015050719` و `53015131316`.
- آخرین retry روی run `53015131316` انجام شد.
- job جدید پس از retry نیز قبل از اولین step متوقف شد؛ بنابراین log تست یا نتیجه واقعی تست برای آن attempt تولید نشده است.
- علت قطعی از شواهد موجود اثبات نشده؛ احتمال runner provisioning/quota/policy وجود دارد، اما نباید به‌عنوان علت قطعی ثبت شود.
- **نتیجه معتبر فعلی:** CI برای commit جاری هنوز تأیید کامل نشده و تست‌های محصول از این اجرای ناموفق قابل قضاوت نیستند.

پیوند آخرین run:
https://github.com/mmd001m-cyber/devicescope/actions/runs/53015131316

---

## 6. نقشه اجرای باقیمانده — خردشده به گام‌های قابل تحویل

هر گام باید در یک PR/commit محدود یا تغییر منطقی کوچک انجام شود. گام بعدی تنها پس از معیار پذیرش گام جاری آغاز می‌شود؛ در مواردی که وابستگی فنی اجازه دهد، کارهای مستقل می‌توانند جداگانه پیش بروند.

### فاز A — CI و خط مبنا (P0)

**A1.** بررسی تنظیمات workflow، trigger، permissions، runner labels، concurrency و timeout.  
**A2.** تشخیص علت عدم تخصیص runner از Actions UI و logهای job/service.  
**A3.** رفع تنظیمات/محدودیت runner با مجوز لازم؛ عدم تغییر secret یا account setting بدون تأیید مالک.  
**A4.** اجرای مجدد workflow روی commit جاری.  
**A5.** ثبت log و نتیجه هر job؛ رفع خطاهای واقعی تست به‌صورت جداگانه.

**معیار عبور:** job به runner تخصیص یابد، تمام stepها اجرا شوند و تست‌های Worker، PostgreSQL، Prisma، migration، seed و typecheck مطابق workflow سبز باشند.

### فاز B — چرخه عمر دستگاه در PostgreSQL (P0)

**B1.** ممیزی endpointهای pairing و مدل‌های Device/PairingCode.  
**B2.** طراحی transaction واحد برای اعتبارسنجی و مصرف pairing code.  
**B3.** ساخت Device و کنترل license/seat در همان جریان اتمیک.  
**B4.** ذخیره hash توکن و نمایش token خام فقط در پاسخ مجاز اولیه.  
**B5.** جلوگیری از replay، مصرف دوباره کد و ساخت هم‌زمان duplicate.  
**B6.** یکپارچه‌سازی revoke/unpair/token rotation.  
**B7.** انتقال permissions، settings، sync status و گزارش‌ها با کنترل مالکیت و pagination.  
**B8.** انتقال consent و event writeها با زمان‌سنجی و idempotency.  
**B9.** افزودن تست‌های repository، routing، race، replay، ownership و fail-closed.

**معیار عبور:** دستگاه تازه pair شده در normalized DB و فهرست مالک دیده شود؛ token باطل‌شده دیگر کار نکند؛ درخواست غیرمجاز دستگاه نسازد؛ تمام تست‌ها سبز باشند.

### فاز C — کاربران و نشست‌ها (P0)

**C1.** inventory کامل تمام read/writeهای users و sessions در Worker و User Manager.  
**C2.** تطبیق Prisma schema با مدل واقعی و legacy.  
**C3.** طراحی مهاجرت اتمیک register/login/session creation/lookup/logout/logout-all.  
**C4.** انتقال recovery و rate limiting بدون افشای کد خام یا امکان replay.  
**C5.** تصمیم مستند درباره ادغام یا adapter سرویس User Manager.  
**C6.** تست expiry، revocation، fixation، brute force، reset، replay و tenant isolation.  
**C7.** تست سازگاری پنل و Android با قرارداد auth.

**معیار عبور:** همه مسیرهای auth/session در staging از منبع واحد استفاده کنند؛ نشست باطل‌شده در تمام مسیرها رد شود و حساب legacy بدون برنامه مهاجرت از دست نرود.

### فاز D — رضایت، telemetry و sync (P1)

**D1.** انتقال consent_records و current consent با تاریخچه قابل ممیزی.  
**D2.** انتقال usage/activity/location events و sync batches به جداول مستقل.  
**D3.** تعریف unique key برای idempotency.  
**D4.** کنترل مالکیت، token، consent version، timestamp و retention.  
**D5.** retry/backoff و مدیریت قطع/وصل شبکه Android.  
**D6.** پاک‌سازی صف محلی و توقف ارسال پس از revoke.  
**D7.** انتقال command/settings/ack lifecycle.  
**D8.** تست duplicate، replay، stale event، revoke هم‌زمان و داده خارج از محدوده.

**معیار عبور:** فقط داده مجاز و دارای رضایت معتبر جمع‌آوری شود؛ تکرارها idempotent باشند؛ گزارش پنل با DB تطبیق داشته باشد.

### فاز E — مهاجرت staging (P1)

**E1.** راستی‌آزمایی PostgreSQL staging و Hyperdrive در حساب مالک.  
**E2.** بررسی binding و متغیرها بدون نمایش/ثبت secret.  
**E3.** تهیه snapshot امن و اجرای dry-run.  
**E4.** کنترل شمارش، checksum، UUID و cross-reference.  
**E5.** import فقط روی دیتابیس خالی staging.  
**E6.** اجرای verify و reconciliation.  
**E7.** تست login/recovery/pairing/revoke/license/order/sync/report.  
**E8.** backup/restore و rollback عملی.  
**E9.** تست بار و پایش خطا.  
**E10.** ثبت تصمیم cutover آزمایشی و اخذ تأیید مالک.

**معیار عبور:** checksum و شمارش‌ها تطبیق داشته باشند؛ backup/restore و rollback واقعاً آزموده شوند؛ هیچ اقدام Production بدون تأیید جداگانه انجام نشود.

### فاز F — امنیت و پنل مدیریت (P1)

**F1.** تعریف RBAC و scope نقش‌ها.  
**F2.** MFA برای مدیران.  
**F3.** محدودکردن shared admin token به automation کنترل‌شده.  
**F4.** audit log برای عملیات حساس.  
**F5.** حفاظت CSRF/CORS، session policy، headers و rate limit.  
**F6.** redaction داده حساس در log و UI.  
**F7.** تست IDOR، privilege escalation، brute force و cross-tenant access.

**معیار عبور:** دسترسی مدیران حداقلی و قابل ممیزی باشد؛ secret در browser bundle یا log افشا نشود.

### فاز G — پنل وب (P1/P2)

**G1.** inventory همه صفحه‌ها، دکمه‌ها، placeholderها و داده demo.  
**G2.** تثبیت API client و contract.  
**G3.** تکمیل RTL، responsive و حالت‌های loading/empty/error/denied/retry.  
**G4.** تکمیل auth، dashboard، devices، orders، licenses و support.  
**G5.** اتصال همه actionها به endpoint واقعی یا disabled شفاف.  
**G6.** تست E2E جریان‌های حیاتی و accessibility.

**معیار عبور:** داده ساختگی به‌عنوان واقعی نمایش داده نشود و جریان‌های اصلی روی موبایل و دسکتاپ آزمون شوند.

### فاز H — Android Agent و APK (P1/P2)

**H1.** ممیزی Gradle، SDK، manifest، permissionها و build variants.  
**H2.** تثبیت pairing، secure token storage، unpair و revoke.  
**H3.** تثبیت WorkManager، sync، retry/backoff و idempotency.  
**H4.** مدیریت شفاف Usage Access و Location permission.  
**H5.** foreground service فقط با اعلان و شروع آشکار.  
**H6.** نمایش اتصال، آخرین sync، خطا و permission status.  
**H7.** آزمون روی دستگاه واقعی و نسخه‌های پشتیبانی‌شده.  
**H8.** حذف endpoint ثابت staging از release artifact و جداسازی config محیط‌ها.  
**H9.** تست نصب، ارتقا، pairing، sync، revoke و uninstall.  
**H10.** build و امضای APK release با کلید امن مالک؛ ثبت checksum و راهنمای نصب.

**معیار عبور:** APK واقعاً build و روی دستگاه واقعی نصب/آزمون شده باشد؛ revoke و لغو رضایت مؤثر باشند؛ هیچ permission مخفی یا بی‌دلیل درخواست نشود.

### فاز I — عملیات و انتشار (P2/P3)

**I1.** جداسازی development/staging/production.  
**I2.** metrics، structured logs، tracing و alerting بدون داده حساس.  
**I3.** تست بار و ظرفیت.  
**I4.** backup schedule و restore drill.  
**I5.** incident response و rollback runbook.  
**I6.** بررسی dependency و vulnerability.  
**I7.** release candidate و checklist.  
**I8.** انتشار فقط پس از تأیید صریح مالک.

**معیار عبور:** CI سبز، E2E و تست دستگاه موفق، backup restore آزموده، ریسک بحرانی بسته و release توسط مالک تأیید شده باشد.

---

## 7. ماتریس تست اجباری

برای هر گام، تست‌ها بر اساس دامنه انتخاب و نتیجه واقعی ثبت می‌شوند:

| لایه | نمونه آزمون‌های الزامی |
|---|---|
| Unit | validation، token hashing، policy، state transition، timestamp |
| Repository/DB | transaction، constraints، ownership scope، rollback |
| Integration | Worker + PostgreSQL + Prisma + Hyperdrive |
| Contract | schema و status/error response سازگار با Web و Android |
| Concurrency | pairing هم‌زمان، مصرف کد، revoke و consent race |
| Security | IDOR، tenant isolation، replay، brute force، privilege escalation، secret leakage |
| Migration | dry-run، checksum، reconciliation، empty DB guard، rollback |
| Web E2E | register/login، device lifecycle، order/license، support، admin |
| Android | install/upgrade، permissions، pairing، sync، revoke، offline retry |
| Release | CI، build artifact، signing، checksum، backup/restore، runbook |

**قاعده:** هیچ تستی صرفاً به دلیل وجود فایل تست «موفق» محسوب نمی‌شود. تست باید اجرا شده باشد و نتیجه/log قابل بررسی داشته باشد.

---

## 8. ریسک‌ها و وابستگی‌های اصلی

| ریسک | اثر | کنترل |
|---|---|---|
| runner پیش از اولین step متوقف می‌شود | عدم امکان تأیید CI جاری | بررسی Actions و runner logs، سپس rerun |
| pairing هنوز کامل normalized نیست | ناسازگاری device state | تکمیل فاز B پیش از فعال‌سازی production Hyperdrive |
| auth/session هنوز snapshot-based است | دو منبع حقیقت و خطر ناسازگاری | مهاجرت یکپارچه فاز C |
| Hyperdrive واقعی از این نشست تأیید نشده | اتصال DB نامطمئن | راستی‌آزمایی binding توسط مالک/محیط |
| staging import واقعی انجام نشده | صحت مهاجرت اثبات نشده | فاز E با checksum و rollback |
| RBAC/MFA/audit کامل نیست | ریسک دسترسی مدیریتی | فاز F |
| Android واقعی کامل آزموده نشده | ریسک تفاوت دستگاه/OEM | فاز H |
| endpoint staging در تنظیمات build | خطر artifact اشتباه | build variants و تست config |
| درگاه پرداخت متصل نیست | پرداخت خودکار وجود ندارد | تصمیم محصول و اتصال provider معتبر |
| release key متعلق به مالک | مانع build امضاشده | مدیریت خارج از Git |

---

## 9. ترتیب اجرایی پیشنهادی از این نقطه

1. **اولویت فوری:** رفع مانع GitHub Actions و رسیدن به baseline سبز.
2. تکمیل pairing/device lifecycle در PostgreSQL.
3. تکمیل read/writeهای device، consent و sync.
4. مهاجرت یکپارچه user/session/recovery.
5. اجرای staging migration، reconciliation و rollback drill.
6. تکمیل RBAC/MFA/audit.
7. تکمیل پنل وب و E2E.
8. تکمیل Android، تست فیزیکی و APK.
9. observability، backup/restore، امنیت و release readiness.
10. گزارش نهایی و اخذ تأیید مالک برای merge/deploy/cutover.

---

## 10. قالب ثبت پیشرفت هر گام

برای هر گام، این موارد باید در همین سند یا گزارش تکمیلی ثبت شوند:

- شناسه گام و هدف؛
- شاخه و commit مبنا؛
- فایل‌های تغییرکرده؛
- تصمیم معماری؛
- تست‌های اجراشده و فرمان/Workflow مربوط؛
- نتیجه تست و لینک log؛
- تست‌های اجرا نشده و علت؛
- ریسک و راه برگشت؛
- commit/PR خروجی؛
- نیاز یا عدم نیاز به تأیید مالک.

### وضعیت کلی در زمان ثبت

| حوزه | وضعیت |
|---|---|
| Roadmap و برنامه‌ریزی | بررسی و مرحله‌بندی شده |
| دسترسی GitHub | اتصال read/write و مجوز admin/maintain/push/pull تأیید شده |
| CI baseline جاری | مسدود؛ runner قبل از step متوقف شده |
| Device lifecycle normalized | ناقص؛ pairing/create باقی است |
| Users/sessions normalized | ناقص |
| Consent/telemetry normalized | ناقص |
| Hyperdrive واقعی | از این نشست تأیید نشده |
| Staging import واقعی | انجام‌نشده/تأییدنشده |
| RBAC/MFA/audit | باقی‌مانده |
| Web E2E نهایی | باقی‌مانده |
| Android device E2E | باقی‌مانده |
| APK release | build/sign/تحویل تأیید نشده |
| Production merge/deploy | انجام نشده؛ نیازمند تأیید مالک |

---

## 11. مراجع

- [Roadmap جامع](./ROADMAP-MASTER-2026-12-31.md)
- [Unified architecture execution plan](./EXECUTION-PLAN-UNIFIED-ARCHITECTURE.md)
- [API client contract baseline](./API-CLIENT-CONTRACT-BASELINE.md)
- [Non-APK completion status](./NON_APK_COMPLETION_STATUS.md)
- [Staging state migration runbook](./STAGING-STATE-MIGRATION-RUNBOOK.md)
- [آخرین CI run بررسی‌شده](https://github.com/mmd001m-cyber/devicescope/actions/runs/53015131316)

---

**تعهد گزارش‌دهی:** این سند وضعیت را در لحظه ثبت منعکس می‌کند. با هر commit، اجرای CI، تست staging یا تست دستگاه باید به‌روزرسانی شود. هیچ مرحله‌ای تا زمانی که معیار پذیرش آن با شواهد قابل بررسی پاس نشده، Done اعلام نمی‌شود.


---

## 12. ممیزی تکمیلی مهندس ارشد — 2026-12-31

**Commit شاخه هنگام ممیزی:** `83dd09b59a85d552ff717806bf433f9f35799e42`  
**مبنای مقایسه:** `main` در `49a85c12890f90fcacecaf0d7a9d03997d2329ea`  
**وضعیت شاخه:** 172 commit جلوتر از main؛ صفر commit عقب‌تر. این مقایسه به معنی تأیید merge نیست.

### 12.1 راستی‌آزمایی CI جاری

Workflow `.github/workflows/phase2.yml` فعال است و Job از runner نوع `ubuntu-24.04` استفاده می‌کند.

آخرین اجرای مربوط به commit جاری:
- Run: `53021783498`
- Event: `push`
- زمان شروع: `2026-12-31T19:02:05Z`
- نتیجه attempt اول: `failure`
- Job: `verify`
- Job ID در attempt دوم: `164180095145`
- نتیجه retry attempt دوم: `failure`
- در هر دو attempt مقدار steps برابر null و logs_url برابر null بوده است.
- retry از طریق GitHub API پذیرفته شد، اما attempt دوم نیز پیش از تولید step/log شکست خورد.

**نتیجه قابل اتکا:** هیچ‌یک از فرمان‌های تست Worker، PostgreSQL، Prisma، migration، seed، verify یا typecheck در این اجراها قابل اثبات نیستند؛ این شکست را نباید به تست یا کد محصول نسبت داد. علت دقیق تخصیص/آماده‌سازی runner از داده‌های در دسترس اثبات نشده و نیازمند بررسی Actions/Billing/Runner policy در تنظیمات حساب مالک یا پیگیری GitHub Support است.

### 12.2 یافته‌های قطعی کد در حالت HYPERDRIVE

بررسی مستقیم `cloudflare/safefam-api/src/index.ts` و repositoryهای PostgreSQL چند ناهماهنگی مهم بین snapshot سازگاری و جداول normalized را نشان داد:

1. **Pairing هنوز snapshot-based است.** مسیرهای `POST /devices/pairing-code` و `POST /pairing` کد جفت‌سازی و دستگاه را در `db.pairCodes` و `db.devices` تغییر می‌دهند و با `saveState` در snapshot ذخیره می‌کنند؛ اما `GET /devices` در حالت HYPERDRIVE از جدول normalized `devices` می‌خواند. بنابراین دستگاه تازه pair شده الزاماً در فهرست normalized دیده نمی‌شود.
2. **کنترل ظرفیت seat با منبع ناهماهنگ انجام می‌شود.** مسیر pairing تعداد دستگاه‌های مصرف‌کننده لایسنس را از `db.devices` در snapshot می‌شمارد، در حالی که بخشی از چرخه دستگاه در حالت HYPERDRIVE از جدول normalized استفاده می‌کند. کنترل ظرفیت باید در تراکنش PostgreSQL و با قفل/قید مناسب انجام شود.
3. **لغو دستگاه در دو منبع اتمیک نیست.** مسیر `POST /devices/:id/revoke` در حالت HYPERDRIVE فقط `PostgresDeviceRepository.revokeOwnedDevice` را اجرا می‌کند و پیش از بازگشت، snapshot را به‌روزرسانی نمی‌کند. در مقابل، مسیرهای `agent/*` توکن را با جست‌وجوی `db.devices` در snapshot اعتبارسنجی می‌کنند. این جدایی می‌تواند باعث شود توکن در یکی از مسیرها باطل و در مسیر دیگر هنوز معتبر تلقی شود.
4. **بخش‌هایی از چرخه دستگاه همچنان snapshot-based هستند.** مسیرهای permissions، sync status، usage report، emergency report، emergency start/stop، agent consent، agent sync و agent token authentication از `db.devices` و `saveState` استفاده می‌کنند؛ در حالی که فهرست و revoke دستگاه در حالت HYPERDRIVE به جدول normalized منتقل شده‌اند.
5. **Users/sessions هنوز snapshot-based هستند.** `sessionUser` نشست و کاربر را از `db.sessions` و `db.users` در snapshot می‌خواند؛ مهاجرت کامل فاز C هنوز انجام نشده است.

**تصمیم ایمنی:** تا تکمیل یکپارچه pairing، seat enforcement، agent authentication، revoke، consent، telemetry و گزارش‌های دستگاه، فعال‌سازی HYPERDRIVE برای ترافیک عملیاتی ممنوع بماند. dual-write ساده بین snapshot و PostgreSQL جایگزین تراکنش واحد و سازگاری منبع حقیقت نیست.

### 12.3 پیکربندی و بازتولیدپذیری

- فایل `cloudflare/safefam-api/wrangler.jsonc` در شاخه فعلی binding واقعی HYPERDRIVE ندارد؛ این وضعیت با عدم فعال‌سازی ناخواسته DB عملیاتی سازگار است.
- فایل `backend/package-lock.json` در شاخه فعلی پیدا نشد. Workflow در نبود lockfile به `npm install` برمی‌گردد؛ برای buildهای تکرارپذیر باید lockfile معتبر تولید و commit شود و CI به `npm ci` تغییر کند.
- این دو مورد هنوز با اجرای CI موفق تأیید نشده‌اند.

### 12.4 ترتیب اصلاحی پس از این ممیزی

1. رفع مانع runner و اجرای موفق workflow روی commit جاری؛ علت شکست باید از شواهد حساب/runner تعیین شود، نه با تغییر حدسی تست‌ها.
2. تولید و commit کردن lockfile معتبر backend و تثبیت نصب CI.
3. طراحی repository و تراکنش واحد برای pairing code consumption + device creation + license seat enforcement.
4. انتقال agent token lookup، revoke و consent به منبع normalized واحد؛ افزودن تست replay، revoke و درخواست هم‌زمان.
5. انتقال sync batches، telemetry، command acknowledgement و گزارش‌ها به PostgreSQL با idempotency و کنترل consent.
6. انتقال users/sessions/recovery به PostgreSQL و آزمون expiry/revocation/tenant isolation.
7. فقط پس از عبور تست‌ها، اجرای migration آزمایشی staging، reconciliation و rollback drill.

**محدودیت اجرا:** در این نشست دسترسی shell محلی، Cloudflare account، PostgreSQL staging و دستگاه Android در دسترس نیست؛ بنابراین هیچ تست محلی، migration واقعی، deploy یا آزمون فیزیکی ادعا نمی‌شود. تمام یافته‌های بالا از محتوای فایل‌ها، Git refs و پاسخ‌های GitHub Actions API استخراج شده‌اند.


## 2026-12-31 — Transactional pairing and normalized Agent persistence work

Implemented on the work branch:

- Added PostgreSQL transaction methods for pairing-code issuance and device pairing.
- Pairing-code issuance locks the owner row, enforces one-time demo eligibility, replaces prior unused owner codes, and commits the new code atomically.
- Device pairing locks the pairing-code and owner rows, consumes the code in the same transaction as device creation, and locks the selected active redeemed license before enforcing seat capacity.
- Added normalized agent-device lookup by token hash and persistence of agent consent, telemetry buffers, batch IDs, sync history, demo state, emergency state, last-seen and revocation fields.
- Routed Hyperdrive pairing-code issuance, pairing, and Agent authentication/state writes through the normalized device repository.
- Added repository tests for pairing transaction ordering, seat locking, normalized Agent lookup and persistence.

Safety and verification status:

- These changes are committed only to `work/devicescope-unified-backend-redesign`; no Production deployment or database migration was run.
- GitHub Actions continues to fail before runner allocation: the latest observed job has `runner_id=0`, an empty runner name, and no steps. This is infrastructure evidence, not a test result. The code has therefore **not** been certified by CI.
- The owner-facing device permissions, emergency start/stop, emergency report, usage report and sync-status routes have since been routed through the normalized device repository. Account/session authentication and non-device application state still use the Worker snapshot; remaining cross-resource consistency and integration coverage are outstanding. Do not bind or enable Hyperdrive for operational traffic until the complete application state boundary is reviewed and tested against PostgreSQL.
- The existing workflow still falls back to `npm install` when `backend/package-lock.json` is absent; reproducible dependency installation remains outstanding.
- Staging database execution, migration rehearsal, reconciliation, rollback drill and Android E2E remain unperformed because the required runtime resources are not connected in this session.

Next engineering gate:

1. Finish normalized owner-facing device permissions/emergency/sync/report routes and verify all device lifecycle operations share PostgreSQL as their source of truth.
2. Add integration tests for concurrent pairing, code replay, license seat exhaustion, revoke-vs-agent-auth races, and consent revocation.
3. Restore a functioning Actions runner and require a green workflow before any staging cutover.
4. Only then proceed with separately authorized staging migration and deployment.


## 2026-12-31 — Follow-up hardening and verification gate

Follow-up review of the implementation found and corrected additional issues before considering the stage complete:

- Fixed a recursive call in the non-Hyperdrive Agent persistence fallback; it now writes through the existing Worker state snapshot path.
- Added a token-hash compare-and-set fence to normalized Agent updates. An in-flight Agent request authenticated before owner revocation can no longer overwrite the rotated token or clear the revocation state; the stale update fails closed.
- Updated Agent unpair to persist against the originally authenticated token hash while rotating the stored token and marking the device revoked.
- Changed owner-scoped device lookup to return the complete normalized device record, including revoked state, rather than looking it up through the active-Agent-only query.
- Prevented owner emergency start/stop actions against revoked devices.
- Expanded repository tests for owner lookup, token fencing, pairing route wiring and normalized Agent authentication; updated repository test doubles for the expanded interface.

Verification remains blocked, not passed:

- GitHub Actions runs on the work branch continue to terminate with `runner_id=0`, no runner name and an empty steps array. No TypeScript check or test command has executed in those runs.
- The tests added in this stage are committed but **unexecuted**. Do not treat source-level inspection or test presence as a passing test result.
- No local shell, disposable PostgreSQL instance or Staging database is available in this session. SQL behavior, real concurrency and migration compatibility remain unverified.

Remaining work, in execution order:

1. Restore a functioning CI runner; then run Worker unit tests and TypeScript typecheck, fix all failures, and repeat until green.
2. Run PostgreSQL integration tests against the exact Prisma migration, including concurrent same-code redemption, concurrent seat allocation, expired/replayed codes, demo reuse, and revoke-vs-agent-write races.
3. Review and migrate the remaining application state boundary: normalized users/sessions/recovery, rate limiting, support/admin state, and any remaining Worker snapshot dependencies. Keep HYPERDRIVE operationally disabled until this is complete.
4. Replace JSON-array telemetry persistence with normalized, idempotent event/batch storage where required by the product contract; validate consent revocation and retention semantics.
5. Produce and commit a reproducible backend dependency lockfile, then change CI installation to `npm ci`.
6. Complete Staging migration rehearsal, import reconciliation, rollback drill, Web E2E and Android E2E.
7. Only after all required checks are green and Staging is accepted, prepare a separately reviewed deployment plan. No Production activation is authorized by this work.

The work branch remains the only target for these code changes. A failed runner allocation is not evidence that the implementation passes or fails its tests.


## 2026-12-31 — CI runner allocation diagnostic

- The Phase 2 workflow was temporarily tested with both `ubuntu-24.04` and `ubuntu-22.04` hosted runner labels.
- Both attempts failed before a runner was assigned: GitHub reported `runner_id=0`, empty runner name, and no job steps.
- The workflow runner label has been restored to the repository's original `ubuntu-24.04`; changing the OS label did not resolve the infrastructure failure and is not retained as a speculative workaround.
- The latest run on the original runner label and the diagnostic run on Ubuntu 22.04 both failed before executing commands. Therefore no Worker tests, TypeScript checks, Prisma validation, migration, or database integration test has run in these attempts.
- The CI workflow still has no committed `backend/package-lock.json`; its backend install step currently uses `npm install` fallback. A trustworthy lockfile cannot be generated in this session without a functioning Node/npm execution environment. Do not hand-author or guess transitive lockfile entries.
- Review also confirms that authentication, session, recovery, rate-limit, support-ticket and parts of order/license handling still read/write the global Worker snapshot. The Prisma schema has normalized tables for these domains, but schema presence alone does not mean the Worker routes have been migrated. Hyperdrive must remain disabled for operational traffic.
- Next gate is infrastructure recovery for Actions runner allocation. Once a runner actually starts, execute the existing workflow, fix concrete test/typecheck/migration failures from its logs, then add and run PostgreSQL integration tests for concurrent pairing, seat limits, replay/expiry and revocation races. Continue only on observed green results.


## 2026-12-31 — Post-retry CI runner evidence and execution decision

- Re-checked workflow run `53027539523` after retry attempt 2. It completed with conclusion `failure` at `2026-12-31T19:49:37Z`.
- Its only job, `verify` (job ID `164198001231`), completed in approximately three seconds with `runner_id=0`, empty `runner_name`, and `steps=[]`. The job log endpoint returned no stored log object; the step-summary endpoint returned an empty list.
- This confirms that the retry still failed before hosted-runner allocation. It does not indicate a test, TypeScript, Prisma, migration, or application-code failure. No CI check is certified by this run.
- The workflow file was reviewed at this branch head: it requests `ubuntu-24.04`, starts a disposable PostgreSQL 16 service, and runs Worker tests/typecheck, backend install, Prisma validation/generation, migrations, import/seed/verify and backend typecheck. The workflow's backend install still falls back to `npm install` when no lockfile exists.
- Decision: do not keep retrying the same hosted-runner configuration or change runner labels speculatively. The next external gate is owner-side GitHub Actions runner/billing/policy diagnosis. No budget or billing setting is changed by this engineering task.
- In parallel, code work may continue only where source review supports a safe change. A backend lockfile will not be fabricated without a real Node/npm resolver. HYPERDRIVE remains disabled for operational traffic until remaining snapshot-backed domains are migrated and tested. No staging/production cutover is authorized.


## 2026-12-31 — Snapshot dependency inventory from current Worker source

A fresh source-level scan of `cloudflare/safefam-api/src/index.ts` at the current work-branch revision confirms the remaining legacy Store boundary. The following are still directly read or mutated through the in-memory `Store` object and `saveState`:

- **Identity/session:** registration and login read/write `db.users` and `db.sessions`; `sessionUser()` resolves the session and user from those maps; logout and account-wide session invalidation mutate the same map.
- **Recovery:** recovery rate limits and operation lifecycle use `db.rates`, `db.users`, `db.sessions`, and `db.recoveryOperations`.
- **Rate limiting:** the shared `hit()` helper mutates `db.rates`; register, login, recovery, order, support and pairing routes invoke it.
- **Orders/licenses:** user order creation/list/payment fallback, license list/redeem and admin quote/approve/reject paths still contain direct Store reads/writes. Normalized repository support in selected routes does not eliminate these legacy branches.
- **Support:** user ticket creation/list and admin ticket list/reply still use `db.supportTickets`.
- **Pairing compatibility:** pairing paths retain legacy Store lookups/branches alongside the normalized repository path; all mode branches must be reviewed together before declaring one source of truth.

This is a static source inventory, not a runtime test. It does not prove that every branch is reachable in every environment; the exact Hyperdrive guards and route behavior still require targeted tests.

### Implementation decision

Do not attempt a broad rewrite in one commit. Migrate by bounded domain slices with repository interfaces and route-level tests, in this order:

1. Identity and sessions (registration/login/session lookup/logout/revoke) because all authenticated routes depend on it.
2. Recovery operations, including one-time code consumption and session invalidation in a transaction.
3. Shared rate limiting with atomic database enforcement and explicit key/expiry semantics; the current snapshot array cannot provide cross-isolate concurrency guarantees.
4. User and admin order/license paths, removing legacy fallback branches only after normalized behavior is covered.
5. Support tickets and admin replies, with owner scoping and audit history.
6. Remove snapshot-only state fields and the transitional global snapshot dependency only after a repository-wide search and tests prove no route still relies on them.

Every slice requires unit/route tests plus PostgreSQL integration tests before the next slice is treated as complete. Keep the existing staging-only configuration and do not add a production Hyperdrive binding as a shortcut. CI runner recovery remains a prerequisite for claiming any test result.
