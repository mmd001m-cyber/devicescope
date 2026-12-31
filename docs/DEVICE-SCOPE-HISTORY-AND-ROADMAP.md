# DeviceScope / SafeFamily — تاریخچه جامع، وضعیت فنی و نقشه راه

> تاریخ تهیه: ۲۰۲۶-۱۲-۳۰  
> مخزن: https://github.com/mmd001m-cyber/devicescope  
> شاخه کاری: work/auth-flow-hardening | مقصد PR: main  
> وضعیت انتشار: این شاخه برای بازبینی است؛ Deploy و Merge انجام نشده است.

## ۱. خلاصه مدیریتی

این سند مرجع یکپارچه تاریخچه قابل مشاهده مخزن، معماری فعلی، تصمیم‌های امنیتی، تغییرات بسته سخت‌سازی احراز هویت و نقشه راه DeviceScope / SafeFamily است.

پروژه اکنون چند جریان توسعه دارد:
- Backend مبتنی بر NestJS، Prisma و PostgreSQL برای مسیر اصلی محصول و API دستگاه.
- SafeFam API روی Cloudflare Workers برای احراز هویت، نشست و API دستگاه.
- User Manager مجزا روی Cloudflare Durable Objects برای کدهای بازیابی.
- وب‌پنل فارسی Cloudflare Pages متصل به SafeFam API.
- اپ Android برای حساب، فعال‌سازی دستگاه و جمع‌آوری داده در چارچوب رضایت کاربر.

تصمیم معماری مهم: Backend قدیمی از ۱۲ کلمه بازیابی استفاده می‌کند؛ جریان Cloudflare از دو کد تصادفی ۲۵۶ بیتی. این دو مدل نباید بدون طرح مهاجرت و سازگاری داده با هم ترکیب شوند. بسته حاضر فقط مسیر Cloudflare را تغییر می‌دهد و NestJS/Prisma را دست‌نخورده نگه می‌دارد.

## ۲. مبنای مخزن و تاریخچه شاخه‌ها

### ۲.۱ وضعیت main در شروع بسته

- شاخه پیش‌فرض: main
- آخرین commit مشاهده‌شده: 838b4040659a77b5f3aabfec8fda3879b53976fc
- پیام commit: phase 2
- تاریخ: ۲۰۲۶-۱۲-۲۶ ساعت ۱۶:۴۴:۵۷ UTC
- درخت main شامل README، TEST-REPORT، backend، deploy و scripts بود؛ مسیرهای cloudflare/ و web/ در این مبنا موجود نبودند.

### ۲.۲ شاخه‌های توسعه‌ای مبنای بررسی

| شاخه | آخرین commit مشاهده‌شده | نقش |
|---|---|---|
| feature/safefam-cloudflare-api | 1f4af83848be28e7d05dc70cfe351cf7a143f8d6 | Cloudflare API، Durable Object و User Manager |
| feature/full-feature-foundation | 63aee13769 | وب‌پنل، Pages Proxy و مستندات وب |
| main | 838b4040659a77b5f3aabfec8fda3879b53976fc | مبنای مستقل بسته |

دو شاخه توسعه‌ای در بررسی قبلی واگرا گزارش شدند؛ انتقال کامل یکی روی دیگری می‌توانست commitها و تغییرات نامرتبط را وارد کند. شاخه کاری حاضر از main ساخته شد و فایل‌های موردنیاز به‌صورت انتخابی منتقل شدند تا PR محدود و قابل بازبینی بماند.

### ۲.۳ تاریخچه قابل مشاهده Cloudflare API و User Manager

این جدول commitهای اخیر دریافت‌شده از GitHub را خلاصه می‌کند؛ شناسه‌ها کوتاه شده‌اند.

| تاریخ UTC | Commit | شرح |
|---|---|---|
| ۲۰۲۶-۱۲-۲۸ ۱۲:۵۹ | 8666302760 | افزودن endpoint سلامت SafeFam |
| ۲۰۲۶-۱۲-۲۸ ۱۶:۲۶ | 6615bb6265 | پیاده‌سازی احراز هویت و API دستگاه روی Durable Objects |
| ۲۰۲۶-۱۲-۲۸ ۱۶:۲۷ | 838b8cc712 | سخت‌سازی parsing درخواست Worker |
| ۲۰۲۶-۱۲-۲۸ ۱۶:۲۷ | 2bf2ce31eb | اتصال ذخیره‌سازی پایدار Durable Object |
| ۲۰۲۶-۱۲-۲۸ ۱۶:۲۷ | d72b84daf7 | هم‌ترازسازی Wrangler محلی با staging |
| ۲۰۲۶-۱۲-۲۸ ۱۶:۲۷ | 21e9996baf | اصلاح مسیر API و parsing کوکی نشست |
| ۲۰۲۶-۱۲-۲۸ ۱۶:۲۸ | 3f116da8bf | محدودیت نرخ API دستگاه احراز هویت‌شده |
| ۲۰۲۶-۱۲-۲۹ ۱۶:۵۵ | 04e0b7480d | کد بازیابی سمت سرور و endpoint هویت نشست |
| ۲۰۲۶-۱۲-۲۹ ۱۶:۵۵ | a4b9fb19de | workflow استقرار Worker آزمایشی |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | 8688eed436 | افزودن User Manager ایزوله |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | 0d4feb22e8 | تنظیم Durable Object مجزای User Manager |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | 97dc1b867d | افزودن package سرویس User Manager |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | 8b0451cb4d | استقرار سرویس User Manager |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | a59ccce5ee | واگذاری مدیریت کد بازیابی به User Manager |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | 75ae1295a2 | اتصال API Worker به User Manager |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۰ | 733b0b3dd8 | اتصال ثبت‌نام و بازیابی به سرویس ایزوله |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۱ | 3e919614e0 | تعریف service binding |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۱ | bd70f492f8 | دقیق‌تر کردن نوع حساب در User Manager |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۱ | 730e49da47 | تزریق service binding به Durable Object |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۱ | dc32ce06e7 | اصلاح پیکربندی binding |
| ۲۰۲۶-۱۲-۲۹ ۲۰:۰۶ | 4744aba778 | اصلاح newline در Wrangler config |
| ۲۰۲۶-۱۲-۲۹ ۲۰:۰۸ | 952c8f1bcf | حذف helper تکراری User Manager |
| ۲۰۲۶-۱۲-۲۹ ۲۰:۰۸ | 1f4af83848 | بازگرداندن اعتبارسنجی UUID و اصلاح helper |

### ۲.۴ تاریخچه قابل مشاهده وب‌پنل و Pages

| تاریخ UTC | Commit | شرح |
|---|---|---|
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۴ | 4c76bdcbb7 | نمونه اولیه پنل فارسی SafeFamily |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۶ | 2e8981feb3 | صفحه مدیریت هاست‌ها |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۶ | 862793cf42 | UI سلامت هاست و failover |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۶ | bca8da3378 | رابط Passkey |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۸ | e3e55fe376 | افزودن نقطه ورود Google sign-in/sign-up |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۸ | 210187f52a | حذف گزینه‌های Google sign-in |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۸ | 173ea1aefb | پاک‌سازی گزینه‌های Google sign-in |
| ۲۰۲۶-۱۲-۲۸ ۱۸:۵۹ | 39a7bceb69 | محدود کردن Google sign-in به پنل مدیر |
| ۲۰۲۶-۱۲-۲۹ ۰۶:۲۸ | b6ba53840b | API وضعیت دستگاه و رضایت‌ها |
| ۲۰۲۶-۱۲-۲۹ ۰۶:۲۸ | f0bd823b22 | بازآرایی API فهرست دستگاه‌ها |
| ۲۰۲۶-۱۲-۲۹ ۰۶:۲۹ | 80fa37a4fa | نمایش وضعیت دستگاه در وب |
| ۲۰۲۶-۱۲-۲۹ ۰۶:۳۰ | 08443e21d8 | پنل دستگاه و کد اتصال |
| ۲۰۲۶-۱۲-۲۹ ۱۱:۰۱ | b8765a1233 | workflow استقرار Cloudflare Pages |
| ۲۰۲۶-۱۲-۲۹ ۱۱:۱۳ | 7e82393b45 | اعتبارسنجی اعتبارنامه Cloudflare |
| ۲۰۲۶-۱۲-۲۹ ۱۱:۱۳ | 029a529432 | حفظ Account ID در مراحل deploy |
| ۲۰۲۶-۱۲-۲۹ ۱۶:۵۵ | c4cd3c2834 | proxy درخواست‌های API هم‌مبدأ به Worker |
| ۲۰۲۶-۱۲-۲۹ ۱۶:۵۵ | f206fe1b15 | اتصال ثبت‌نام و ورود وب به Cloudflare API |
| ۲۰۲۶-۱۲-۲۹ ۱۷:۳۳ | 0c99570417 | اصلاح syntax اسکریپت پنل |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۰۱ | 3b20ef9f96 | انتقال JavaScript پنل به فایل خارجی |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۰۱ | 425827a217 | بارگذاری اسکریپت خارجی هم‌مبدأ |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۰۶ | da064904e9 | مدیریت پاسخ خالی و نامعتبر API در ثبت‌نام |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۳۹ | 8cf45cd5a8 | نمایش کدهای بازیابی در فیلدهای مجزا |
| ۲۰۲۶-۱۲-۲۹ ۱۸:۵۱ | ff967350b2 | نمایش کدهای صادرشده از سرور |
| ۲۰۲۶-۱۲-۲۹ ۲۰:۲۹ | 618424c144 | اصلاح ارسال method در Pages API proxy |
| ۲۰۲۶-۱۲-۲۹ ۲۰:۴۱ | 63aee13769 | ثبت وضعیت سرویس کد بازیابی در مستندات |

توجه: این دو جدول تاریخچه کامل عمر مخزن نیستند؛ خروجی API در بررسی حاضر تا ۳۰ commit اخیر هر شاخه محدود بود. Git log کامل مخزن مرجع نهایی تاریخچه است.

## ۳. معماری و مرز مسئولیت‌ها

### ۳.۱ مسیر Cloudflare

    Browser
      -> Cloudflare Pages (web/index.html + web/app.js)
      -> Pages Function API Proxy (/api/v1/*)
      -> SafeFam API Worker
           -> SafeFam Durable Object (users, sessions, devices, pairing, rates)
           -> User Manager Service Worker
                -> User Manager Durable Object
                   (recovery-code hashes, one-time rotation, event history)

- SafeFam API مسئول اعتبارسنجی درخواست، حساب، رمز، نشست و API دستگاه است.
- User Manager مسئول صدور و چرخش کدهای بازیابی و نگهداری هش آن‌هاست.
- Pages Proxy باید method، header و body را بدون تغییر ناخواسته منتقل کند.
- راز سرویس نباید در JavaScript سمت مرورگر قرار گیرد.

### ۳.۲ مسیر Backend قدیمی

Backend مبتنی بر NestJS/Prisma/PostgreSQL دارای تاریخچه جداگانه است و بخشی از قابلیت‌های احراز هویت، دستگاه، مجوز و گزارش را پیاده کرده است. این بسته آن را تغییر نمی‌دهد. پیش از مهاجرت نهایی باید مالکیت حساب، شناسه کاربر، قالب recovery، نشست‌ها و منبع حقیقت داده مشخص شود.

## ۴. یافته‌های فنی مبنا و ریسک‌ها

### ۴.۱ موارد مثبت مشاهده‌شده
- رمز Cloudflare با PBKDF2-HMAC-SHA-256 و ۲۱۰٬۰۰۰ تکرار مشتق می‌شود.
- Salt تصادفی ۱۶ بایتی است.
- توکن نشست تصادفی ۳۲ بایتی است و فقط SHA-256 آن ذخیره می‌شود.
- Cookie نشست HttpOnly، Secure و SameSite=Strict است.
- کد بازیابی User Manager از ۳۲ بایت تصادفی ساخته می‌شود و فقط هش SHA-256 آن ذخیره می‌شود.
- کد بازیابی یک‌بارمصرف است و پس از rotation مجموعه جدید صادر می‌شود.
- برای مسیرهای حساس محدودیت نرخ وجود دارد.

### ۴.۲ موارد اصلاح‌شده در بسته
- افزودن POST /auth/logout-all برای ابطال تمام نشست‌های حساب جاری.
- اعتبارسنجی پاسخ User Manager قبل از استفاده: payload باید object باشد و دقیقاً دو کد یکتای ۶۴ نویسه hex داشته باشد.
- محدود کردن تاریخچه eventهای User Manager به ۵۰۰۰ رویداد هنگام صدور اولیه.
- افزودن رابط بازیابی حساب در وب.
- افزودن خروج از حساب در وب‌پنل.
- افزودن تست خودکار برای مسیرهای اصلی احراز هویت و User Manager.
- افزودن workflow تست Cloudflare برای Pull Request و شاخه کاری.

### ۴.۳ ریسک‌ها و محدودیت‌های باقی‌مانده
1. تراکنش بازیابی بین دو Durable Object اتمیک نیست. تغییر رمز در SafeFam و مصرف/چرخش کد در User Manager دو ذخیره‌سازی جدا دارند. شکست ارتباط بین دو ذخیره‌سازی می‌تواند نیازمند saga، reservation/finalize و reconciliation باشد. بسته حاضر پاسخ User Manager را اعتبارسنجی می‌کند اما تراکنش توزیع‌شده کامل را تضمین نمی‌کند. این مورد پیش از production باید مستقل حل و آزمون شود.
2. اگر User Manager کدها را rotate کند ولی پاسخ به مرورگر نرسد، بازیابی امن نتیجه نیازمند سازوکار تحویل قابل‌تکرار است.
3. بررسی قبلی برای 405 در Pages Proxy اشکال قطعی نشان نداد. اختلاف نسخه Worker مستقر یا route/environment همچنان فرضیه است؛ بدون بازتولید، proxy تغییر داده نشد.
4. ورود مدیر نمایشی است و Passkey به API واقعی WebAuthn متصل نیست.
5. UI هاست و failover نمونه است و آزمون سلامت و تغییر مسیر واقعی از Backend انجام نمی‌شود.
6. تفاوت دو قالب بازیابی (۱۲ کلمه در Backend قدیمی و دو کد ۶۴ کاراکتری در Cloudflare) نیازمند برنامه مهاجرت مستقل است.
7. staging و production باید از نظر secrets، دامنه، CORS، cookie، rate limit و دسترسی Durable Object جداگانه بازبینی شوند.

## ۵. تغییرات بسته اول در شاخه کاری

### ۵.۱ فایل‌های منتقل‌شده و تغییرکرده

| فایل | تغییر |
|---|---|
| cloudflare/safefam-api/src/index.ts | اعتبارسنجی ساختار و قالب دقیق دو کد بازیابی در پاسخ User Manager؛ افزودن POST /auth/logout-all |
| cloudflare/user-manager/src/index.ts | محدود کردن event history به ۵۰۰۰ رویداد در مسیر صدور اولیه |
| cloudflare/safefam-api/package.json | افزودن runner تست tsx --test و وابستگی توسعه tsx |
| cloudflare/user-manager/package.json | افزودن runner تست tsx --test و وابستگی توسعه tsx |
| web/app.js | افزودن جریان بازیابی رمز و خروج از حساب |
| web/index.html | افزودن فرم بازیابی، مسیر دسترسی از صفحه ورود و گزینه خروج |
| cloudflare/safefam-api/test/auth.test.ts | تست ثبت‌نام، اعتبارسنجی پاسخ کدها و logout-all |
| cloudflare/user-manager/test/user-manager.test.ts | تست صدور، قالب کدها، rotation یک‌بارمصرف و سقف event history |
| .github/workflows/cloudflare-auth-tests.yml | اجرای تست‌ها برای PR و push شاخه کاری؛ بدون deploy |

### ۵.۲ فایل‌هایی که عمداً تغییر نکردند
- web/functions/api/[[path]].js؛ تا زمان اثبات اشکال proxy دست‌نخورده ماند.
- هر دو Wrangler config؛ تغییر binding یا migration در این بسته لازم تشخیص داده نشد.
- Android، NestJS، Prisma، دیتابیس و schema.
- ورود مدیر، Passkey، خرید/لایسنس و failover واقعی.
- workflowهای deploy موجود؛ workflow جدید صرفاً تست اجرا می‌کند.

### ۵.۳ commitهای ایجادشده در شاخه کاری

| گروه تغییر | Commit |
|---|---|
| SafeFam API: اعتبارسنجی recovery و logout-all | 45a9b6b89c4066ca3b29aec112dbcca9aa899a9d |
| User Manager: سقف تاریخچه رویداد | 1322d3eabf339c7b3951ec1ae2caea2af22b6698 |
| package تست SafeFam API | 07dd6043db28a43b34e1ae4543b0d6db4605a65f |
| package تست User Manager | 31831f44ce7d753b0bc4100273b5b0fe669cb4b0 |
| وب‌پنل: بازیابی و خروج | 224326c45c39d29507b10da4e18e353fb498ff2d |
| HTML: فرم و ناوبری بازیابی/خروج | 7a2b3cec56e6042fb8e0e1c44d037bf9f15915f8 |
| تست‌های API | c2f18ccaa5b1d4d8f0b7a47512f42ab7f3ff1465 |
| تست‌های User Manager | 741cf9da8375842920b4ce93f9bb3c0a1e6f7714 |
| workflow تست | e81d4e66e64783be5132918589f33d031822f6c2 |

## ۶. وضعیت تست و معیار پذیرش

### ۶.۱ تست‌های اضافه‌شده
- ثبت‌نام باید دو کد معتبر و یکتا از User Manager دریافت کند.
- پاسخ ناقص یا malformed از User Manager باید با 502 رد شود.
- logout-all باید تمام نشست‌های همان حساب را باطل کند.
- logout-all بدون نشست معتبر باید 401 بدهد.
- User Manager باید دو کد تصادفی ۶۴ نویسه hex صادر کند.
- فقط hash کدها باید در storage قرار گیرد.
- کد قبلی پس از rotation نباید دوباره قابل استفاده باشد.
- تاریخچه event در issuance و rotation از ۵۰۰۰ رویداد بیشتر نشود.

### ۶.۲ وضعیت اجرا هنگام ثبت سند

| بررسی | وضعیت |
|---|---|
| بازبینی کد و مقایسه تغییرات | انجام‌شده |
| اجرای تست‌های TypeScript در GitHub Actions | PASS — ۷ تست از ۷ تست (۴ SafeFam API و ۳ User Manager) |
| اجرای GitHub Actions تست جدید | PASS — run 52639913653، هر دو job موفق |
| تست مرورگر واقعی ثبت‌نام/ورود/بازیابی/خروج | NOT RUN |
| تست واقعی چند نشست و logout-all روی staging | NOT RUN |
| آزمون قطع سرویس بین دو Durable Object در Recovery | NOT RUN |
| Cloudflare Workers Builds check | FAIL — چک Provider با شکست تمام شد؛ جزئیات علت از GitHub check قابل بازیابی نبود؛ Deploy موفقی تأیید نشده است |
| CI پایه phase2-verify | PASS — run 52639864138 (Prisma، migration، seed، db verify، typecheck) |
| Deploy staging/production | انجام نشده و خارج از مجوز |
| Merge به main | انجام نشده و نیازمند تصمیم جداگانه |

NOT RUN به معنی PASS نیست. نتیجه CI فقط پس از مشاهده اجرای واقعی ثبت می‌شود.

## ۷. نقشه راه پیشنهادی

### مرحله ۱ — سخت‌سازی احراز هویت (بسته جاری)
- [x] ایجاد شاخه کاری مستقل از main.
- [x] اعتبارسنجی پاسخ User Manager.
- [x] افزودن logout-all.
- [x] محدودیت تاریخچه event در issuance.
- [x] رابط بازیابی و خروج وب.
- [x] تست‌های خودکار اولیه و workflow تست.
- [ ] اجرای CI و اصلاح خطاهای احتمالی.
- [ ] بازبینی diff نهایی و تأیید کاربر برای merge.

### مرحله ۲ — قابلیت اطمینان Recovery و نشست
- طراحی پروتکل idempotent برای prepare/reserve/finalize کد بازیابی.
- ذخیره operation ID و وضعیت pending در SafeFam DO.
- retry امن پس از timeout و پاسخ ازدست‌رفته.
- تحویل قابل‌تکرار کدهای جدید بدون افشای مجدد به شخص دیگر.
- آزمون crash/timeout در هر نقطه بین دو Durable Object.
- سیاست انقضای نشست، محدودیت تعداد نشست‌ها و ابطال دستگاه‌های شناخته‌شده.
- بررسی CSRF، Origin، cookie path/domain و CORS.

### مرحله ۳ — یکپارچه‌سازی وب و API
- بازیابی نشست پس از refresh و نمایش هویت حساب در UI.
- وضعیت خطای یکسان و پیام‌های فارسی قابل‌فهم.
- تست E2E روی Pages Preview و Worker staging.
- بررسی واقعی پاسخ‌های 401/403/404/405/429/5xx.
- هم‌ترازی قرارداد API بین UI و Worker و مستندسازی schema.
- بررسی Proxy برای GET/POST، body، header و پاسخ cookie.

### مرحله ۴ — تصمیم معماری هویت
- انتخاب منبع حقیقت حساب: NestJS/PostgreSQL یا Cloudflare Durable Objects.
- تعیین شناسه پایدار و یکتای حساب.
- طرح مهاجرت credential و نشست با قابلیت rollback.
- تصمیم رسمی درباره قالب recovery: ۱۲ کلمه یا دو کد ۲۵۶ بیتی.
- جلوگیری از دو جریان ثبت‌نام مستقل برای یک حساب بدون همگام‌سازی.
- تدوین threat model و سیاست نگهداری/حذف داده.

### مرحله ۵ — Android و دستگاه
- آزمون روی گوشی واقعی و نسخه‌های پشتیبانی‌شده Android.
- بازیابی حساب و نشست در اپ.
- صف آفلاین پایدار و مدیریت retry همگام‌سازی.
- ابطال توکن دستگاه و اتصال مجدد امن.
- توقف فوری جمع‌آوری پس از لغو رضایت و پاک‌سازی داده صف‌شده.
- آزمون باتری، شبکه ناپایدار، reboot و تغییر ساعت دستگاه.

### مرحله ۶ — مجوز، خرید و پنل مدیر
- مدل لایسنس، target slot و ظرفیت.
- سفارش، رسید، تأیید پرداخت و audit trail.
- احراز هویت واقعی مدیر با نقش‌ها و MFA.
- مدیریت امن هاست و health check واقعی.
- اتصال Passkey با WebAuthn کامل؛ نه صرفاً UI.
- سیاست دسترسی حداقلی و ثبت عملیات حساس مدیر.

### مرحله ۷ — امنیت و انتشار
- تست نفوذ مستقل و بازبینی threat model.
- مدیریت secrets و rotation کلیدها.
- تفکیک کامل staging/production.
- پشتیبان‌گیری و آزمون بازیابی.
- سیاست حریم خصوصی، retention و حذف حساب/داده.
- observability، alerting و runbook رخداد امنیتی.
- انتشار تدریجی با rollback plan و تأیید صریح مالک محصول.

## ۸. قواعد توسعه و انتشار

1. هر تغییر کد، دیتابیس، تنظیمات، مستندات یا تصمیم محصول باید با تاریخ، شرح، commit و نتیجه تست ثبت شود.
2. workflow افزوده‌شده فقط تست اجرا می‌کند؛ Deploy خودکار برای این شاخه ایجاد نشده است.
3. main فقط از طریق PR بازبینی‌شده و با تصمیم جداگانه مالک پروژه تغییر می‌کند.
4. هیچ merge یا auto-merge بدون اجازه صریح انجام نمی‌شود.
5. شاخه‌های واگرا نباید به‌صورت کامل و بدون انتخاب فایل‌ها ادغام شوند.
6. کد بازیابی، session token، password، API secret و داده شخصی در log یا مستندات ثبت نشود.
7. نتیجه تست با PASS، FAIL یا NOT RUN و منبع اجرا ثبت شود.
8. تغییر خارج از دامنه بسته تأییدشده باید پیش از اجرا برای تأیید جداگانه ارائه شود.

## ۹. دفتر تغییرات بسته جاری

| تاریخ | شرح | Commit | نتیجه تست |
|---|---|---|---|
| ۲۰۲۶-۱۲-۳۰ | ساخت شاخه work/auth-flow-hardening بر مبنای main | مبنا: 838b4040659a77b5f3aabfec8fda3879b53976fc | ایجاد شاخه تأیید شد |
| ۲۰۲۶-۱۲-۳۰ | اعتبارسنجی پاسخ recovery و افزودن logout-all | 45a9b6b89c4066ca3b29aec112dbcca9aa899a9d | NOT RUN |
| ۲۰۲۶-۱۲-۳۰ | محدودیت event history هنگام صدور اولیه | 1322d3eabf339c7b3951ec1ae2caea2af22b6698 | NOT RUN |
| ۲۰۲۶-۱۲-۳۰ | افزودن test runner برای دو Worker | 07dd6043db28a43b34e1ae4543b0d6db4605a65f، 31831f44ce7d753b0bc4100273b5b0fe669cb4b0 | NOT RUN |
| ۲۰۲۶-۱۲-۳۰ | افزودن رابط بازیابی و خروج وب | 224326c45c39d29507b10da4e18e353fb498ff2d، 7a2b3cec56e6042fb8e0e1c44d037bf9f15915f8 | NOT RUN |
| ۲۰۲۶-۱۲-۳۰ | افزودن تست‌های واحد API و User Manager | c2f18ccaa5b1d4d8f0b7a47512f42ab7f3ff1465، 741cf9da8375842920b4ce93f9bb3c0a1e6f7714 | NOT RUN |
| ۲۰۲۶-۱۲-۳۰ | افزودن workflow تست PR | e81d4e66e64783be5132918589f33d031822f6c2 | PASS — run 52639913653؛ ۷/۷ تست |
| ۲۰۲۶-۱۲-۳۰ | اجرای CI پایه مخزن | commit PR: 37b4067f1fd46a08e331ef0d01a62c8dd0f6a724 | PASS — run 52639864138 |
| ۲۰۲۶-۱۲-۳۰ | Cloudflare Workers Builds در PR | commit PR: 37b4067f1fd46a08e331ef0d01a62c8dd0f6a724 | FAIL — علت دقیق از Provider در دسترس نبود؛ نیازمند بررسی جداگانه |
| ۲۰۲۶-۱۲-۳۰ | ایجاد این تاریخچه و نقشه راه جامع | در commit مستندات ثبت می‌شود | مستندات؛ بدون تست اجرایی |

## ۱۰. منابع درون مخزن

- README.md — معرفی پروژه و نحوه اجرا.
- TEST-REPORT.md — گزارش تست‌های Backend و محدودیت پوشش آن‌ها.
- PHASE-3-REPORT.md — milestoneهای Backend، API دستگاه و سخت‌سازی.
- docs/ROADMAP.md در شاخه توسعه وب — دفتر مسیر SafeFamily.
- docs/SAFEFAM-PROGRESS-REPORT-2026-12-28.md در شاخه توسعه وب — گزارش پیشرفت تفصیلی.
- docs/FEATURES-A-N-FOUNDATION.md در شاخه توسعه وب — مرزبندی قابلیت‌ها و معماری.
- cloudflare/safefam-api/src/index.ts — API احراز هویت و دستگاه.
- cloudflare/user-manager/src/index.ts — سرویس کد بازیابی.
- web/app.js و web/index.html — رابط وب.

---

## 2026-12-31 — گزارش تکمیلی فعالیت مهندسی، تغییرات و رخدادهای CI

> دامنه: شاخه `work/devicescope-unified-backend-redesign`  
> این بخش به تاریخچه موجود افزوده شده و جایگزین سوابق قبلی نیست. موارد «پیاده‌سازی‌شده» به معنی ثبت تغییر در شاخه کاری است؛ تا زمان اجرای تست موفق، به معنی تأیید عملیاتی نیست.

### ۱. تغییرات پیاده‌سازی‌شده در این بازه

در ادامه کار روی یکپارچه‌سازی وضعیت دستگاه‌ها و انتقال تدریجی از Worker snapshot به PostgreSQL normalized، تغییرات زیر در شاخه کاری ثبت شده‌اند:

- افزودن عملیات repository و تراکنش PostgreSQL برای صدور pairing code و pair کردن دستگاه.
- قفل‌گذاری ردیف مالک و pairing code هنگام عملیات حساس؛ جلوگیری از مصرف مجدد کد و جایگزینی کدهای استفاده‌نشده قبلی مالک.
- انجام مصرف pairing code و ایجاد دستگاه در یک تراکنش؛ قفل‌گذاری لایسنس فعال انتخاب‌شده پیش از کنترل ظرفیت seat.
- افزودن lookup دستگاه Agent بر اساس token hash و persistence نرمال‌شده برای consent، telemetry buffers، batch IDs، sync history، demo state، emergency state، last-seen و revocation.
- انتقال مسیرهای Hyperdrive مربوط به صدور کد اتصال، pairing و احراز هویت/نوشتن وضعیت Agent به repository دستگاه PostgreSQL.
- انتقال مسیرهای مالک‌محور permissions، emergency start/stop، emergency report، usage report و sync status به repository نرمال‌شده دستگاه.
- اصلاح fallback ذخیره‌سازی Agent در حالت بدون Hyperdrive برای جلوگیری از فراخوانی بازگشتی؛ مسیر fallback اکنون از Worker snapshot موجود استفاده می‌کند.
- افزودن compare-and-set fence بر مبنای token hash به به‌روزرسانی Agent؛ درخواست قدیمی که پیش از revoke احراز هویت شده باشد نمی‌تواند token چرخانده‌شده یا وضعیت revoked را بازنویسی کند.
- اصلاح unpair کردن Agent تا نوشتن بر اساس token hash احراز‌شده اولیه انجام شود و token ذخیره‌شده rotate و دستگاه revoked شود.
- اصلاح lookup دستگاه در محدوده مالک تا رکورد کامل، از جمله وضعیت revoked، بازگردانده شود.
- جلوگیری از اجرای emergency start/stop مالک روی دستگاه revoked.
- توسعه تست‌های repository و route wiring برای ترتیب تراکنش pairing، قفل seat، lookup و persistence Agent، token fencing، مالکیت دستگاه و احراز هویت normalized؛ test doubles نیز با interface گسترش‌یافته هماهنگ شدند.

### ۲. مستندات و ممیزی‌های ثبت‌شده

- ممیزی منبع Worker و ثبت فهرست وابستگی‌های باقیمانده به snapshot در بخش «Snapshot dependency inventory from current Worker source».
- ثبت تصمیم معماری مبنی بر عدم فعال‌سازی عملیاتی Hyperdrive تا انتقال کامل منابع حقیقت و پوشش تست‌ها.
- ثبت نبود `backend/package-lock.json` و نیاز به تولید lockfile واقعی با Node/npm و تغییر نصب CI به `npm ci`.
- ثبت ترتیب مهاجرت دامنه‌های identity/session، recovery، rate limiting، order/license و support؛ حذف snapshot تنها پس از جست‌وجوی سراسری و تست.
- ثبت نیاز به PostgreSQL integration tests برای pairing هم‌زمان، replay/expiry، seat exhaustion، demo reuse و raceهای revoke در برابر Agent write.

### ۳. رخدادهای GitHub Actions و تشخیص مانع Runner

Workflow مورد بررسی: `.github/workflows/phase2.yml` با نام `phase2-verify` و Runner درخواستی `ubuntu-24.04`.

- اجرای ثبت‌شده روی commit `3fc3cba25e8928aa4a1f9b1b5118b74901028cd4`: run `53028620699`، شماره اجرا 606.
- اجرای مجدد attempt 2 از طریق GitHub API پذیرفته شد؛ پاسخ پذیرش درخواست به معنی موفقیت Job نیست.
- وضعیت نهایی run: `completed / failure`.
- Job: `verify`، شناسه `164202921758`، زمان تقریبی اجرا از `20:00:59Z` تا `20:01:02Z`.
- شواهد Job: `runner_id=0`، `runner_name=""`، `runner_group_id=0` و `steps=[]`.
- endpoint مربوط به steps آرایه خالی برگرداند و لاگ Job نیز در دسترس نبود.
- بنابراین این اجرا پیش از تخصیص hosted Runner متوقف شده است؛ هیچ فرمان تست، TypeScript، Prisma، migration یا integration در این run قابل اثبات نیست.
- تغییر آزمایشی label از `ubuntu-24.04` به `ubuntu-22.04` در تلاش تشخیصی قبلی مشکل را حل نکرد و label اصلی بازگردانده شد.
- این شواهد مشکل تخصیص/آماده‌سازی Runner را نشان می‌دهد، اما علت ریشه‌ای دقیق (Billing، spending limit، policy یا اختلال سرویس) را به تنهایی اثبات نمی‌کند.

### ۴. بررسی صفحه Billing ارسالی مالک

- تصویر ارسالی مالک، مبلغ مصرفی 11.52 دلار برای مخزن DeviceScope را نشان می‌داد.
- تصویر مذکور جزئیات ردیف مصرف GitHub Actions، سقف هزینه، اعتبار باقیمانده یا محدودیت پرداخت را نشان نمی‌داد.
- از این تصویر نمی‌توان نتیجه گرفت که سهمیه Actions تمام شده یا محدودیت Billing علت قطعی شکست Runner بوده است.
- هیچ تغییری در بودجه، روش پرداخت یا تنظیمات Billing توسط این فعالیت انجام نشده است.
- بررسی تنظیمات حساب و صفحه Actions settings مالک همچنان خارج از دسترسی مستقیم این نشست است.

### ۵. وضعیت واقعی کارها در پایان این ثبت

| مورد | وضعیت |
|---|---|
| تغییرات repository و routeهای دستگاه/Agent شرح‌داده‌شده در این گزارش | در شاخه کاری commit شده؛ اجرای CI تأیید نشده |
| تست‌های جدید repository و route wiring | اضافه و commit شده؛ اجرا/Pass تأیید نشده |
| آخرین تلاش بررسی‌شده phase2-verify | FAIL پیش از تخصیص Runner |
| Worker unit tests و TypeScript typecheck در آخرین run | NOT EXECUTED / NOT VERIFIED |
| PostgreSQL integration و concurrency tests | NOT RUN |
| backend lockfile و تبدیل CI به npm ci | باقی‌مانده |
| مهاجرت کامل users/sessions/recovery/rate limits/orders/support از snapshot | باقی‌مانده |
| حذف کامل snapshot و تثبیت منبع حقیقت واحد | باقی‌مانده |
| Hyperdrive عملیاتی | غیرفعال؛ فعال‌سازی زودهنگام ممنوع |
| Staging migration/import/reconciliation/rollback | NOT RUN |
| Web E2E و Android E2E | NOT RUN |
| Production merge/deploy | انجام نشده و مجوز جداگانه لازم دارد |

### ۶. رخدادها و تصمیم‌های ایمنی

1. retry شدن workflow با موفقیت API پذیرفته شد، اما Job مجدداً پیش از Runner شکست خورد؛ «پذیرش retry» به اشتباه PASS تلقی نمی‌شود.
2. از تغییر تصادفی Runner label یا دست‌کاری Billing به عنوان workaround خودداری شد.
3. به دلیل نبود محیط Node/npm قابل اجرا، lockfile دست‌ساز یا حدسی تولید نشد.
4. به دلیل وجود snapshot dependencies و نبود تست‌های integration، binding عملیاتی Hyperdrive فعال نشد.
5. هیچ migration واقعی، deploy، merge به main یا تغییر Production انجام نشد.
6. تا زمان رفع مانع Runner و مشاهده لاگ‌های واقعی، نتیجه تست‌های کد نامشخص باقی می‌ماند؛ شکست تخصیص Runner نه اثبات باگ برنامه است و نه اثبات سلامت برنامه.

### ۷. دروازه‌های بعدی اجرا

1. رفع و اثبات تخصیص Runner با یک Job جدید که `runner_id` معتبر و حداقل یک Step ثبت‌شده داشته باشد.
2. اجرای کامل workflow و اصلاح خطاهای واقعی تست/typecheck از روی log.
3. اجرای PostgreSQL integration و concurrency tests روی migration دقیق Prisma.
4. تکمیل انتقال identity/session/recovery، rate limiting، orders/licenses و support به repositoryهای normalized.
5. تولید lockfile معتبر و استفاده از `npm ci`.
6. اجرای staging migration rehearsal، reconciliation و rollback drill.
7. اجرای Web و Android E2E و بازبینی امنیتی نهایی.
8. هرگونه merge به main، تغییر Production، Cloudflare secret/binding و فعال‌سازی عملیاتی فقط در مرحله جداگانه و با مجوز صریح مالک.

**قاعده گزارش‌دهی:** وضعیت این بخش بر اساس commitها، فایل‌های شاخه و پاسخ‌های GitHub API ثبت شده است. هر تست فقط با مشاهده اجرای واقعی و نتیجه صریح آن PASS می‌شود؛ وجود تست در کد یا پذیرفته‌شدن درخواست اجرای مجدد، معیار قبولی نیست.
