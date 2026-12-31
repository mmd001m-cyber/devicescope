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


---

## 11. ممیزی کامل فهرست Commitهای شاخه کاری

> نقطه برش ممیزی: 2026-12-31T20:15:22Z؛ شاخه: `work/devicescope-unified-backend-redesign`. این بخش فقط تاریخچه همین شاخه را پوشش می‌دهد و ادعای پوشش تمام شاخه‌های مخزن ندارد. 334 commit از جدید به قدیم استخراج شده‌اند؛ زمان‌ها UTC هستند.

### 11.1 تعداد بر اساس پیشوند پیام commit

- `docs`: 15
- `test(api)`: 9
- `add native android agent foundation`: 8
- `fix(api)`: 7
- `feat(api)`: 6
- `fix(test)`: 5
- `feat(web)`: 4
- `ci`: 3
- `implement android pairing, consent, usage sync and command polling`: 3
- `ci(cloudflare)`: 3
- `test(auth)`: 3
- `fix api response envelope assertions in postgresql routing tests`: 2
- `test(backend)`: 2
- `feat(backend)`: 2
- `feat(db)`: 2
- `require wrangler with worker previews support`: 2
- `feat(auth)`: 2
- `test(user-manager)`: 2
- `record device migration scope and latest ci infrastructure failure`: 1
- `fail closed on inconsistent device revocation state`: 1
- `document normalized device listing and revocation`: 1
- `test authenticated postgresql device revocation routing`: 1
- `test owner-scoped postgresql device revocation`: 1
- `route device revocation through owner-scoped postgresql update`: 1
- `add owner-scoped postgresql device revocation`: 1
- `document postgresql admin listing and license-aware pairing`: 1
- `test normalized admin orders and active pairing license lookup`: 1
- `update order repository mocks for admin and pairing lookups`: 1
- `use normalized postgresql licenses for pairing and admin orders`: 1
- `add postgresql admin order listing and active license lookup`: 1
- `record latest ci runner allocation failure accurately`: 1
- `match fully qualified owner-scoped order query`: 1
- `complete postgresql order repository test doubles`: 1
- `document normalized postgresql order and license write paths`: 1
- `persist order creation rate-limit state before postgresql insert`: 1
- `test owner-scoped postgresql license redemption`: 1
- `extend order repository test doubles for license redemption`: 1
- `route license redemption through postgresql in hyperdrive mode`: 1
- `add owner-scoped postgresql license redemption`: 1
- `test atomic approval, license idempotency and rejection transitions`: 1
- `extend order route test doubles for transactional approval`: 1
- `use the persisted order term when issuing licenses`: 1
- `calculate license expiry from the locked order term`: 1
- `route admin approval and rejection through postgresql transactions`: 1
- `add atomic postgresql order approval and rejection`: 1
- `test authenticated postgresql payment reference routing`: 1
- `tighten order repository sql and quote assertions`: 1
- `update order route mocks for postgresql write repository`: 1
- `test normalized order creation, quote and payment transitions`: 1
- `route order creation, quotes and payment references through postgresql`: 1
- `add transactional normalized order creation and payment submission`: 1
- `document normalized postgresql order reads`: 1
- `guard order amount precision when mapping postgresql values`: 1
- `test normalized order api routing`: 1
- `join normalized licenses for order license ids`: 1
- `read account orders from normalized postgresql`: 1
- `test owner-scoped postgresql order reads`: 1
- `add normalized postgresql order repository`: 1
- `record current ci runner failure state`: 1
- `document normalized license read path and ci limitation`: 1
- `test normalized license api routing`: 1
- `test owner-scoped postgresql license reads`: 1
- `add normalized postgresql license repository`: 1
- `read account licenses from normalized postgresql`: 1
- `update staging runbook for normalized device list read`: 1
- `document first normalized postgresql device read path`: 1
- `test normalized postgresql device route and fail-closed behavior`: 1
- `make normalized device repository injectable for route tests`: 1
- `route authenticated device list through normalized postgresql when configured`: 1
- `test owner-scoped normalized postgresql device reads`: 1
- `add owner-scoped normalized postgresql device repository`: 1
- `record latest runner failure and staging export safeguards`: 1
- `test staging-only state export boundary`: 1
- `update migration safeguards and current ci runner status`: 1
- `document staging-only export environment guard`: 1
- `declare staging environment for guarded state export`: 1
- `restrict state export endpoint to staging environment`: 1
- `require a completely empty database before state import`: 1
- `verify legacy password reset state survives import`: 1
- `add legacy password reset migration fixture`: 1
- `preserve password reset requirements during state import`: 1
- `record latest github actions runner allocation failure`: 1
- `correct migration runbook sequence and clarify hyperdrive cutover state`: 1
- `record hyperdrive bridge, new tests and current github runner allocation blocker`: 1
- `run strict typescript checks for worker persistence integration`: 1
- `configure strict worker typescript checking`: 1
- `add strict typescript validation for worker and regression tests`: 1
- `test worker postgresql persistence routing and fail-closed cutover guard`: 1
- `make postgresql persistence injectable for deterministic fail-closed tests`: 1
- `update postgresql integration status to reflect fail-closed hyperdrive bridge`: 1
- `document hyperdrive binding and transitional json persistence behavior`: 1
- `add checksum corruption regression test`: 1
- `verify imported postgresql compatibility snapshot and checksum`: 1
- `test canonical checksum verification for postgresql state reads`: 1
- `seed the postgresql compatibility snapshot and canonical checksum during import`: 1
- `verify canonical snapshot checksums on every postgresql state read`: 1
- `restore durable object fallback in the persistence adapter`: 1
- `route all state writes through the selected persistence adapter`: 1
- `wire optional hyperdrive postgresql snapshot persistence with fail-closed reads and writes`: 1
- `enable node.js compatibility for the hyperdrive postgresql driver`: 1
- `add supported node-postgres driver for cloudflare hyperdrive`: 1
- `test postgresql state adapter and fail-closed configuration`: 1
- `add fail-closed hyperdrive postgresql state adapter`: 1
- `create postgresql state snapshot bridge table`: 1
- `add postgresql snapshot table for a controlled worker storage bridge`: 1
- `record migration importer fixture and runner allocation blocker`: 1
- `link secure staging migration runbook from readme`: 1
- `add secure staging state migration and rollback runbook`: 1
- `verify imported sync history compatibility payload`: 1
- `preserve legacy sync summaries as json without invented batch ids`: 1
- `add json sync history compatibility column`: 1
- `preserve legacy sync history without fabricating batch identifiers`: 1
- `mark synthetic verification accounts as password-reset required`: 1
- `mark empty-salt ci demo account as requiring password reset`: 1
- `validate device token hashes and account identifiers before migration`: 1
- `gate snapshot import on completed migration`: 1
- `run import fixture before seed and account for imported events in idempotency check`: 1
- `exercise snapshot dry-run, transactional import and privacy-safe post-import verification in ci`: 1
- `add post-import database verification script`: 1
- `add post-import verification for migrated worker state`: 1
- `add non-sensitive worker snapshot fixture for migration tests`: 1
- `fix importer source formatting and enforce export snapshot validation`: 1
- `require signed-off export format and validate snapshot identities before import`: 1
- `document one-time protected staging snapshot export`: 1
- `document opt-in snapshot export and privacy-safe import defaults`: 1
- `test gated state export and recovery secret exclusion`: 1
- `add opt-in admin-only staging snapshot export`: 1
- `update migration readiness and current ci verification status`: 1
- `document guarded staging import workflow`: 1
- `prevent committing private worker state snapshots`: 1
- `add explicit staging state import command`: 1
- `add guarded dry-run and transactional worker state import for staging`: 1
- `match database defaults to prisma schema after legacy backfill`: 1
- `align deterministic demo seed with worker account identity`: 1
- `update database verification fixtures for username-based accounts`: 1
- `remove unnecessary migration index`: 1
- `complete schema relations and legacy account reset flag`: 1
- `add postgresql migration aligning schema with worker accounts and commerce`: 1
- `align postgresql schema with the live worker account and commerce contract`: 1
- `record ci verification boundary for device revocation change`: 1
- `document owner-controlled device revocation`: 1
- `run non-apk ci against completed web and device api work`: 1
- `test owner device revocation and agent token invalidation`: 1
- `add device revoke action to the authenticated web panel`: 1
- `add owner-authorized device revocation endpoint`: 1
- `record successful non-apk ci verification`: 1
- `clarify privacy and tenant regression coverage`: 1
- `update non-apk status with session and sos safeguards`: 1
- `scope ci to non-apk verification as requested`: 1
- `fix javascript newline in account session action`: 1
- `test sos consent enforcement and duplicate event handling`: 1
- `require activity consent and idempotency for sos test events`: 1
- `bind restored session identity to the account panel field`: 1
- `wire account identity and logout-all control to live api`: 1
- `expose account-wide session revocation in the web panel`: 1
- `refresh project readme with current architecture and setup`: 1
- `document non-apk implementation status and operational blockers`: 1
- `add regression tests for api authentication and tenant boundaries`: 1
- `clarify implemented web features and remove misleading placeholders`: 1
- `validate preinstalled android sdk without reinstalling tools`: 1
- `use preinstalled ubuntu android sdk directly in ci`: 1
- `install android 35 sdk packages before gradle build`: 1
- `clear queued usage when server consent or os access is disabled`: 1
- `discard queued app usage immediately when owner revokes consent`: 1
- `add android debug apk build verification to ci`: 1
- `run cloudflare worker consent regression tests in ci`: 1
- `test sync rejects pre-consent activity events`: 1
- `reject sync events captured before latest consent`: 1
- `test concurrent consent decisions and latest state`: 1
- `verify location history respects consent start time`: 1
- `reject location events recorded before latest consent`: 1
- `retry transient postgresql serialization conflicts`: 1
- `test deterministic ordering of rapid consent changes`: 1
- `harden consent ordering and transactional isolation`: 1
- `test(web)`: 1
- `complete consented emergency location, commerce and messaging workflows

* android`: 1
- `add owner-controlled emergency stop controls

* feat(api)`: 1
- `merge pull request #1 from mmd001m-cyber/work/auth-flow-hardening

harden authentication and add consent-gated android device agent`: 1
- `serialize staging preview deployments and end-to-end runs`: 1
- `align android api contract with implemented agent and remaining boundaries`: 1
- `tune account and pairing rate limits for repeatable staging validation`: 1
- `fix one-shot json parsing in consent revocation test`: 1
- `verify usage report hides historical app summaries after consent revocation`: 1
- `stop collection when usage access is revoked while app is foregrounded`: 1
- `include foreground sessions that span the start of an hourly reporting window`: 1
- `allow usagestats aggregation to settle before syncing completed hour`: 1
- `avoid splitting foreground duration on same-app activity transitions`: 1
- `document secure device unpair and token revocation`: 1
- `make device unpair revoke its server token even after offline retry`: 1
- `complete offline-safe unpair after server revocation`: 1
- `test server-side device unpair and token invalidation`: 1
- `add authenticated device unpair and server-side token revocation`: 1
- `configure android sdk action with explicit sdk packages`: 1
- `clarify retention semantics after consent revocation`: 1
- `assert retention of historical records while revoked consent blocks new uploads`: 1
- `fix android sdk setup in ci runner`: 1
- `add android agent debug apk build workflow`: 1
- `document immediate activity record deletion on consent revocation`: 1
- `align revocation test with immediate activity data deletion`: 1
- `resume agent polling on app start and correct status rendering`: 1
- `automatically revoke activity consent when android usage access is removed`: 1
- `aggregate foreground app time from android usageevents`: 1
- `add app usage report section to the device panel`: 1
- `connect device panel to consent-gated app usage summaries`: 1
- `document app usage report endpoint`: 1
- `test consent-gated app usage summaries for the user panel`: 1
- `expose consent-gated app usage summaries to the user panel`: 1
- `document android agent consent, activity sync, and emergency api contract`: 1
- `verify revocation blocks new uploads while retention applies to prior records`: 1
- `fix emergency report test request method`: 1
- `test app usage consent, emergency polling, and revocation`: 1
- `enable consent-gated app usage sync and emergency command polling`: 1
- `capture panel registration errors in e2e diagnostics`: 1
- `clarify the single rotated recovery code in ui`: 1
- `deploy staging api before running panel e2e`: 1
- `smoke-test the active staging worker after deployment`: 1
- `deploy user manager before api and smoke-test recovery`: 1
- `align cloudflare smoke tests with single recovery code`: 1
- `update user manager tests for single recovery code`: 1
- `update auth tests for single recovery code`: 1
- `test the single-code recovery contract`: 1
- `update registration and recovery for one recovery code`: 1
- `simplify recovery ui to one code`: 1
- `validate one recovery code across account lifecycle`: 1
- `use a single recovery credential per account`: 1
- `deploy pages preview before browser e2e and test branch alias`: 1
- `fix pages api proxy to deployed staging worker`: 1
- `deploy tested safefam api changes only to isolated staging worker`: 1
- `verify real paired device token and user manager health in preview`: 1
- `test theft panel visibility and token checker in current preview`: 1
- `add safe device bearer-token verification page`: 1
- `port authenticated emergency reporting api`: 1
- `port emergency reporting client workflows`: 1
- `port theft emergency ui and remove public admin access`: 1
- `ci(panel)`: 1
- `test(panel)`: 1
- `fix(panel)`: 1
- `feat(pages)`: 1
- `smoke-test the latest deployed preview version`: 1
- `smoke-test the stable latest-branch preview url`: 1
- `use cloudflare workers-supported pbkdf2 iteration limit`: 1
- `smoke-test the latest api preview deployment`: 1
- `validate wrapped health payload in preview smoke test`: 1
- `assert preview health verifies user manager connectivity`: 1
- `test user manager internal health probe`: 1
- `test health probe against user manager service binding`: 1
- `make api health probe verify the isolated user manager service binding`: 1
- `add authenticated internal health probe for user manager service`: 1
- `smoke-test the latest isolated preview deployment url`: 1
- `log sanitized internal errors for preview diagnostics`: 1
- `expose preview registration error body for diagnosis`: 1
- `add diagnostics for failing cloudflare preview health probe`: 1
- `add end-to-end smoke tests for isolated cloudflare branch preview`: 1
- `use filesystem-safe names for worker build artifacts`: 1
- `test service entrypoint routing to user manager durable object`: 1
- `route internal user manager service requests to its durable object`: 1
- `publish compiled worker bundles from preview validation ci`: 1
- `add isolated durable object binding to worker previews`: 1
- `configure isolated user manager service for worker previews`: 1
- `cover account lock during committed recovery`: 1
- `keep account reserved until recovery is finalized`: 1
- `exercise recovery commit stage in api tests`: 1
- `correct uncommitted reservation expiry expectation`: 1
- `test committed recovery retries beyond reservation expiry`: 1
- `commit recovery reservation before finalizing credentials`: 1
- `harden recovery operation commit and retry lifecycle`: 1
- `fix(cloudflare)`: 1
- `fix(web)`: 1
- `test(recovery)`: 1
- `feat(recovery)`: 1
- `fix(user-manager)`: 1
- `phase 2`: 1

### 11.2 فهرست کامل commitها

| زمان UTC | Commit | پیام |
|---|---|---|
| 2026-12-31T20:15:22Z | [`5e4c22ae35a5`](https://github.com/mmd001m-cyber/devicescope/commit/5e4c22ae35a51b712207277ad2ba3d226f7bbe16) | docs: complete engineering change history and CI incident log |
| 2026-12-31T19:52:18Z | [`3fc3cba25e89`](https://github.com/mmd001m-cyber/devicescope/commit/3fc3cba25e8928aa4a1f9b1b5118b74901028cd4) | docs: inventory remaining worker snapshot dependencies |
| 2026-12-31T19:51:47Z | [`36816289d4fc`](https://github.com/mmd001m-cyber/devicescope/commit/36816289d4fc5bdb4baf97d569ff6d9ef2fbdb4c) | docs: record confirmed runner allocation failure |
| 2026-12-31T19:44:08Z | [`c58927312849`](https://github.com/mmd001m-cyber/devicescope/commit/c589273128491f7e9471bbcbe6198a98ba8670ac) | docs: record hosted runner diagnostic and remaining persistence boundary |
| 2026-12-31T19:43:57Z | [`79b0b7e7481d`](https://github.com/mmd001m-cyber/devicescope/commit/79b0b7e7481dae0f061024ca0397c3a366486484) | ci: restore project runner after hosted runner allocation diagnostic |
| 2026-12-31T19:43:28Z | [`c88657b6d56a`](https://github.com/mmd001m-cyber/devicescope/commit/c88657b6d56a7f680e58a3f58aebd46d6f646649) | ci: use stable ubuntu 22.04 hosted runner for phase2 verification |
| 2026-12-31T19:28:46Z | [`ec15309ac2e0`](https://github.com/mmd001m-cyber/devicescope/commit/ec15309ac2e0a033ed11b15ff765b364e76e4d24) | test(api): align normalized repository mock parameter types |
| 2026-12-31T19:28:17Z | [`9ad20be8a49e`](https://github.com/mmd001m-cyber/devicescope/commit/9ad20be8a49e6f03f8c8ee445a067a0aee1b06e3) | docs: record follow-up hardening and verification gates |
| 2026-12-31T19:28:05Z | [`65b434f3dc90`](https://github.com/mmd001m-cyber/devicescope/commit/65b434f3dc90c44ab12c795ddac2b7b7822d4e36) | fix(test): use valid bearer token format |
| 2026-12-31T19:27:59Z | [`de7c72a19318`](https://github.com/mmd001m-cyber/devicescope/commit/de7c72a1931850a90bbc4e35647fbc20b9dd148d) | test(api): inject snapshot store in Hyperdrive route tests |
| 2026-12-31T19:27:51Z | [`fbcabcdf480a`](https://github.com/mmd001m-cyber/devicescope/commit/fbcabcdf480a4a912d870ef71a6daedf5162601a) | test(api): cover normalized pairing and agent route wiring |
| 2026-12-31T19:27:39Z | [`a374a26fbc5f`](https://github.com/mmd001m-cyber/devicescope/commit/a374a26fbc5f651ef418939c61d1691ef88d59bc) | fix(api): reject emergency control changes on revoked devices |
| 2026-12-31T19:27:33Z | [`2f404f209bee`](https://github.com/mmd001m-cyber/devicescope/commit/2f404f209beeb90e6f7506b2d4053e6f0834596a) | fix(test): correct token-hash SQL regex escape |
| 2026-12-31T19:27:24Z | [`9fadac128484`](https://github.com/mmd001m-cyber/devicescope/commit/9fadac12848466c02d9df6e17538cb6c4b45aea2) | test(api): update PostgreSQL device repository mocks |
| 2026-12-31T19:27:06Z | [`c336d2897cf2`](https://github.com/mmd001m-cyber/devicescope/commit/c336d2897cf2d33c59858da9342be2e94dbbdb1a) | test(api): cover owner lookup and agent revocation race fencing |
| 2026-12-31T19:27:00Z | [`200f575af5c9`](https://github.com/mmd001m-cyber/devicescope/commit/200f575af5c9a7671744e7ea59c619f6caecff1a) | fix(test): repair pairing mock and assert revocation race guard |
| 2026-12-31T19:26:52Z | [`1596bde4e5a9`](https://github.com/mmd001m-cyber/devicescope/commit/1596bde4e5a9f38739de7ad6a6789a5fc74ba69c) | fix(api): preserve authenticated token for guarded agent writes |
| 2026-12-31T19:26:47Z | [`e12d5dbe0a52`](https://github.com/mmd001m-cyber/devicescope/commit/e12d5dbe0a526226fa0019e9fc6053ed56eb5711) | fix(api): guard agent writes against concurrent revocation |
| 2026-12-31T19:26:40Z | [`c0f8e1a0eae6`](https://github.com/mmd001m-cyber/devicescope/commit/c0f8e1a0eae6ecf4d79844e27c24a620f314e5af) | fix(api): prevent recursive fallback device persistence |
| 2026-12-31T19:21:49Z | [`9b9ba8f2e873`](https://github.com/mmd001m-cyber/devicescope/commit/9b9ba8f2e873c4c7c1ffd9daaa1df364a91ccac7) | docs: update normalized device route completion status |
| 2026-12-31T19:21:44Z | [`cc39d8b2e619`](https://github.com/mmd001m-cyber/devicescope/commit/cc39d8b2e619d9830ed33ae9a709c093fe5a41b0) | fix(api): make normalized device persistence casts explicit |
| 2026-12-31T19:21:35Z | [`cf8649f98bd4`](https://github.com/mmd001m-cyber/devicescope/commit/cf8649f98bd48ddbb76cf92ede7841e283e66d94) | feat(api): route owner device controls through PostgreSQL |
| 2026-12-31T19:21:28Z | [`e773e4afa585`](https://github.com/mmd001m-cyber/devicescope/commit/e773e4afa5850bada6cc1f9675e4e5b417fc042a) | feat(api): add owner-scoped normalized device lookup |
| 2026-12-31T19:21:13Z | [`d1704162f526`](https://github.com/mmd001m-cyber/devicescope/commit/d1704162f5260ac41352cbdcac4ef06469284220) | docs: record transactional pairing and agent persistence progress |
| 2026-12-31T19:21:04Z | [`5d1f8143d4fe`](https://github.com/mmd001m-cyber/devicescope/commit/5d1f8143d4fe86724799d404c6cfe2ae444f5330) | fix(api): make normalized agent state cast explicit |
| 2026-12-31T19:20:54Z | [`8dabd17adb1e`](https://github.com/mmd001m-cyber/devicescope/commit/8dabd17adb1e42adbae11dff84e3e0f35ec01300) | test(api): cover normalized agent authentication and state persistence |
| 2026-12-31T19:20:47Z | [`0b9c683644fc`](https://github.com/mmd001m-cyber/devicescope/commit/0b9c683644fc270e166995a65b9966316c3d2a54) | feat(api): authenticate and persist agent state from normalized devices |
| 2026-12-31T19:20:41Z | [`a64436fd1567`](https://github.com/mmd001m-cyber/devicescope/commit/a64436fd156706f33aa10468dc65fe55cb7e2f77) | feat(api): persist agent device state in PostgreSQL |
| 2026-12-31T19:20:21Z | [`33e3f8b9ea53`](https://github.com/mmd001m-cyber/devicescope/commit/33e3f8b9ea53c93de016147ede16e34c5aee0f35) | fix(test): correct pairing transaction mock syntax |
| 2026-12-31T19:20:16Z | [`1c0de7f48753`](https://github.com/mmd001m-cyber/devicescope/commit/1c0de7f4875368cd3b42c6e82604d186f575f020) | test(api): cover transactional PostgreSQL device pairing |
| 2026-12-31T19:20:02Z | [`a68bee1c73b0`](https://github.com/mmd001m-cyber/devicescope/commit/a68bee1c73b0dcce4ca8e10a730e3ee6eba0019e) | feat(api): route device pairing through atomic PostgreSQL transactions |
| 2026-12-31T19:19:53Z | [`00e0b588a417`](https://github.com/mmd001m-cyber/devicescope/commit/00e0b588a417faecf2b010bd8b3c0cc1a898fc16) | feat(api): add transactional PostgreSQL device pairing |
| 2026-12-31T19:10:52Z | [`0e2e62c70aa2`](https://github.com/mmd001m-cyber/devicescope/commit/0e2e62c70aa2394c1d359b4d21250b9f3e33febf) | docs: record engineering audit and hyperdrive consistency blockers |
| 2026-12-31T19:02:02Z | [`83dd09b59a85`](https://github.com/mmd001m-cyber/devicescope/commit/83dd09b59a85d552ff717806bf433f9f35799e42) | docs: add comprehensive engineering execution status and roadmap |
| 2026-12-31T18:28:48Z | [`9ee7cc5474ca`](https://github.com/mmd001m-cyber/devicescope/commit/9ee7cc5474cab0c709406b5e195ab058e1e4c815) | docs: add comprehensive DeviceScope master roadmap |
| 2026-12-31T18:14:47Z | [`28d02a9acc36`](https://github.com/mmd001m-cyber/devicescope/commit/28d02a9acc3633582d24c7f4b1027c3728784780) | Record device migration scope and latest CI infrastructure failure |
| 2026-12-31T18:14:15Z | [`225797842e2d`](https://github.com/mmd001m-cyber/devicescope/commit/225797842e2d7e5ee97537302959d431dff5a42e) | Fail closed on inconsistent device revocation state |
| 2026-12-31T18:13:48Z | [`8350fc9ac8c4`](https://github.com/mmd001m-cyber/devicescope/commit/8350fc9ac8c4895e88ff6312a40bf2e9ab427ae3) | Document normalized device listing and revocation |
| 2026-12-31T18:13:35Z | [`0532849cb760`](https://github.com/mmd001m-cyber/devicescope/commit/0532849cb760774eb29ae61fa8fe72268330cbee) | Test authenticated PostgreSQL device revocation routing |
| 2026-12-31T18:13:13Z | [`af87064a51f3`](https://github.com/mmd001m-cyber/devicescope/commit/af87064a51f379f39bbaa656e79b4ed17de39bb1) | Test owner-scoped PostgreSQL device revocation |
| 2026-12-31T18:13:06Z | [`796b0b4c56c5`](https://github.com/mmd001m-cyber/devicescope/commit/796b0b4c56c51f48f84b1bc64e7b089b2c7ed573) | Route device revocation through owner-scoped PostgreSQL update |
| 2026-12-31T18:12:59Z | [`30fa9e8b061a`](https://github.com/mmd001m-cyber/devicescope/commit/30fa9e8b061ab87a12f31ea78dc21405b81b9098) | Add owner-scoped PostgreSQL device revocation |
| 2026-12-31T18:05:14Z | [`90f318496a20`](https://github.com/mmd001m-cyber/devicescope/commit/90f318496a206d87b33fbb0119baec85db51c8c1) | Document PostgreSQL admin listing and license-aware pairing |
| 2026-12-31T18:05:02Z | [`97ba75d0be02`](https://github.com/mmd001m-cyber/devicescope/commit/97ba75d0be02989c9bc54014535b1cde638cb0b7) | Test normalized admin orders and active pairing license lookup |
| 2026-12-31T18:04:52Z | [`6149a3f1aef7`](https://github.com/mmd001m-cyber/devicescope/commit/6149a3f1aef7b6c95c7e85fe4d6c0367c982deed) | Update order repository mocks for admin and pairing lookups |
| 2026-12-31T18:04:43Z | [`50c02071442f`](https://github.com/mmd001m-cyber/devicescope/commit/50c02071442f47f278cae750c0ce6646685a4163) | Use normalized PostgreSQL licenses for pairing and admin orders |
| 2026-12-31T18:04:29Z | [`f023a0b1842e`](https://github.com/mmd001m-cyber/devicescope/commit/f023a0b1842e3f99f038c5c9b834c825c7d26df4) | Add PostgreSQL admin order listing and active license lookup |
| 2026-12-31T18:03:42Z | [`9e345dff7697`](https://github.com/mmd001m-cyber/devicescope/commit/9e345dff7697ebc9e074fe65aac859fd912b91f8) | Record latest CI runner allocation failure accurately |
| 2026-12-31T18:03:11Z | [`e021b77ecf52`](https://github.com/mmd001m-cyber/devicescope/commit/e021b77ecf5293de07ce5f052be58db834dabe2f) | Match fully qualified owner-scoped order query |
| 2026-12-31T18:02:44Z | [`cb6a65f37075`](https://github.com/mmd001m-cyber/devicescope/commit/cb6a65f370754d5b84b63c77c282e150a07cc7a2) | Complete PostgreSQL order repository test doubles |
| 2026-12-31T18:02:11Z | [`da7a133702a3`](https://github.com/mmd001m-cyber/devicescope/commit/da7a133702a3ff783edde5a9e047e7cca023768c) | Document normalized PostgreSQL order and license write paths |
| 2026-12-31T18:01:59Z | [`d7cd92a8363e`](https://github.com/mmd001m-cyber/devicescope/commit/d7cd92a8363e5770b4a9ea8561d034c0c3e1a232) | Persist order creation rate-limit state before PostgreSQL insert |
| 2026-12-31T18:01:50Z | [`5b4dde6c6eec`](https://github.com/mmd001m-cyber/devicescope/commit/5b4dde6c6eecaa8d48a4b4ad4ba376b17d3b1e7b) | Test owner-scoped PostgreSQL license redemption |
| 2026-12-31T18:01:47Z | [`5c1d5488eb33`](https://github.com/mmd001m-cyber/devicescope/commit/5c1d5488eb332e08fa5431a690dc0d7e127ee5da) | Extend order repository test doubles for license redemption |
| 2026-12-31T18:01:35Z | [`4c81c16cbb4b`](https://github.com/mmd001m-cyber/devicescope/commit/4c81c16cbb4b63438d3301b4fa5ae974abdbbe5d) | Route license redemption through PostgreSQL in Hyperdrive mode |
| 2026-12-31T18:01:22Z | [`a1a23c439fe9`](https://github.com/mmd001m-cyber/devicescope/commit/a1a23c439fe9451436f0afa46e25ec254a40417c) | Add owner-scoped PostgreSQL license redemption |
| 2026-12-31T18:00:54Z | [`774fdfb678b8`](https://github.com/mmd001m-cyber/devicescope/commit/774fdfb678b889d4f8a17e3402d46602f75b0ff4) | Test atomic approval, license idempotency and rejection transitions |
| 2026-12-31T18:00:51Z | [`3eec10e52c93`](https://github.com/mmd001m-cyber/devicescope/commit/3eec10e52c93be79f83c274eabaf8b2bd26b9684) | Extend order route test doubles for transactional approval |
| 2026-12-31T18:00:31Z | [`085932a74b02`](https://github.com/mmd001m-cyber/devicescope/commit/085932a74b020607944bbe326f5f041e2208ab28) | Use the persisted order term when issuing licenses |
| 2026-12-31T18:00:22Z | [`bac179d782b6`](https://github.com/mmd001m-cyber/devicescope/commit/bac179d782b63f26d1406ed0baae912d352753b4) | Calculate license expiry from the locked order term |
| 2026-12-31T18:00:10Z | [`864fd7a138d9`](https://github.com/mmd001m-cyber/devicescope/commit/864fd7a138d987d2feb1e1f6239b04db321cd74c) | Route admin approval and rejection through PostgreSQL transactions |
| 2026-12-31T17:59:51Z | [`796a2976fc90`](https://github.com/mmd001m-cyber/devicescope/commit/796a2976fc90bc6adcb38f9990bbaef19ea0a583) | Add atomic PostgreSQL order approval and rejection |
| 2026-12-31T17:59:29Z | [`6b17c3f03ada`](https://github.com/mmd001m-cyber/devicescope/commit/6b17c3f03adab1f8857122e722804cc5c2106beb) | Test authenticated PostgreSQL payment reference routing |
| 2026-12-31T17:59:17Z | [`8394be8ff42e`](https://github.com/mmd001m-cyber/devicescope/commit/8394be8ff42eb5337c11b1105c7bfd4c441ac1a5) | Tighten order repository SQL and quote assertions |
| 2026-12-31T17:59:02Z | [`351d73b18f22`](https://github.com/mmd001m-cyber/devicescope/commit/351d73b18f223a7b7770e1e39eef2eabc9a8f4fe) | Update order route mocks for PostgreSQL write repository |
| 2026-12-31T17:58:51Z | [`cb24fa5d6959`](https://github.com/mmd001m-cyber/devicescope/commit/cb24fa5d69593a857261bd3cd2da2a7b705c21b5) | Test normalized order creation, quote and payment transitions |
| 2026-12-31T17:58:28Z | [`8aae7bbdf1cf`](https://github.com/mmd001m-cyber/devicescope/commit/8aae7bbdf1cfff1e2a715c59c51a7963cc60a6a2) | Route order creation, quotes and payment references through PostgreSQL |
| 2026-12-31T17:58:04Z | [`1c5290c9ee81`](https://github.com/mmd001m-cyber/devicescope/commit/1c5290c9ee81bdfb1855603177e0892ade653967) | Add transactional normalized order creation and payment submission |
| 2026-12-31T17:53:05Z | [`2fbaae8ed058`](https://github.com/mmd001m-cyber/devicescope/commit/2fbaae8ed058db271618eb7a47728ee11d2d3d8f) | Document normalized PostgreSQL order reads |
| 2026-12-31T17:52:53Z | [`c5c8da99f9de`](https://github.com/mmd001m-cyber/devicescope/commit/c5c8da99f9de5204b62d3a2150ed18bf56225955) | Guard order amount precision when mapping PostgreSQL values |
| 2026-12-31T17:52:41Z | [`2077ac60997a`](https://github.com/mmd001m-cyber/devicescope/commit/2077ac60997a6e458f898827e675d8a5e2a066a2) | Test normalized order API routing |
| 2026-12-31T17:52:27Z | [`1349614f12a5`](https://github.com/mmd001m-cyber/devicescope/commit/1349614f12a5253c1d964be991c729c895321ebf) | Join normalized licenses for order license IDs |
| 2026-12-31T17:52:12Z | [`3b3b8b58f93f`](https://github.com/mmd001m-cyber/devicescope/commit/3b3b8b58f93ff82fe5cd0a75a6a71858796c8dbf) | Read account orders from normalized PostgreSQL |
| 2026-12-31T17:52:01Z | [`d2f05e0931bd`](https://github.com/mmd001m-cyber/devicescope/commit/d2f05e0931bd6fa9bb8347e164eae58f9c160248) | Test owner-scoped PostgreSQL order reads |
| 2026-12-31T17:51:59Z | [`3b28eae88e9e`](https://github.com/mmd001m-cyber/devicescope/commit/3b28eae88e9e3d6158fd1f9181d005896b93d92c) | Add normalized PostgreSQL order repository |
| 2026-12-31T17:30:46Z | [`72554a8d2288`](https://github.com/mmd001m-cyber/devicescope/commit/72554a8d22882e7d0c1a1e25f53878b8a099bbff) | Record current CI runner failure state |
| 2026-12-31T17:30:21Z | [`10fd16bd3084`](https://github.com/mmd001m-cyber/devicescope/commit/10fd16bd30849b30412447470e7ce39eb417bebc) | Fix API response envelope assertions in PostgreSQL routing tests |
| 2026-12-31T17:30:18Z | [`ec726354ed99`](https://github.com/mmd001m-cyber/devicescope/commit/ec726354ed997f9df6d2a3343e78128d07fe746a) | Fix API response envelope assertions in PostgreSQL routing tests |
| 2026-12-31T17:29:47Z | [`09c1195f2d39`](https://github.com/mmd001m-cyber/devicescope/commit/09c1195f2d39800e47a44be00aa7ba770121f4bf) | Document normalized license read path and CI limitation |
| 2026-12-31T17:29:33Z | [`34db6c7f8b16`](https://github.com/mmd001m-cyber/devicescope/commit/34db6c7f8b164b61a19a3b2fe0f4512610bc862a) | Test normalized license API routing |
| 2026-12-31T17:29:19Z | [`a1236875aa0c`](https://github.com/mmd001m-cyber/devicescope/commit/a1236875aa0ca22f2b924f153a36b16b9a033a1d) | Test owner-scoped PostgreSQL license reads |
| 2026-12-31T17:29:17Z | [`692eda8b8348`](https://github.com/mmd001m-cyber/devicescope/commit/692eda8b8348d43521b9d95fe8ba8916f01e4836) | Add normalized PostgreSQL license repository |
| 2026-12-31T17:28:59Z | [`565ed7e96784`](https://github.com/mmd001m-cyber/devicescope/commit/565ed7e96784f7b3ae2a506badc683565ad6a426) | Read account licenses from normalized PostgreSQL |
| 2026-12-31T17:20:54Z | [`41ef46471543`](https://github.com/mmd001m-cyber/devicescope/commit/41ef464715435958866e1638fd2fb147e22ceaff) | Update staging runbook for normalized device list read |
| 2026-12-31T17:20:51Z | [`1a0fa3ce7e30`](https://github.com/mmd001m-cyber/devicescope/commit/1a0fa3ce7e307a4d0407e54503fbbadfd5d6ca1a) | Document first normalized PostgreSQL device read path |
| 2026-12-31T17:20:13Z | [`d5f76bba1c52`](https://github.com/mmd001m-cyber/devicescope/commit/d5f76bba1c5293e791e117e09c83d318b0abd96d) | Test normalized PostgreSQL device route and fail-closed behavior |
| 2026-12-31T17:19:53Z | [`62d54db57703`](https://github.com/mmd001m-cyber/devicescope/commit/62d54db57703916e1467414ece40ddc91840678c) | Make normalized device repository injectable for route tests |
| 2026-12-31T17:19:38Z | [`f0fd68824fe3`](https://github.com/mmd001m-cyber/devicescope/commit/f0fd68824fe3188cde46af970ce6935296ebc46a) | Route authenticated device list through normalized PostgreSQL when configured |
| 2026-12-31T17:19:25Z | [`54525b10af67`](https://github.com/mmd001m-cyber/devicescope/commit/54525b10af674e251aa262a6185f771e8869acef) | Test owner-scoped normalized PostgreSQL device reads |
| 2026-12-31T17:19:10Z | [`a4b1bf5de968`](https://github.com/mmd001m-cyber/devicescope/commit/a4b1bf5de968ab77fc3bff0cf30a404c6d9ddc03) | Add owner-scoped normalized PostgreSQL device repository |
| 2026-12-31T17:13:13Z | [`b13c66f0648e`](https://github.com/mmd001m-cyber/devicescope/commit/b13c66f0648ee8481d0597aacae7c170d3018436) | Record latest runner failure and staging export safeguards |
| 2026-12-31T17:12:32Z | [`616ed61659dc`](https://github.com/mmd001m-cyber/devicescope/commit/616ed61659dc834d878009227f95551b0c3520f5) | Test staging-only state export boundary |
| 2026-12-31T17:12:21Z | [`529c75d6f981`](https://github.com/mmd001m-cyber/devicescope/commit/529c75d6f981e0c335048ad8071c0509e36cd843) | Update migration safeguards and current CI runner status |
| 2026-12-31T17:12:18Z | [`58d275b9e532`](https://github.com/mmd001m-cyber/devicescope/commit/58d275b9e532a63808ba45ff6f5887200b2b6402) | Document staging-only export environment guard |
| 2026-12-31T17:12:04Z | [`c7e96bd04f34`](https://github.com/mmd001m-cyber/devicescope/commit/c7e96bd04f3454714d7bba1236000b0cf0e4f750) | Declare staging environment for guarded state export |
| 2026-12-31T17:11:59Z | [`5715ff1b6f15`](https://github.com/mmd001m-cyber/devicescope/commit/5715ff1b6f15fa5c499faf2ae255486449546ff4) | Restrict state export endpoint to staging environment |
| 2026-12-31T17:11:54Z | [`90d4337c1011`](https://github.com/mmd001m-cyber/devicescope/commit/90d4337c1011b39a3a12bd0f9e84b91b0645efcd) | Require a completely empty database before state import |
| 2026-12-31T17:11:19Z | [`7458347f8d70`](https://github.com/mmd001m-cyber/devicescope/commit/7458347f8d704a8c49966c401ce20c22ee42b199) | Verify legacy password reset state survives import |
| 2026-12-31T17:11:15Z | [`d9fb9292099c`](https://github.com/mmd001m-cyber/devicescope/commit/d9fb9292099cf5d70ce4a54c2eed845c98bff3be) | Add legacy password reset migration fixture |
| 2026-12-31T17:11:08Z | [`7d4a0e2faa1f`](https://github.com/mmd001m-cyber/devicescope/commit/7d4a0e2faa1fb479d1da9d6b4c2b5c8d65c86524) | Preserve password reset requirements during state import |
| 2026-12-31T16:57:36Z | [`63d70e3d7e1c`](https://github.com/mmd001m-cyber/devicescope/commit/63d70e3d7e1c8c887db7198ef314c24172e0fdf7) | Record latest GitHub Actions runner allocation failure |
| 2026-12-31T16:57:19Z | [`3828ac869b3e`](https://github.com/mmd001m-cyber/devicescope/commit/3828ac869b3eaea493e3991e7eedce5908adc63f) | Correct migration runbook sequence and clarify Hyperdrive cutover state |
| 2026-12-31T16:57:03Z | [`2e37a9a3d0b6`](https://github.com/mmd001m-cyber/devicescope/commit/2e37a9a3d0b60b5753b4b3676b9b2daa97befb1b) | Record Hyperdrive bridge, new tests and current GitHub runner allocation blocker |
| 2026-12-31T16:56:45Z | [`4f8780900248`](https://github.com/mmd001m-cyber/devicescope/commit/4f87809002482aa0099a1d7227653ab27a69d935) | Run strict TypeScript checks for Worker persistence integration |
| 2026-12-31T16:56:39Z | [`d67671fe347c`](https://github.com/mmd001m-cyber/devicescope/commit/d67671fe347c3dd80e33c6b3ad6ed26a9bf96f2a) | Configure strict Worker TypeScript checking |
| 2026-12-31T16:56:37Z | [`47d0822347ab`](https://github.com/mmd001m-cyber/devicescope/commit/47d0822347abafbd6bb13cb0f0658b6aa589bb36) | Add strict TypeScript validation for Worker and regression tests |
| 2026-12-31T16:56:18Z | [`16b35f8bdb3c`](https://github.com/mmd001m-cyber/devicescope/commit/16b35f8bdb3cf2188db408ad4e22a61471af504e) | Test Worker PostgreSQL persistence routing and fail-closed cutover guard |
| 2026-12-31T16:56:09Z | [`e0de7fa125d7`](https://github.com/mmd001m-cyber/devicescope/commit/e0de7fa125d7a48624053fafca175710fd36fdde) | Make PostgreSQL persistence injectable for deterministic fail-closed tests |
| 2026-12-31T16:55:38Z | [`16f9ab1bfcf4`](https://github.com/mmd001m-cyber/devicescope/commit/16f9ab1bfcf49481ad40a01fd92fb798a13de076) | Update PostgreSQL integration status to reflect fail-closed Hyperdrive bridge |
| 2026-12-31T16:55:25Z | [`4c3b42485517`](https://github.com/mmd001m-cyber/devicescope/commit/4c3b42485517f3cf69e7a00ba39e1856883bebab) | Document Hyperdrive binding and transitional JSON persistence behavior |
| 2026-12-31T16:55:17Z | [`0ce20b210ea1`](https://github.com/mmd001m-cyber/devicescope/commit/0ce20b210ea1d6bf301d99d3cb4646a302cc8e36) | Add checksum corruption regression test |
| 2026-12-31T16:54:59Z | [`c579f6922a60`](https://github.com/mmd001m-cyber/devicescope/commit/c579f6922a60e1b380c39443d07ee486be430c10) | Verify imported PostgreSQL compatibility snapshot and checksum |
| 2026-12-31T16:54:53Z | [`45ae0edcc4f8`](https://github.com/mmd001m-cyber/devicescope/commit/45ae0edcc4f8389ae5c74c3cfc75f7febfc0af83) | Test canonical checksum verification for PostgreSQL state reads |
| 2026-12-31T16:54:49Z | [`b1596c796e5c`](https://github.com/mmd001m-cyber/devicescope/commit/b1596c796e5cc8a846858f8a674c727c36924710) | Seed the PostgreSQL compatibility snapshot and canonical checksum during import |
| 2026-12-31T16:54:38Z | [`56055da5372a`](https://github.com/mmd001m-cyber/devicescope/commit/56055da5372ad3ba714e2b9f43848ce1bbb03f70) | Verify canonical snapshot checksums on every PostgreSQL state read |
| 2026-12-31T16:54:28Z | [`89b6bc477193`](https://github.com/mmd001m-cyber/devicescope/commit/89b6bc477193380524323219cc3c5d13e86534d5) | Restore Durable Object fallback in the persistence adapter |
| 2026-12-31T16:54:20Z | [`6dfd9df78139`](https://github.com/mmd001m-cyber/devicescope/commit/6dfd9df78139a5d7addf89643c0fc2d8767c5798) | Route all state writes through the selected persistence adapter |
| 2026-12-31T16:54:12Z | [`a97174a5caa4`](https://github.com/mmd001m-cyber/devicescope/commit/a97174a5caa45c07fb3599fbf5299db2acc03315) | Wire optional Hyperdrive PostgreSQL snapshot persistence with fail-closed reads and writes |
| 2026-12-31T16:53:51Z | [`f93a315d0c73`](https://github.com/mmd001m-cyber/devicescope/commit/f93a315d0c734c06717f5d42e0cb2d5b538c78e8) | Enable Node.js compatibility for the Hyperdrive PostgreSQL driver |
| 2026-12-31T16:53:49Z | [`005f3267818a`](https://github.com/mmd001m-cyber/devicescope/commit/005f3267818a7a0525914101c64228aa97569d62) | Add supported node-postgres driver for Cloudflare Hyperdrive |
| 2026-12-31T16:53:44Z | [`4016a8905b9a`](https://github.com/mmd001m-cyber/devicescope/commit/4016a8905b9a46bb2af132b2c0593eca2b6a5de4) | Test PostgreSQL state adapter and fail-closed configuration |
| 2026-12-31T16:53:38Z | [`e6f888437e72`](https://github.com/mmd001m-cyber/devicescope/commit/e6f888437e721d0fe886b9708b1ed37e04ad6fa1) | Add fail-closed Hyperdrive PostgreSQL state adapter |
| 2026-12-31T16:53:30Z | [`fc0c547057f4`](https://github.com/mmd001m-cyber/devicescope/commit/fc0c547057f414df1fcbd5f713391425e069f065) | Create PostgreSQL state snapshot bridge table |
| 2026-12-31T16:53:27Z | [`e73aa531335c`](https://github.com/mmd001m-cyber/devicescope/commit/e73aa531335ce1f799982ad1f48b81557b2dea47) | Add PostgreSQL snapshot table for a controlled Worker storage bridge |
| 2026-12-31T16:52:02Z | [`92f9e62e172f`](https://github.com/mmd001m-cyber/devicescope/commit/92f9e62e172f8b7b284183d83a4bd996c17a361c) | Record migration importer fixture and runner allocation blocker |
| 2026-12-31T16:51:18Z | [`a2586455435f`](https://github.com/mmd001m-cyber/devicescope/commit/a2586455435f80dcd325d6987ed814fccfb9482f) | Link secure staging migration runbook from README |
| 2026-12-31T16:51:12Z | [`083f0a2ae59a`](https://github.com/mmd001m-cyber/devicescope/commit/083f0a2ae59acc95c1965c78a04120a1216c0d1f) | Add secure staging state migration and rollback runbook |
| 2026-12-31T16:50:40Z | [`14e27a2f61dd`](https://github.com/mmd001m-cyber/devicescope/commit/14e27a2f61dd72c901a9ca672bd8a32dbfe70353) | Verify imported sync history compatibility payload |
| 2026-12-31T16:50:38Z | [`058e7735e9c5`](https://github.com/mmd001m-cyber/devicescope/commit/058e7735e9c5ed830051bc5eb06cd7a278a7cbea) | Preserve legacy sync summaries as JSON without invented batch ids |
| 2026-12-31T16:50:29Z | [`0518c07a23d4`](https://github.com/mmd001m-cyber/devicescope/commit/0518c07a23d4205ae5e980fe3508108d111bc11a) | Add JSON sync history compatibility column |
| 2026-12-31T16:50:26Z | [`e1e7439a8d6b`](https://github.com/mmd001m-cyber/devicescope/commit/e1e7439a8d6b6bac47cbd38b1ad52c0ffc4b5d24) | Preserve legacy sync history without fabricating batch identifiers |
| 2026-12-31T16:49:57Z | [`c3df2aad6f1e`](https://github.com/mmd001m-cyber/devicescope/commit/c3df2aad6f1ee391788bed70b55fb427138234f4) | Mark synthetic verification accounts as password-reset required |
| 2026-12-31T16:49:54Z | [`e9720cab9bad`](https://github.com/mmd001m-cyber/devicescope/commit/e9720cab9bad2a22cfa8a7aa07a255b85aa5298d) | Mark empty-salt CI demo account as requiring password reset |
| 2026-12-31T16:49:46Z | [`fc3f2a06e3a6`](https://github.com/mmd001m-cyber/devicescope/commit/fc3f2a06e3a6f788734cf2191a843e7a4febe849) | Validate device token hashes and account identifiers before migration |
| 2026-12-31T16:49:05Z | [`a45332917d61`](https://github.com/mmd001m-cyber/devicescope/commit/a45332917d6142b70e51c1bbd6f8a628d4fc6b0b) | Gate snapshot import on completed migration |
| 2026-12-31T16:48:57Z | [`ab3b7bee2f8c`](https://github.com/mmd001m-cyber/devicescope/commit/ab3b7bee2f8cb74d51e4cdf91fd7db6db8d2b508) | Run import fixture before seed and account for imported events in idempotency check |
| 2026-12-31T16:48:39Z | [`a27232ed27c6`](https://github.com/mmd001m-cyber/devicescope/commit/a27232ed27c622f6d7d56e9daca1559fcb7e5a7d) | Exercise snapshot dry-run, transactional import and privacy-safe post-import verification in CI |
| 2026-12-31T16:48:31Z | [`fefd90cb55c1`](https://github.com/mmd001m-cyber/devicescope/commit/fefd90cb55c17f69c27bfc90350c60ef8f0b4817) | Add post-import database verification script |
| 2026-12-31T16:48:26Z | [`21160b3f3c13`](https://github.com/mmd001m-cyber/devicescope/commit/21160b3f3c13207838c792249c02d1cb72959661) | Add post-import verification for migrated Worker state |
| 2026-12-31T16:48:07Z | [`af1bed5d529d`](https://github.com/mmd001m-cyber/devicescope/commit/af1bed5d529de5b3a09142736857f3ea953ff55c) | Add non-sensitive Worker snapshot fixture for migration tests |
| 2026-12-31T16:47:05Z | [`73d43d137314`](https://github.com/mmd001m-cyber/devicescope/commit/73d43d137314f9a5b55426809f3eb558f50b03f3) | Fix importer source formatting and enforce export snapshot validation |
| 2026-12-31T16:46:47Z | [`c79f0b359e0c`](https://github.com/mmd001m-cyber/devicescope/commit/c79f0b359e0c2ec78fb0a0f90bbb0fb93adc2406) | Require signed-off export format and validate snapshot identities before import |
| 2026-12-31T16:46:01Z | [`e666c71a2f9a`](https://github.com/mmd001m-cyber/devicescope/commit/e666c71a2f9af16213ff8b9795a8d125dec2ed58) | Document one-time protected staging snapshot export |
| 2026-12-31T16:45:52Z | [`23e1a1b5c211`](https://github.com/mmd001m-cyber/devicescope/commit/23e1a1b5c211b6514491a07c571e1c73dbf103ba) | Document opt-in snapshot export and privacy-safe import defaults |
| 2026-12-31T16:45:39Z | [`b40a1059d6d2`](https://github.com/mmd001m-cyber/devicescope/commit/b40a1059d6d22167f58d2ce6e710e510a2996139) | Test gated state export and recovery secret exclusion |
| 2026-12-31T16:45:29Z | [`3ef8090617ca`](https://github.com/mmd001m-cyber/devicescope/commit/3ef8090617ca0f8dbcd11d801b182ef482f04ef8) | Add opt-in admin-only staging snapshot export |
| 2026-12-31T16:45:14Z | [`c3eb4b9c4de5`](https://github.com/mmd001m-cyber/devicescope/commit/c3eb4b9c4de55cf62337ac11fe6bff4526764c25) | Update migration readiness and current CI verification status |
| 2026-12-31T16:45:09Z | [`b07e263a4075`](https://github.com/mmd001m-cyber/devicescope/commit/b07e263a40759abc5bec1857bc43d5b5a5c6137b) | Document guarded staging import workflow |
| 2026-12-31T16:44:33Z | [`0e288e01dff5`](https://github.com/mmd001m-cyber/devicescope/commit/0e288e01dff59b9932d4a2377c7597877a31212f) | Prevent committing private Worker state snapshots |
| 2026-12-31T16:44:31Z | [`238ccaedf6a6`](https://github.com/mmd001m-cyber/devicescope/commit/238ccaedf6a6b6ca5abd985550e68b3dbddcf8ee) | Add explicit staging state import command |
| 2026-12-31T16:44:21Z | [`cd160f35f740`](https://github.com/mmd001m-cyber/devicescope/commit/cd160f35f7407a55d81e24e777be937a296c39b2) | Add guarded dry-run and transactional Worker state import for staging |
| 2026-12-31T16:43:12Z | [`2c8c1a762810`](https://github.com/mmd001m-cyber/devicescope/commit/2c8c1a762810a446a79e52bac1de22cae0dcede8) | Match database defaults to Prisma schema after legacy backfill |
| 2026-12-31T16:42:34Z | [`9582735f2e04`](https://github.com/mmd001m-cyber/devicescope/commit/9582735f2e04283f94b8a817258283efb7ca0a4c) | Align deterministic demo seed with Worker account identity |
| 2026-12-31T16:42:32Z | [`512887eb89f7`](https://github.com/mmd001m-cyber/devicescope/commit/512887eb89f7abc4cde442e6d4d114f37b9c096e) | Update database verification fixtures for username-based accounts |
| 2026-12-31T16:42:23Z | [`046e3d2cf985`](https://github.com/mmd001m-cyber/devicescope/commit/046e3d2cf9858c88570e1b0b86c3369b86614630) | Remove unnecessary migration index |
| 2026-12-31T16:42:20Z | [`c0fe43c973f4`](https://github.com/mmd001m-cyber/devicescope/commit/c0fe43c973f4d798ab315fac3cd1bd48022ae0b6) | Complete schema relations and legacy account reset flag |
| 2026-12-31T16:42:11Z | [`e1e7dca43662`](https://github.com/mmd001m-cyber/devicescope/commit/e1e7dca436628a54abf30bd6a9d5957346e34b4a) | Add PostgreSQL migration aligning schema with Worker accounts and commerce |
| 2026-12-31T16:41:52Z | [`2e22c75380ce`](https://github.com/mmd001m-cyber/devicescope/commit/2e22c75380ce914f9c4b6263d162cafa787fc2ad) | Align PostgreSQL schema with the live Worker account and commerce contract |
| 2026-12-31T16:29:07Z | [`4dbebcec51ec`](https://github.com/mmd001m-cyber/devicescope/commit/4dbebcec51ec42106d6ba33b9b932eb09f5b69b0) | Record CI verification boundary for device revocation change |
| 2026-12-31T16:27:58Z | [`8a8b7894e132`](https://github.com/mmd001m-cyber/devicescope/commit/8a8b7894e132e2b6572aece0a91273601b89343c) | Document owner-controlled device revocation |
| 2026-12-31T16:27:44Z | [`045fd446f077`](https://github.com/mmd001m-cyber/devicescope/commit/045fd446f077c5066ada3380ad92628af03a2c1d) | Run non-APK CI against completed web and device API work |
| 2026-12-31T16:27:34Z | [`750db40ba763`](https://github.com/mmd001m-cyber/devicescope/commit/750db40ba76341915894344854f1739400b244fa) | Test owner device revocation and agent token invalidation |
| 2026-12-31T16:27:22Z | [`7bac7519815d`](https://github.com/mmd001m-cyber/devicescope/commit/7bac7519815dca7328c6b3199a62d038b35d8800) | Add device revoke action to the authenticated web panel |
| 2026-12-31T16:27:13Z | [`a23f8db38564`](https://github.com/mmd001m-cyber/devicescope/commit/a23f8db385640b150db92b395d75c404b5f50f70) | Add owner-authorized device revocation endpoint |
| 2026-12-31T16:26:36Z | [`b4301dc4e304`](https://github.com/mmd001m-cyber/devicescope/commit/b4301dc4e304d0afbb2e1fd21f356241e92ac053) | Record successful non-APK CI verification |
| 2026-12-31T16:26:01Z | [`a96738fa5c24`](https://github.com/mmd001m-cyber/devicescope/commit/a96738fa5c24c75a40af048a457431c1464db18d) | Clarify privacy and tenant regression coverage |
| 2026-12-31T16:25:35Z | [`e126d34a6502`](https://github.com/mmd001m-cyber/devicescope/commit/e126d34a65027595c197b8c82f2bc171e54cbf63) | Update non-APK status with session and SOS safeguards |
| 2026-12-31T16:25:02Z | [`f3bc543667e0`](https://github.com/mmd001m-cyber/devicescope/commit/f3bc543667e0fe3368d8fd9852e12c61316a0bff) | Scope CI to non-APK verification as requested |
| 2026-12-31T16:24:41Z | [`0fa298930d37`](https://github.com/mmd001m-cyber/devicescope/commit/0fa298930d3765a76dbb620808e688b1ad87217e) | Fix JavaScript newline in account session action |
| 2026-12-31T16:24:04Z | [`ca8177ce1c0c`](https://github.com/mmd001m-cyber/devicescope/commit/ca8177ce1c0ca2fbb27f26d91183debf2936c96f) | Test SOS consent enforcement and duplicate event handling |
| 2026-12-31T16:23:52Z | [`988138ae014e`](https://github.com/mmd001m-cyber/devicescope/commit/988138ae014e38d4bbf516fa7a49b0dbfc271b98) | Require activity consent and idempotency for SOS test events |
| 2026-12-31T16:23:24Z | [`2c3889c160cd`](https://github.com/mmd001m-cyber/devicescope/commit/2c3889c160cd9f4e847850be04b261f1d2636e45) | Bind restored session identity to the account panel field |
| 2026-12-31T16:23:04Z | [`da643234bbd1`](https://github.com/mmd001m-cyber/devicescope/commit/da643234bbd1f39dd9a6ce6bbd4b48dc2d531d84) | Wire account identity and logout-all control to live API |
| 2026-12-31T16:23:01Z | [`e7defdcb5266`](https://github.com/mmd001m-cyber/devicescope/commit/e7defdcb52662e50a00ebcdc4a664f3ef776334d) | Expose account-wide session revocation in the web panel |
| 2026-12-31T16:22:44Z | [`ec7f02025070`](https://github.com/mmd001m-cyber/devicescope/commit/ec7f02025070921858f79a57dc866b2e7e42d60c) | Refresh project README with current architecture and setup |
| 2026-12-31T16:22:30Z | [`2a2e01020fb1`](https://github.com/mmd001m-cyber/devicescope/commit/2a2e01020fb173db9bc0a5b94de8ba859fcba04e) | Document non-APK implementation status and operational blockers |
| 2026-12-31T16:22:02Z | [`8f1b036dab93`](https://github.com/mmd001m-cyber/devicescope/commit/8f1b036dab93f047c9cda928b0ea581a45a74d08) | Add regression tests for API authentication and tenant boundaries |
| 2026-12-31T16:21:42Z | [`7a8a491e2168`](https://github.com/mmd001m-cyber/devicescope/commit/7a8a491e216888c2f0b37594855ddea5e49c2851) | Clarify implemented web features and remove misleading placeholders |
| 2026-12-31T16:16:46Z | [`c7fcc438b418`](https://github.com/mmd001m-cyber/devicescope/commit/c7fcc438b418326513dd1545efbd3cac3cba84b8) | Validate preinstalled Android SDK without reinstalling tools |
| 2026-12-31T16:16:31Z | [`ba4784c82eb1`](https://github.com/mmd001m-cyber/devicescope/commit/ba4784c82eb1aff03f5dacde811f79fae9711d25) | Use preinstalled Ubuntu Android SDK directly in CI |
| 2026-12-31T16:15:41Z | [`3138d7a909d8`](https://github.com/mmd001m-cyber/devicescope/commit/3138d7a909d8dc3d1300e420ea9fe5877c848135) | Install Android 35 SDK packages before Gradle build |
| 2026-12-31T16:15:30Z | [`39a912cadb5b`](https://github.com/mmd001m-cyber/devicescope/commit/39a912cadb5b19a3752576bdc887de13583594fe) | Clear queued usage when server consent or OS access is disabled |
| 2026-12-31T16:15:26Z | [`4075a54501db`](https://github.com/mmd001m-cyber/devicescope/commit/4075a54501db4c0e9d6767f253caeebd0853cf1c) | Discard queued app usage immediately when owner revokes consent |
| 2026-12-31T16:15:04Z | [`8b60b48d6f66`](https://github.com/mmd001m-cyber/devicescope/commit/8b60b48d6f66ade1a37b7154405cc8ff2de8bc5f) | Add Android debug APK build verification to CI |
| 2026-12-31T16:14:45Z | [`5077db025dcc`](https://github.com/mmd001m-cyber/devicescope/commit/5077db025dccadf4dccde96b90f770e7b2db18b6) | Run Cloudflare Worker consent regression tests in CI |
| 2026-12-31T16:14:36Z | [`a164386375b6`](https://github.com/mmd001m-cyber/devicescope/commit/a164386375b67c85bdc65b7a3212a30ed0e15755) | Test sync rejects pre-consent activity events |
| 2026-12-31T16:14:27Z | [`4694b886a362`](https://github.com/mmd001m-cyber/devicescope/commit/4694b886a362db12640a278fb6e2ad7f50ce2ab3) | Reject sync events captured before latest consent |
| 2026-12-31T16:13:53Z | [`bc04e0d83b5e`](https://github.com/mmd001m-cyber/devicescope/commit/bc04e0d83b5ec1d2669aaeedc1fa0f1f1c95faec) | Test concurrent consent decisions and latest state |
| 2026-12-31T16:13:32Z | [`044844f46aa0`](https://github.com/mmd001m-cyber/devicescope/commit/044844f46aa0053c195a1fd606003dacc9fbb3bb) | Verify location history respects consent start time |
| 2026-12-31T16:13:29Z | [`46b491432b6a`](https://github.com/mmd001m-cyber/devicescope/commit/46b491432b6ace7a74345a4d94831aaf0a3897f8) | Reject location events recorded before latest consent |
| 2026-12-31T16:13:02Z | [`6f5c9ac6e291`](https://github.com/mmd001m-cyber/devicescope/commit/6f5c9ac6e29181b150eb68dd988409693e0dc45b) | Retry transient PostgreSQL serialization conflicts |
| 2026-12-31T16:11:54Z | [`2f2f4ae9aaf3`](https://github.com/mmd001m-cyber/devicescope/commit/2f2f4ae9aaf358343857f61cf435b2f5d0cebfcf) | Test deterministic ordering of rapid consent changes |
| 2026-12-31T16:11:48Z | [`9b5ee73d1881`](https://github.com/mmd001m-cyber/devicescope/commit/9b5ee73d1881cf2e60bb84d6ed38fae88f126581) | Harden consent ordering and transactional isolation |
| 2026-12-31T16:03:57Z | [`a456caff63c5`](https://github.com/mmd001m-cyber/devicescope/commit/a456caff63c5cb0f1b296876a8e0867ca61cf733) | test(backend): cover app activity consent defaults and revocation |
| 2026-12-31T16:03:48Z | [`ebf3a347c27c`](https://github.com/mmd001m-cyber/devicescope/commit/ebf3a347c27c55df1eb7e9fc439c97f775e403b5) | feat(backend): persist explicit app activity consent setting |
| 2026-12-31T16:03:40Z | [`2ee734334d38`](https://github.com/mmd001m-cyber/devicescope/commit/2ee734334d38bd0d28f5f93c9bd69835c94e0914) | feat(db): add opt-in app activity setting migration |
| 2026-12-31T16:03:36Z | [`37d6297e860b`](https://github.com/mmd001m-cyber/devicescope/commit/37d6297e860bb22b553e1e803853e12b263e16aa) | feat(db): model explicit app activity collection setting |
| 2026-12-31T16:02:23Z | [`ac40360932bd`](https://github.com/mmd001m-cyber/devicescope/commit/ac40360932bdc18e23ff692e756ca43e83064d17) | test(backend): verify tenant isolation and consent-gated location ingestion |
| 2026-12-31T16:02:05Z | [`2a3dc06dad14`](https://github.com/mmd001m-cyber/devicescope/commit/2a3dc06dad142e4f6af54ad25ccacb2acc040a02) | feat(backend): add tenant-scoped device and consent-gated location services |
| 2026-12-31T15:59:02Z | [`f7151eb550bb`](https://github.com/mmd001m-cyber/devicescope/commit/f7151eb550bbd87d83097d45735b839c2b0a261a) | feat(web): show live device and license status on dashboard |
| 2026-12-31T15:58:07Z | [`60e5be1bfa6a`](https://github.com/mmd001m-cyber/devicescope/commit/60e5be1bfa6a6d71bebed901c931078aab4e4282) | test(web): validate dashboard client JavaScript syntax in CI |
| 2026-12-31T15:57:25Z | [`6d72baa85d23`](https://github.com/mmd001m-cyber/devicescope/commit/6d72baa85d2325952de4126c275be6d9e3a8bf0e) | feat(web): restore authenticated sessions and load live dashboard metrics |
| 2026-12-31T15:49:37Z | [`66573c6d8354`](https://github.com/mmd001m-cyber/devicescope/commit/66573c6d8354ba8a8bbc77ef283df0741dc38d95) | docs: capture current API and Android client contracts |
| 2026-12-31T15:48:56Z | [`d555830c86ae`](https://github.com/mmd001m-cyber/devicescope/commit/d555830c86ae5969fe8c0f338ab17171cdf5d7ea) | docs: define mSpy-style DeviceScope feature scope |
| 2026-12-31T15:37:28Z | [`a55ac0e93f15`](https://github.com/mmd001m-cyber/devicescope/commit/a55ac0e93f1537774c6ae22af9944858b0ba6517) | docs: add approved DeviceScope execution plan |
| 2026-12-30T18:30:33Z | [`49a85c12890f`](https://github.com/mmd001m-cyber/devicescope/commit/49a85c12890f90fcacecaf0d7a9d03997d2329ea) | Complete consented emergency location, commerce and messaging workflows |
| 2026-12-30T18:00:29Z | [`9baed13d4fb8`](https://github.com/mmd001m-cyber/devicescope/commit/9baed13d4fb89dbc77641b2abe115009a4c6b425) | Add owner-controlled emergency stop controls |
| 2026-12-30T17:24:59Z | [`734637644673`](https://github.com/mmd001m-cyber/devicescope/commit/73463764467339723341db32fc3cf60567d8f53a) | Merge pull request #1 from mmd001m-cyber/work/auth-flow-hardening |
| 2026-12-30T17:19:56Z | [`d8de1e52a73f`](https://github.com/mmd001m-cyber/devicescope/commit/d8de1e52a73f4c352acdf139ea5e73fea7efbddb) | Serialize staging preview deployments and end-to-end runs |
| 2026-12-30T17:19:33Z | [`fdace3027b94`](https://github.com/mmd001m-cyber/devicescope/commit/fdace3027b94731e0661858e72851ec2b4d2eb74) | Align Android API contract with implemented agent and remaining boundaries |
| 2026-12-30T17:19:20Z | [`457ae9ec6721`](https://github.com/mmd001m-cyber/devicescope/commit/457ae9ec67219bfaaf0a31573a0262538535b6b1) | Tune account and pairing rate limits for repeatable staging validation |
| 2026-12-30T17:09:19Z | [`e4d96bf5ef25`](https://github.com/mmd001m-cyber/devicescope/commit/e4d96bf5ef258067126ccb06640f33cb7db91bcc) | Fix one-shot JSON parsing in consent revocation test |
| 2026-12-30T17:09:04Z | [`d9119d991b3d`](https://github.com/mmd001m-cyber/devicescope/commit/d9119d991b3d58497fa7c83b09cacf01a540f52b) | Verify usage report hides historical app summaries after consent revocation |
| 2026-12-30T17:08:42Z | [`e5e7ac5d8ee9`](https://github.com/mmd001m-cyber/devicescope/commit/e5e7ac5d8ee90933a90b5237493c831339c5310e) | Stop collection when Usage Access is revoked while app is foregrounded |
| 2026-12-30T17:08:28Z | [`dfbc079ac827`](https://github.com/mmd001m-cyber/devicescope/commit/dfbc079ac82741f6a93f66cd9d333339a925314e) | Include foreground sessions that span the start of an hourly reporting window |
| 2026-12-30T17:06:36Z | [`28ae96914210`](https://github.com/mmd001m-cyber/devicescope/commit/28ae96914210b150857a85fe4330a123a29cf795) | Allow UsageStats aggregation to settle before syncing completed hour |
| 2026-12-30T17:05:11Z | [`df47c3ea3fe2`](https://github.com/mmd001m-cyber/devicescope/commit/df47c3ea3fe2df54fa8fc4061fa56d775b3a78c6) | Avoid splitting foreground duration on same-app activity transitions |
| 2026-12-30T17:04:47Z | [`9fdee24eff51`](https://github.com/mmd001m-cyber/devicescope/commit/9fdee24eff51dab84e508e6bd62be6fdce39db93) | Document secure device unpair and token revocation |
| 2026-12-30T17:04:39Z | [`259a23b26abf`](https://github.com/mmd001m-cyber/devicescope/commit/259a23b26abf017638884d3231ea292c30e83cd2) | Make device unpair revoke its server token even after offline retry |
| 2026-12-30T17:04:30Z | [`d6c1737b3dfa`](https://github.com/mmd001m-cyber/devicescope/commit/d6c1737b3dfa6dfaed8d2b26e17a8b27abec66c0) | Complete offline-safe unpair after server revocation |
| 2026-12-30T17:04:22Z | [`b7552c5abca6`](https://github.com/mmd001m-cyber/devicescope/commit/b7552c5abca6a96f2e946aa91805f209972444f8) | Test server-side device unpair and token invalidation |
| 2026-12-30T17:04:14Z | [`cb434493f325`](https://github.com/mmd001m-cyber/devicescope/commit/cb434493f325b31e1dfc526ad453d07ac7588c51) | Add authenticated device unpair and server-side token revocation |
| 2026-12-30T17:02:54Z | [`a80036cc57c2`](https://github.com/mmd001m-cyber/devicescope/commit/a80036cc57c2abaa74c10d110ca42e9e48bd88d6) | Configure Android SDK action with explicit SDK packages |
| 2026-12-30T17:02:27Z | [`a62d1beda5ef`](https://github.com/mmd001m-cyber/devicescope/commit/a62d1beda5ef5db46deef457d4d168e0bca81992) | Clarify retention semantics after consent revocation |
| 2026-12-30T17:02:19Z | [`30031ea5eb61`](https://github.com/mmd001m-cyber/devicescope/commit/30031ea5eb6141c1381656c4aac771b4555f1da8) | Assert retention of historical records while revoked consent blocks new uploads |
| 2026-12-30T17:01:47Z | [`24838f33f653`](https://github.com/mmd001m-cyber/devicescope/commit/24838f33f653ff267d52aef7fd0ded2108e58bef) | Fix Android SDK setup in CI runner |
| 2026-12-30T17:00:48Z | [`d569d5909b5a`](https://github.com/mmd001m-cyber/devicescope/commit/d569d5909b5a5e0e7bd72457f7add4dac5475f50) | Add Android agent debug APK build workflow |
| 2026-12-30T17:00:38Z | [`052751e58d59`](https://github.com/mmd001m-cyber/devicescope/commit/052751e58d59bdd0f0e469e655d39c688b3cfce7) | Document immediate activity record deletion on consent revocation |
| 2026-12-30T17:00:26Z | [`789fa046698d`](https://github.com/mmd001m-cyber/devicescope/commit/789fa046698dd9c751fb084d302e5089b911c917) | Align revocation test with immediate activity data deletion |
| 2026-12-30T17:00:19Z | [`698febeaf3bf`](https://github.com/mmd001m-cyber/devicescope/commit/698febeaf3bfa26d5ee5e8390e8f8eafadacf936) | Resume agent polling on app start and correct status rendering |
| 2026-12-30T16:59:58Z | [`cb61ed15dacd`](https://github.com/mmd001m-cyber/devicescope/commit/cb61ed15dacd815e1ac57115754899da9e9ca076) | Automatically revoke activity consent when Android Usage Access is removed |
| 2026-12-30T16:59:49Z | [`198f6191b08e`](https://github.com/mmd001m-cyber/devicescope/commit/198f6191b08ed036f4ddc1c76355b3698835d0f0) | Aggregate foreground app time from Android UsageEvents |
| 2026-12-30T16:58:59Z | [`4c63aee84b1c`](https://github.com/mmd001m-cyber/devicescope/commit/4c63aee84b1c92b6b127b511f27d280aba5e7981) | Implement Android pairing, consent, usage sync and command polling |
| 2026-12-30T16:58:57Z | [`56451a2ce014`](https://github.com/mmd001m-cyber/devicescope/commit/56451a2ce014445ff0d63b5f6426f5f0369e0e95) | Implement Android pairing, consent, usage sync and command polling |
| 2026-12-30T16:58:54Z | [`67c79108934f`](https://github.com/mmd001m-cyber/devicescope/commit/67c79108934f0867c30d500c9c370e9dc52427a0) | Implement Android pairing, consent, usage sync and command polling |
| 2026-12-30T16:58:13Z | [`425afa4ec957`](https://github.com/mmd001m-cyber/devicescope/commit/425afa4ec95744b6c6cbfed8e2ed4bcc9dfbd963) | Add native Android agent foundation |
| 2026-12-30T16:58:09Z | [`663b0fc9058d`](https://github.com/mmd001m-cyber/devicescope/commit/663b0fc9058d6dc53a53e414d74f89230c5518e9) | Add native Android agent foundation |
| 2026-12-30T16:58:07Z | [`adea38245af2`](https://github.com/mmd001m-cyber/devicescope/commit/adea38245af28ef58c8cb9d115d140e81c097e77) | Add native Android agent foundation |
| 2026-12-30T16:58:04Z | [`2cec6d5f2881`](https://github.com/mmd001m-cyber/devicescope/commit/2cec6d5f288195e1b59e224ffcd729e7ee8e65d1) | Add native Android agent foundation |
| 2026-12-30T16:58:02Z | [`82e4bab50a0e`](https://github.com/mmd001m-cyber/devicescope/commit/82e4bab50a0e8f8a2169d8ee41bcd2f9821f1656) | Add native Android agent foundation |
| 2026-12-30T16:57:59Z | [`e43b53043d04`](https://github.com/mmd001m-cyber/devicescope/commit/e43b53043d0451b1315ffa6f6ef0d41d5e941b4c) | Add native Android agent foundation |
| 2026-12-30T16:57:57Z | [`1bb1578dab52`](https://github.com/mmd001m-cyber/devicescope/commit/1bb1578dab52ded72462e510cdc09614eb0c82bd) | Add native Android agent foundation |
| 2026-12-30T16:57:55Z | [`86b81aacd4f8`](https://github.com/mmd001m-cyber/devicescope/commit/86b81aacd4f8649e1aa2fe31cda520d83a629f7c) | Add native Android agent foundation |
| 2026-12-30T16:47:53Z | [`5efe57c04b31`](https://github.com/mmd001m-cyber/devicescope/commit/5efe57c04b31a0055e31978389c68fab01a2e8d8) | Add app usage report section to the device panel |
| 2026-12-30T16:47:46Z | [`c70a0330345b`](https://github.com/mmd001m-cyber/devicescope/commit/c70a0330345bb6142f061743c04ea1d596199647) | Connect device panel to consent-gated app usage summaries |
| 2026-12-30T16:45:29Z | [`5dc7e9c95fdf`](https://github.com/mmd001m-cyber/devicescope/commit/5dc7e9c95fdfdba3790dba6f9c2eedcc936604ff) | Document app usage report endpoint |
| 2026-12-30T16:45:21Z | [`38fb1d0c8ecb`](https://github.com/mmd001m-cyber/devicescope/commit/38fb1d0c8ecbeba7fac83415e6e99394a91fcc1b) | Test consent-gated app usage summaries for the user panel |
| 2026-12-30T16:45:08Z | [`6bec2e94b874`](https://github.com/mmd001m-cyber/devicescope/commit/6bec2e94b874b4305e5f4abc6e9df9e1855226e3) | Expose consent-gated app usage summaries to the user panel |
| 2026-12-30T16:44:28Z | [`eba5e3c7f063`](https://github.com/mmd001m-cyber/devicescope/commit/eba5e3c7f063df85eccb293d369a223a4c4fe436) | Document Android agent consent, activity sync, and emergency API contract |
| 2026-12-30T16:43:01Z | [`5c6ece20cf90`](https://github.com/mmd001m-cyber/devicescope/commit/5c6ece20cf9092694ef6b6d05de05f143e84f378) | Verify revocation blocks new uploads while retention applies to prior records |
| 2026-12-30T16:41:38Z | [`f44920618c33`](https://github.com/mmd001m-cyber/devicescope/commit/f44920618c3320aac6a86b352cf629ff43ced544) | Fix emergency report test request method |
| 2026-12-30T16:40:45Z | [`2d48fb73e11a`](https://github.com/mmd001m-cyber/devicescope/commit/2d48fb73e11a784e27456d0af929a66e311109ad) | Test app usage consent, emergency polling, and revocation |
| 2026-12-30T16:39:52Z | [`926074683438`](https://github.com/mmd001m-cyber/devicescope/commit/926074683438b794c7a785d603740dee6d3f3efb) | Enable consent-gated app usage sync and emergency command polling |
| 2026-12-30T09:42:59Z | [`c4b000acfd38`](https://github.com/mmd001m-cyber/devicescope/commit/c4b000acfd38aea8cd2d410d3bfe93b5f31cadb1) | Capture panel registration errors in E2E diagnostics |
| 2026-12-30T09:40:51Z | [`811666185944`](https://github.com/mmd001m-cyber/devicescope/commit/811666185944afd1de5be96ca13fd27140cf7480) | Clarify the single rotated recovery code in UI |
| 2026-12-30T09:39:45Z | [`1d41c6d00484`](https://github.com/mmd001m-cyber/devicescope/commit/1d41c6d004845524b519d081688a43471e150f46) | Deploy staging API before running panel E2E |
| 2026-12-30T09:37:18Z | [`e117d64191df`](https://github.com/mmd001m-cyber/devicescope/commit/e117d64191df3d069fdf7bfa3d5987f2491a4ce9) | Smoke-test the active staging Worker after deployment |
| 2026-12-30T09:37:06Z | [`a2e4587b4e3e`](https://github.com/mmd001m-cyber/devicescope/commit/a2e4587b4e3e6e6d3e14695bb83ea466adb13cc6) | Deploy User Manager before API and smoke-test recovery |
| 2026-12-30T09:35:50Z | [`38d7a9291f91`](https://github.com/mmd001m-cyber/devicescope/commit/38d7a9291f91faee693d5a16c2a6e4f2f53a15c5) | Align Cloudflare smoke tests with single recovery code |
| 2026-12-30T09:35:30Z | [`dc9d50172cb7`](https://github.com/mmd001m-cyber/devicescope/commit/dc9d50172cb7f022f28d6e708e817c3479bd18ac) | Update User Manager tests for single recovery code |
| 2026-12-30T09:35:27Z | [`2ea9fe769f7e`](https://github.com/mmd001m-cyber/devicescope/commit/2ea9fe769f7e5ada5fb7b97f06495ca4f9a20520) | Update auth tests for single recovery code |
| 2026-12-30T09:34:41Z | [`d81c12c71da4`](https://github.com/mmd001m-cyber/devicescope/commit/d81c12c71da41a961d29381d860fb8b5fe2b44da) | Test the single-code recovery contract |
| 2026-12-30T09:34:36Z | [`63f70556ba28`](https://github.com/mmd001m-cyber/devicescope/commit/63f70556ba282ad8bf8ac24311a54d2c3660c9ed) | Update registration and recovery for one recovery code |
| 2026-12-30T09:34:32Z | [`1b8a93d93596`](https://github.com/mmd001m-cyber/devicescope/commit/1b8a93d9359653313c99f0354b328cbfd55d613d) | Simplify recovery UI to one code |
| 2026-12-30T09:34:29Z | [`4e2fdfe76e5c`](https://github.com/mmd001m-cyber/devicescope/commit/4e2fdfe76e5c5aa71a454c208dd4438dec2e6407) | Validate one recovery code across account lifecycle |
| 2026-12-30T09:34:25Z | [`e44f62915a00`](https://github.com/mmd001m-cyber/devicescope/commit/e44f62915a00d0e44a4a0bae8e2a327e828c396d) | Use a single recovery credential per account |
| 2026-12-30T07:25:30Z | [`770224744a04`](https://github.com/mmd001m-cyber/devicescope/commit/770224744a04dd2d0637dae2e133036ac1980df8) | Deploy Pages preview before browser E2E and test branch alias |
| 2026-12-30T07:25:26Z | [`0ee3429d931f`](https://github.com/mmd001m-cyber/devicescope/commit/0ee3429d931fb2c3f33f4b286aa1a6df4134a801) | Fix Pages API proxy to deployed staging Worker |
| 2026-12-30T04:49:24Z | [`07205df83d1a`](https://github.com/mmd001m-cyber/devicescope/commit/07205df83d1ae473f98173a1ec6a2072c7b23875) | Deploy tested SafeFam API changes only to isolated staging Worker |
| 2026-12-30T04:49:10Z | [`c12fc057a66d`](https://github.com/mmd001m-cyber/devicescope/commit/c12fc057a66daaef7fb608d3e9c7bb7cbc51addb) | Verify real paired device token and User Manager health in Preview |
| 2026-12-30T04:48:58Z | [`9f20e48162b1`](https://github.com/mmd001m-cyber/devicescope/commit/9f20e48162b1027ca6cf22be375a1cd31b66403a) | Test theft panel visibility and token checker in current Preview |
| 2026-12-30T04:46:41Z | [`c445e1023528`](https://github.com/mmd001m-cyber/devicescope/commit/c445e1023528661e0b471b7615c5213dc5f4329e) | Add safe device bearer-token verification page |
| 2026-12-30T04:46:10Z | [`949f9907f28f`](https://github.com/mmd001m-cyber/devicescope/commit/949f9907f28f44d56ebd17f26fb2841e95612596) | Port authenticated emergency reporting API |
| 2026-12-30T04:46:08Z | [`e62fd7f930ba`](https://github.com/mmd001m-cyber/devicescope/commit/e62fd7f930ba5ba34eb103120585f2eb7cff571d) | Port emergency reporting client workflows |
| 2026-12-30T04:46:05Z | [`f2b54603e4ac`](https://github.com/mmd001m-cyber/devicescope/commit/f2b54603e4acf09288a75972256f6865febdbc6f) | Port theft emergency UI and remove public admin access |
| 2026-12-30T04:11:42Z | [`df7f4637eb0d`](https://github.com/mmd001m-cyber/devicescope/commit/df7f4637eb0d5563780913e81cd87daf503c39e5) | ci(panel): run browser E2E on development branch pushes |
| 2026-12-30T04:11:31Z | [`b3736145b424`](https://github.com/mmd001m-cyber/devicescope/commit/b3736145b42494a0cc2bb594222dcb0b50ab8188) | test(panel): add browser E2E for Preview account and device flow |
| 2026-12-30T04:10:48Z | [`a2cc704634ee`](https://github.com/mmd001m-cyber/devicescope/commit/a2cc704634eee61284f8f11c3277da3d3df1458e) | fix(panel): activate device workspace and load devices |
| 2026-12-30T04:09:22Z | [`758a6562c6e2`](https://github.com/mmd001m-cyber/devicescope/commit/758a6562c6e2f91c244a20669f32dd4e78512741) | feat(pages): proxy panel API requests to isolated branch Preview |
| 2026-12-30T04:06:17Z | [`f8e94499e4f0`](https://github.com/mmd001m-cyber/devicescope/commit/f8e94499e4f023ba01a852d1c9402ce59698d100) | fix(test): correct panel route matcher regex |
| 2026-12-30T04:05:33Z | [`f9ea4493034b`](https://github.com/mmd001m-cyber/devicescope/commit/f9ea4493034bd34702282a5fb3e681064927ecad) | test(api): keep device pairing code as POST |
| 2026-12-30T04:05:25Z | [`41842f0a785b`](https://github.com/mmd001m-cyber/devicescope/commit/41842f0a785b81d6df1db8b52b3dfb682f98aad1) | test(api): cover authenticated device panel endpoints |
| 2026-12-30T04:05:06Z | [`70d7cd5bea84`](https://github.com/mmd001m-cyber/devicescope/commit/70d7cd5bea8494eb7d0482c7e303b2ac4faca253) | fix(api): implement authenticated device panel read endpoints |
| 2026-12-30T01:03:41Z | [`4276934cdb9f`](https://github.com/mmd001m-cyber/devicescope/commit/4276934cdb9fc840feb24054b085951b18903269) | Smoke-test the latest deployed Preview version |
| 2026-12-30T01:02:40Z | [`199d77fb1b58`](https://github.com/mmd001m-cyber/devicescope/commit/199d77fb1b58d1fc757ddbb0282cf15cdfa8bde9) | Smoke-test the stable latest-branch Preview URL |
| 2026-12-30T01:02:31Z | [`3f200de42888`](https://github.com/mmd001m-cyber/devicescope/commit/3f200de42888ebd889f1ee45ec1ebd5f478730b8) | Use Cloudflare Workers-supported PBKDF2 iteration limit |
| 2026-12-30T00:59:57Z | [`50ae13f601d2`](https://github.com/mmd001m-cyber/devicescope/commit/50ae13f601d277961132e17e596c67faf072e569) | Smoke-test the latest API Preview deployment |
| 2026-12-30T00:59:42Z | [`3e05f1aa8ac9`](https://github.com/mmd001m-cyber/devicescope/commit/3e05f1aa8ac983cfaae8f2bf9b8964b277b64524) | Validate wrapped health payload in Preview smoke test |
| 2026-12-30T00:59:30Z | [`740a93fce1cf`](https://github.com/mmd001m-cyber/devicescope/commit/740a93fce1cf9c832d6925bb54730327c0b25d98) | Assert Preview health verifies User Manager connectivity |
| 2026-12-30T00:59:25Z | [`d9da3112db15`](https://github.com/mmd001m-cyber/devicescope/commit/d9da3112db150b8ca430dfcfeca5902ab646a350) | Test User Manager internal health probe |
| 2026-12-30T00:59:21Z | [`6400e7be7cef`](https://github.com/mmd001m-cyber/devicescope/commit/6400e7be7cef21ff4de7297771bf6ed3304cbf23) | Test health probe against User Manager service binding |
| 2026-12-30T00:59:15Z | [`bf646e678d71`](https://github.com/mmd001m-cyber/devicescope/commit/bf646e678d710efaa8cd295438ac72b7698970ce) | Make API health probe verify the isolated User Manager service binding |
| 2026-12-30T00:59:04Z | [`f317f72a42d1`](https://github.com/mmd001m-cyber/devicescope/commit/f317f72a42d1d206c9e5556f16e8928cf636b4e6) | Add authenticated internal health probe for User Manager service |
| 2026-12-30T00:56:26Z | [`ea55787dc042`](https://github.com/mmd001m-cyber/devicescope/commit/ea55787dc0429d866cd4a726f4ab5cbfdc6b3a5f) | Smoke-test the latest isolated Preview deployment URL |
| 2026-12-30T00:55:36Z | [`3789c1c442d9`](https://github.com/mmd001m-cyber/devicescope/commit/3789c1c442d9179bc718182fc8b77252f4f107bd) | Log sanitized internal errors for Preview diagnostics |
| 2026-12-30T00:53:13Z | [`b44b1b41cee5`](https://github.com/mmd001m-cyber/devicescope/commit/b44b1b41cee545f048e78da2fbbcbad4197658b5) | Expose preview registration error body for diagnosis |
| 2026-12-30T00:52:19Z | [`d782ecd21d86`](https://github.com/mmd001m-cyber/devicescope/commit/d782ecd21d86f1fdf11d1366d576c47676fcd16d) | Add diagnostics for failing Cloudflare Preview health probe |
| 2026-12-30T00:51:19Z | [`cfbf0f00b971`](https://github.com/mmd001m-cyber/devicescope/commit/cfbf0f00b9719d4a4457d6148432e1a1d89e376f) | Add end-to-end smoke tests for isolated Cloudflare branch Preview |
| 2026-12-30T00:48:13Z | [`d69f7c360c26`](https://github.com/mmd001m-cyber/devicescope/commit/d69f7c360c26a5a57f5407877656856048215a84) | Use filesystem-safe names for Worker build artifacts |
| 2026-12-30T00:47:37Z | [`725eb0d44ce3`](https://github.com/mmd001m-cyber/devicescope/commit/725eb0d44ce368854b8f80623f7aed396266e975) | Test service entrypoint routing to User Manager Durable Object |
| 2026-12-30T00:47:31Z | [`e8d17284e65f`](https://github.com/mmd001m-cyber/devicescope/commit/e8d17284e65fa41f69f252e75c800d7fc72c2895) | Route internal User Manager service requests to its Durable Object |
| 2026-12-30T00:46:55Z | [`d200eb87210b`](https://github.com/mmd001m-cyber/devicescope/commit/d200eb87210b2c4008b605fc80a05e294dc92944) | Publish compiled Worker bundles from Preview validation CI |
| 2026-12-30T00:45:58Z | [`8833e81a9400`](https://github.com/mmd001m-cyber/devicescope/commit/8833e81a94006143d7a3932806f4967535a61b34) | Add isolated Durable Object binding to Worker Previews |
| 2026-12-30T00:44:41Z | [`920fa3122f60`](https://github.com/mmd001m-cyber/devicescope/commit/920fa3122f609e672d7ff1cc8e61dc3195c83521) | Require Wrangler with Worker Previews support |
| 2026-12-30T00:44:39Z | [`631469155b23`](https://github.com/mmd001m-cyber/devicescope/commit/631469155b23bf16e7742bb86a0fe4c698354660) | Require Wrangler with Worker Previews support |
| 2026-12-30T00:44:36Z | [`a50c4abb5909`](https://github.com/mmd001m-cyber/devicescope/commit/a50c4abb59091193d97e0d6b038aa5a85807229d) | Configure isolated User Manager service for Worker Previews |
| 2026-12-30T00:43:41Z | [`f134be48a43b`](https://github.com/mmd001m-cyber/devicescope/commit/f134be48a43ba6b61cf37240b19b4a54ebc0af7b) | Cover account lock during committed recovery |
| 2026-12-30T00:43:34Z | [`bbb4a611ac18`](https://github.com/mmd001m-cyber/devicescope/commit/bbb4a611ac1858f97aeacafb1549636e9f5bf469) | Keep account reserved until recovery is finalized |
| 2026-12-30T00:43:04Z | [`8dd574fce8c7`](https://github.com/mmd001m-cyber/devicescope/commit/8dd574fce8c710c79fd25cd87d5f43dca5cd77f6) | Exercise recovery commit stage in API tests |
| 2026-12-30T00:42:54Z | [`61b0459c0816`](https://github.com/mmd001m-cyber/devicescope/commit/61b0459c08162ac14b23284a17419ef9364748e8) | Correct uncommitted reservation expiry expectation |
| 2026-12-30T00:42:48Z | [`e7ad859f25b8`](https://github.com/mmd001m-cyber/devicescope/commit/e7ad859f25b891da273ee0abf339e1e3a7ba110a) | Test committed recovery retries beyond reservation expiry |
| 2026-12-30T00:42:32Z | [`79d825ac15f2`](https://github.com/mmd001m-cyber/devicescope/commit/79d825ac15f2b20d82100c9acd7bfc4eae39d8d5) | Commit recovery reservation before finalizing credentials |
| 2026-12-30T00:42:24Z | [`969a3d47d9d4`](https://github.com/mmd001m-cyber/devicescope/commit/969a3d47d9d457d5a4b5c1be46da54ebc3c0090c) | Harden recovery operation commit and retry lifecycle |
| 2026-12-30T00:08:00Z | [`b4d2e84ac88c`](https://github.com/mmd001m-cyber/devicescope/commit/b4d2e84ac88c89a2329a969bd23de65202f80ff4) | fix(cloudflare): align API worker name with staging project |
| 2026-12-30T00:03:17Z | [`465ce5f84686`](https://github.com/mmd001m-cyber/devicescope/commit/465ce5f84686e944db106725f26b60b5d4389b49) | ci(cloudflare): add isolated User Manager preview config |
| 2026-12-30T00:03:15Z | [`1d8ef8379334`](https://github.com/mmd001m-cyber/devicescope/commit/1d8ef83793343b3e9aba9b463b100c65b19c8473) | ci(cloudflare): add isolated API preview worker config |
| 2026-12-30T00:03:13Z | [`cbe02e372a94`](https://github.com/mmd001m-cyber/devicescope/commit/cbe02e372a94c78fe67f4318937b2aa03bdb72fb) | ci(cloudflare): validate Wrangler configs with dry run |
| 2026-12-30T00:03:04Z | [`128d34b782f2`](https://github.com/mmd001m-cyber/devicescope/commit/128d34b782f2efa778f185d793b986c21c6d09fa) | fix(web): reuse recovery operation id after interrupted request |
| 2026-12-30T00:03:01Z | [`6ff7e4f64052`](https://github.com/mmd001m-cyber/devicescope/commit/6ff7e4f64052b7b85ced82bf64715b49a385de53) | test(auth): cover recovery retries and session revocation |
| 2026-12-30T00:02:28Z | [`93be6ddcc478`](https://github.com/mmd001m-cyber/devicescope/commit/93be6ddcc478b215552825bf95611064d073ac56) | feat(auth): make account recovery resumable and idempotent |
| 2026-12-30T00:02:11Z | [`d184041a760b`](https://github.com/mmd001m-cyber/devicescope/commit/d184041a760bcdaee17f0b3db58ff1de8b8d54f7) | test(recovery): cover reservation replay and finalize |
| 2026-12-30T00:02:09Z | [`1a4160c41385`](https://github.com/mmd001m-cyber/devicescope/commit/1a4160c413859dc6686c8e31ff4da8ce354d3df4) | feat(recovery): add idempotent recovery reservation and finalize |
| 2026-12-29T23:49:20Z | [`348c769785c2`](https://github.com/mmd001m-cyber/devicescope/commit/348c769785c252a9fca4c8995217267f23947912) | docs: record CI results and provider build status |
| 2026-12-29T23:47:41Z | [`37b4067f1fd4`](https://github.com/mmd001m-cyber/devicescope/commit/37b4067f1fd46a08e331ef0d01a62c8dd0f6a724) | docs: add comprehensive DeviceScope history and roadmap |
| 2026-12-29T23:45:12Z | [`e81d4e66e647`](https://github.com/mmd001m-cyber/devicescope/commit/e81d4e66e64783be5132918589f33d031822f6c2) | ci: run Cloudflare authentication tests on PR |
| 2026-12-29T23:45:10Z | [`741cf9da8375`](https://github.com/mmd001m-cyber/devicescope/commit/741cf9da8375842920b4ce93f9bb3c0a1e6f7714) | test(user-manager): cover recovery code lifecycle and event retention |
| 2026-12-29T23:45:08Z | [`c2f18ccaa5b1`](https://github.com/mmd001m-cyber/devicescope/commit/c2f18ccaa5b1d4d8f0b7a47512f42ab7f3ff1465) | test(auth): cover registration validation and logout-all |
| 2026-12-29T23:44:42Z | [`7a2b3cec56e6`](https://github.com/mmd001m-cyber/devicescope/commit/7a2b3cec56e6042fb8e0e1c44d037bf9f15915f8) | feat(web): add recovery form and logout navigation |
| 2026-12-29T23:44:40Z | [`224326c45c39`](https://github.com/mmd001m-cyber/devicescope/commit/224326c45c39d29507b10da4e18e353fb498ff2d) | feat(web): add account recovery and logout flows |
| 2026-12-29T23:44:37Z | [`31831f44ce7d`](https://github.com/mmd001m-cyber/devicescope/commit/31831f44ce7d753b0bc4100273b5b0fe669cb4b0) | test(user-manager): add recovery test runner |
| 2026-12-29T23:44:35Z | [`07dd6043db28`](https://github.com/mmd001m-cyber/devicescope/commit/07dd6043db28a43b34e1ae4543b0d6db4605a65f) | test(auth): add Cloudflare API test runner |
| 2026-12-29T23:44:33Z | [`1322d3eabf33`](https://github.com/mmd001m-cyber/devicescope/commit/1322d3eabf339c7b3951ec1ae2caea2af22b6698) | fix(user-manager): bound recovery event history on initial issuance |
| 2026-12-29T23:44:31Z | [`45a9b6b89c40`](https://github.com/mmd001m-cyber/devicescope/commit/45a9b6b89c4066ca3b29aec112dbcca9aa899a9d) | feat(auth): validate recovery service responses and add logout-all |
| 2026-12-26T16:44:57Z | [`838b4040659a`](https://github.com/mmd001m-cyber/devicescope/commit/838b4040659a77b5f3aabfec8fda3879b53976fc) | phase 2 |

### 11.3 حدود ممیزی فایل‌ها و patch

برای تمام 345 commit، SHA، تاریخ و subject از تاریخچه GitHub استخراج شده است. در این دور، metadata فایل‌های تغییرکرده و patch به‌صورت جداگانه برای تک‌تک commitها واکشی نشده؛ بنابراین جدول بالا تاریخچه commit کامل است، اما هنوز گزارش per-file/per-patch برای هر commit نیست. تغییرات کلیدی انتهای تاریخچه در بخش‌های قبلی این سند توضیح داده شده‌اند و برای diff دقیق هر commit، لینک commit در جدول قابل استفاده است.

### 11.4 مرز شاخه‌ها و وضعیت انتشار

- گزارش و ممیزی فوق مربوط به `work/devicescope-unified-backend-redesign` است.
- هیچ merge به `main` در این عملیات انجام نشده است.
- وضعیت تست‌ها فقط بر مبنای workflow run و log قابل اثبات است؛ ثبت commit تست، به‌تنهایی PASS محسوب نمی‌شود.


## 12. رخداد CI جدید پس از ثبت تاریخچه — 2026-12-31

- Workflow: `phase2-verify`
- Run: [53031697982](https://github.com/mmd001m-cyber/devicescope/actions/runs/53031697982)
- شاخه: `work/devicescope-unified-backend-redesign`؛ commit: `5e4c22ae35a51b712207277ad2ba3d226f7bbe16`
- وضعیت نهایی: `completed / failure`.
- Job: `verify`، شناسه `164209432851`؛ endpoint مربوط به jobs مقدار `steps=[]` برگرداند.
- Run در 2026-12-31T20:15:24Z شروع و در 20:15:29Z پایان یافت؛ هیچ مرحله تست/TypeScript/Prisma از این run قابل اثبات نیست.
- نتیجه: failure پیش از ثبت stepها؛ علت ریشه‌ای از این داده‌ها مشخص نیست. این رخداد نه PASS است و نه شاهدی بر شکست تست‌های برنامه.


## 13. نتیجه ممیزی مستقیم فایل‌ها و patch — اجرای تکمیلی

در این مرحله جزئیات GitHub API برای ۷ commit اخیر شاخه کاری واکشی و patchهای موجود بررسی شدند:

| Commit | فایل(ها) | برداشت از تغییر |
|---|---|---|
| `a1af24d0ed52` | `docs/DEVICE-SCOPE-HISTORY-AND-ROADMAP.md` | اصلاح لینک‌های commit در فهرست تاریخچه |
| `53ca98a413de` | همان گزارش | ثبت رخداد CI جدید و شکست پیش از stepها |
| `830c392e4ade` | همان گزارش | افزودن فهرست تاریخچه شاخه کاری و یادداشت حدود ممیزی |
| `5e4c22ae35a5` | همان گزارش | افزودن گزارش مهندسی و رخدادهای CI در 31 دسامبر |
| `3fc3cba25e89` | `docs/ENGINEERING-EXECUTION-STATUS-2026-12-31.md` | ثبت وضعیت workflow و محدودیت‌های runner/package lock |
| `36816289d4fc` | همان گزارش وضعیت | ثبت نبود lockfile و محدودیت تولید معتبر آن |
| `c58927312849` | همان گزارش وضعیت | مستندسازی تشخیص runner و مرزهای باقی‌مانده persistence |

**محدودیت پوشش:** تاریخچه شاخه کاری در آخرین واکشی ۳۴۵ commit دارد؛ جزئیات فایل/patch برای ۴۹ commit واکشی و بررسی شده و ۲۹۶ commit دیگر هنوز در این ممیزی مستقیم بررسی نشده‌اند. خلاصه patch به داده برگشتی GitHub محدود است؛ هرجا patch ارائه نشده باشد، درباره محتوای دقیق آن commit ادعایی نمی‌شود.

### بررسی لاگ‌های دو اجرای CI اخیر

برای jobهای Taghvim (`164212817541`) و DeviceScope (`164209432851`) درخواست دریافت log انجام شد، اما GitHub پاسخ `404 BlobNotFound` داد. بنابراین log قابل بررسی نبود. شواهد قبلی از jobs API همچنان نشان می‌دهد هر دو Job با `steps=[]` خاتمه یافته‌اند؛ علت ریشه‌ای runner از این داده‌ها قابل تعیین نیست.


## 14. ممیزی مستقیم فایل‌ها و patch — batch دوم

در این batch، diff کامل ۶ commit دیگر از شاخه کاری واکشی و بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `79b0b7e7481d` | `.github/workflows/phase2.yml` | runner از ubuntu-22.04 به ubuntu-24.04 تغییر کرد. |
| `c88657b6d56a` | همان workflow | runner از ubuntu-24.04 به ubuntu-22.04 بازگردانده شد؛ این دو commit نشان‌دهنده رفت‌وبرگشت نسخه runner هستند، نه اثبات رفع مشکل تخصیص runner. |
| `ec15309ac2e0` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | نوع ورودی mockهای pairDevice و saveAgentDevice از Record<string, unknown> به Record<string, any> تغییر کرد. این تغییر در تست‌ها شل‌تر کردن type contract است؛ موفقیت typecheck از آن قابل استنتاج نیست. |
| `9ad20be8a49e` | `docs/ENGINEERING-EXECUTION-STATUS-2026-12-31.md` | مستند hardening: اصلاح fallback persistence بازگشتی، token-hash compare-and-set fence برای جلوگیری از نوشتن Agent پس از revoke، تغییر lookup مالک برای مشاهده دستگاه revoked، جلوگیری از emergency action روی دستگاه revoked، و افزایش تست‌ها. همان سند صریحاً می‌گوید تست‌ها هنوز اجرا نشده‌اند و CI runner کار نمی‌کند. |
| `65b434f3dc90` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | bearer آزمایشی به رشته ۶۴ کاراکتری تغییر کرد تا قالب معتبر مورد انتظار تست hash را داشته باشد؛ این صرفاً اصلاح داده تست است. |
| `de7c72a19318` | همان تست | تابع emptySnapshot اضافه و mock مربوط به snapshot store به سازنده SafeFamState تزریق شد؛ هدف، فراهم کردن وابستگی snapshot در تست‌های PostgreSQL route است. diff نشان می‌دهد پیش از این مقدار undefined تزریق می‌شد. |

**یادداشت فنی:** تغییر runner در دو commit متوالی به‌تنهایی runner allocation را حل نمی‌کند. مستند hardening خودش مرزهای باز را مشخص کرده: تست‌های committed اما unexecuted، نبود محیط PostgreSQL در دسترس برای آزمون integration/concurrency، باقی‌ماندن مرزهای snapshot در بخش‌های دیگر، نیاز به lockfile و npm ci، و عدم مجوز Production. این موارد باید در نتیجه ممیزی به‌عنوان blockers ثبت بمانند.

**وضعیت به‌روز پوشش:** ۴۹ commit یکتا از تاریخچه فعلی دارای واکشی و بررسی مستقیم فایل/patch هستند؛ شاخه هدف همچنان `work/devicescope-unified-backend-redesign` است.


## 15. ممیزی مستقیم فایل‌ها و patch — batch سوم

۶ commit دیگر از شاخه کاری با diff کامل بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `a374a26fbc5f` | `cloudflare/safefam-api/src/index.ts` | مسیرهای emergency start و stop اکنون در صورت revoked بودن دستگاه با HTTP 409 رد می‌شوند؛ کنترل location consent در مسیر start همچنان برقرار است. |
| `2f404f209bee` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | regex assertion مربوط به token_hash در SQL از escape دوگانه به escape متناسب با regex اصلاح شد؛ assertion مربوط به sync_history و شناسه owner نیز باقی است. |
| `9fadac128484` | همان تست | mockهای DeviceRepository در تست‌های list/read/revoke با متدهای جدید pairing و Agent تکمیل شدند؛ تغییرات عمدتاً سازگارسازی test doubles با interface توسعه‌یافته است. |
| `c336d2897cf2` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | دو تست اضافه شد: lookup دستگاه revoked با قید owner و آزمون رد update عامل در صورت عدم تطابق token hash اصلی. تست‌ها در commit تعریف شده‌اند، اما اجرا شدنشان از diff قابل اثبات نیست. |
| `200f575af5c9` | همان تست | syntax یک mock query اصلاح شد و assertion صریحی برای شرط SQL شامل token_hash و revoked_at اضافه شد؛ expected token hash در پارامتر آخر assert می‌شود. |
| `1596bde4e5a9` | `cloudflare/safefam-api/src/index.ts` | interface متد saveAgentDevice پارامتر expectedTokenHash اختیاری گرفت؛ مقدار token hash زمان احراز هویت حفظ و به persistDevice پاس داده می‌شود تا update به همان credential اولیه fence شود. |

**نکته امنیتی/صحت:** منطق token fence در source و تست‌های متناظر قابل مشاهده است؛ اما اثبات رفتار race در PostgreSQL واقعی به اجرای integration test هم‌زمان نیاز دارد. تست‌های موجود و assertions، به‌تنهایی نتیجه اجرایی PASS محسوب نمی‌شوند.

**پوشش فعلی:** ۴۹ از ۳۴۵ commit؛ ۲۹۶ commit دیگر باقی مانده‌اند.


## 16. ممیزی مستقیم فایل‌ها و patch — batch چهارم

۶ commit دیگر بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `e12d5dbe0a52` | `cloudflare/safefam-api/src/index.ts` | getOwnedDevice از مسیر غیرمستقیم getActiveAgentDevice به SELECT کامل رکورد دستگاه تغییر کرد و فیلدهای revoked/consent/records و وضعیت emergency را map می‌کند؛ saveAgentDevice اکنون UPDATE را به id + token_hash مورد انتظار + revoked_at IS NULL محدود می‌کند. |
| `c0f8e1a0eae6` | همان فایل | در مسیر fallback غیر-Hyperdrive، persistDevice به‌جای فراخوانی بازگشتی خودش، this.saveState(db) را صدا می‌زند؛ اصلاح recursion. |
| `9b9ba8f2e873` | `docs/ENGINEERING-EXECUTION-STATUS-2026-12-31.md` | وضعیت مستند اصلاح شد: مسیرهای owner-facing device permissions، emergency start/stop/report، usage report و sync-status از snapshot به normalized device repository منتقل شده‌اند؛ session/account و سایر application state هنوز snapshot-backed هستند. |
| `cc39d8b2e619` | `cloudflare/safefam-api/src/index.ts` | castهای saveAgentDevice در دو مسیر از DeviceRecord به Record<string, any> تغییر کردند؛ این تغییر نوع‌دهی است و به‌تنهایی اعتبار runtime را تضمین نمی‌کند. |
| `cf8649f98bd4` | همان فایل | مسیرهای usage report، emergency report، emergency start/stop، permissions و sync-status به ownedDevice منتقل شدند؛ نوشتن emergency start/stop از saveState به persistOwnedDevice تغییر کرد؛ helper ownedDevice و persistOwnedDevice برای Hyperdrive و fallback اضافه شدند. |
| `e773e4afa585` | `cloudflare/safefam-api/src/index.ts` | نسخه اولیه getOwnedDevice اضافه شد که ابتدا device id و owner id را validate می‌کند، token_hash را با هر دو شرط owner scope می‌خواند و سپس از getActiveAgentDevice استفاده می‌کند. commit بعدی این lookup را برای پشتیبانی از revoked device به SELECT کامل ارتقا داد. |

**نکات پیگیری:** مسیر getOwnedDevice در commit اولیه هنوز به active-agent lookup وابسته بود؛ اصلاح بعدی e12d5d آن را به خواندن مستقیم رکورد تغییر داد. مسیر persistOwnedDevice در Hyperdrive از saveAgentDevice استفاده می‌کند؛ باید بررسی شود عملیات owner emergency stop برای دستگاه revoked با قید revoked_at IS NULL سازگار است یا خیر. همچنین fallback snapshot و مسیر normalized باید در integration test با سناریوهای revoked و concurrent write پوشش داده شوند.

**پوشش فعلی:** ۴۹ از ۳۴۵ commit؛ ۲۹۶ commit دیگر باقی مانده‌اند.


## 17. ممیزی مستقیم فایل‌ها و patch — batch پنجم

۶ commit دیگر بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `d1704162f526` | `docs/ENGINEERING-EXECUTION-STATUS-2026-12-31.md` | وضعیت آن زمان را ثبت می‌کند: transactional pairing و normalized Agent persistence پیاده شده، اما runner CI قبل از اجرای stepها متوقف می‌شود؛ تست‌ها PASS نشده‌اند و staging migration/rollback و Android E2E انجام نشده‌اند. این سند مربوط به نقطه زمانی قبل از تکمیل مسیرهای owner-facing است. |
| `5d1f8143d4fe` | `cloudflare/safefam-api/src/index.ts` | cast خروجی getActiveAgentDevice به DeviceRecord به unknown as DeviceRecord تغییر کرد؛ این تغییر صرفاً عبور از ناسازگاری نوع TypeScript است و اعتبار mapping را تضمین نمی‌کند. |
| `8dabd17adb1e` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | دو تست repository اضافه شد: احراز هویت Agent فقط از token hash فعال و mapping state؛ و ذخیره consent/telemetry/batches/sync history در normalized device state. |
| `0b9c683644fc` | `cloudflare/safefam-api/src/index.ts` | مسیر agent/* در حالت Hyperdrive برای token lookup و persistence به DeviceRepository هدایت شد؛ در fallback غیر-Hyperdrive، persistDevice به‌صورت بازگشتی خودش را فراخوانی می‌کند که یک نقص واقعی است و در commit بعدی اصلاح شد. |
| `a64436fd1567` | `cloudflare/safefam-api/src/index.ts` | getActiveAgentDevice و saveAgentDevice در PostgresDeviceRepository اضافه شدند؛ خواندن فقط دستگاه revoked نشده با token hash را برمی‌گرداند و stateهای consent/records/seen IDs/batches/sync history را map می‌کند؛ update وضعیت Agent را در جدول devices ذخیره می‌کند. |
| `33e3f8b9ea53` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | خطای نحوی در mock query مربوط به تست pairing اصلاح شد؛ diff یک اصلاح syntax در test double است. |

**نکات پیگیری:** commit 0b9c683 دارای recursion در fallback است؛ این موضوع با c0f8e1a0 اصلاح شد و در batch قبلی ثبت شده است. پیاده‌سازی saveAgentDevice در این مرحله update را فقط بر اساس device id انجام می‌داد؛ بعداً شرط token hash و revoked_at به آن اضافه شد. این توالی مهم است و باید در گزارش نهایی به‌عنوان hardening بعدی، نه ویژگی نسخه اولیه، فهمیده شود.

**پوشش فعلی:** ۴۹ از ۳۴۵ commit؛ ۲۹۶ commit دیگر باقی مانده‌اند.


## 18. ممیزی مستقیم فایل‌ها و patch — batch ششم

۶ commit دیگر بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `1c0de7f48753` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | تست‌های transaction pairing اضافه شدند: قفل owner، حذف کدهای قبلی، درج کد جدید و COMMIT؛ تست دوم ترتیب قفل pairing code/owner/license، شمارش seat و درج device را بررسی می‌کند. در mock اولیه یک syntax issue در این commit دیده می‌شود که در commit بعدی اصلاح شد. |
| `a68bee1c73b0` | `cloudflare/safefam-api/src/index.ts` | interface متدهای issuePairingCode و pairDevice اضافه شد؛ مسیر صدور pairing code و مصرف آن در Hyperdrive به repository منتقل شد و مسیر fallback snapshot حفظ شد؛ transaction و seat/licensing logic به repository واگذار شد. |
| `00e0b588a417` | `cloudflare/safefam-api/src/index.ts` | متدهای transactional pairing به PostgresDeviceRepository اضافه شدند؛ عملیات صدور کد و pairing در transaction اجرا و با lock/consume/insert و commit مدیریت می‌شوند. |
| `0e2e62c70aa2` | `docs/ENGINEERING-EXECUTION-STATUS-2026-12-31.md` | سند وضعیت مهندسی و blockerهای Hyperdrive consistency را ایجاد/ثبت کرد؛ این یک تغییر مستنداتی است و شواهد اجرای تست محسوب نمی‌شود. |
| `83dd09b59a85` | `docs/ENGINEERING-EXECUTION-STATUS-2026-12-31.md` | roadmap اجرایی مرحله‌ای و معیارهای پذیرش برای CI، device lifecycle، auth/session، telemetry، staging، security، web، Android و release ثبت شد؛ تأکید سند بر عدم Production deploy بدون تأیید مالک است. |
| `9ee7cc5474ca` | `docs/DEVICE-SCOPE-MASTER-ROADMAP.md` | نقشه‌راه جامع DeviceScope با فازبندی و معیارهای پذیرش اضافه شد؛ سند roadmap است، نه مدرک تکمیل یا اجرای تست‌ها. |

**نکات پیگیری:** transaction pairing در این مقطع از مسیر Hyperdrive استفاده می‌کند و fallback قدیمی هنوز وجود دارد؛ consistency بین دو مسیر باید جداگانه تست شود. تست‌های pairing در source ثبت شده‌اند، اما به علت مانع runner، اجرای موفق آن‌ها اثبات نشده است. همچنین mock syntax در commit تست اولیه در commit بعدی اصلاح شده است.

**پوشش فعلی:** ۴۹ از ۳۴۵ commit؛ ۲۹۶ commit دیگر باقی مانده‌اند.


## 19. ممیزی مستقیم فایل‌ها و patch — batch هفتم

۶ commit دیگر از DeviceScope بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `28d02a9acc36` | `docs/NON_APK_COMPLETION_STATUS.md` | سند وضعیت به‌روزرسانی شد و تغییرات PostgreSQL اخیر، نبود runner و عدم اجرای تست‌ها را ثبت کرد؛ در آن snapshot pairing و Agent lifecycle هنوز snapshot-based اعلام شده‌اند. |
| `225797842e2d` | `cloudflare/safefam-api/src/index.ts` | replacement token hash در revoke validate شد؛ اگر دستگاه قبلاً revoked باشد ولی revoked_at معتبر نداشته باشد، به‌جای fallback به زمان درخواست خطای inconsistent state ایجاد می‌شود. |
| `8350fc9ac8c4` | `docs/NON_APK_COMPLETION_STATUS.md` | شرح اتصال Hyperdrive، مسیرهای normalized orders/licenses/devices و محدودیت‌های snapshot/auth را گسترش داد؛ سند صریحاً می‌گوید Hyperdrive واقعی و staging import هنوز تنظیم/اجرا نشده‌اند. |
| `0532849cb760` | `cloudflare/safefam-api/test/postgres-device-routing.test.ts` | تست routing فهرست دستگاه‌ها با mock revoke سازگار شد؛ تست delegation مسیر revoke به PostgreSQL اضافه شد و owner id، device id و replacement token hash را assert می‌کند. |
| `af87064a51f3` | `cloudflare/safefam-api/test/postgres-device-repository.test.ts` | سه تست repository برای revoke اضافه شد: مالکیت و چرخش token hash همراه پاک‌سازی consent/emergency، not_found برای دستگاه غیرمالک، و رد UUID نامعتبر پیش از اتصال DB. |
| `796b0b4c56c5` | `cloudflare/safefam-api/src/index.ts` | interface revokeOwnedDevice اضافه و مسیر POST revoke در حالت Hyperdrive به repository هدایت شد؛ توکن جایگزین به‌صورت hash ذخیره می‌شود؛ fallback snapshot برای حالت بدون Hyperdrive حفظ شده است. |

**نکات پیگیری:** revoke اکنون token hash را می‌چرخاند و consent/emergency را پاک می‌کند؛ باید اطمینان حاصل شود همه endpointهای Agent و owner-facing در race هم‌زمان revoke را fail-closed اجرا کنند. سندهای وضعیت، snapshotهای زمانی‌اند و نباید به‌عنوان وضعیت فعلی بدون توجه به commitهای بعدی خوانده شوند.

**پوشش فعلی:** ۴۹ از ۳۴۵ commit؛ ۲۹۶ commit دیگر باقی مانده‌اند.


## 20. ممیزی مستقیم فایل‌ها و patch — batch هشتم

۶ commit دیگر بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `30fa9e8b061a` | `cloudflare/safefam-api/src/index.ts` | revokeOwnedDevice در repository اضافه شد؛ update فقط برای device id + owner id + revoked_at IS NULL انجام می‌شود، token hash عوض و consent/emergency پاک می‌شود؛ در صورت عدم update، وضعیت موجود برای idempotent replay خوانده می‌شود. |
| `90f318496a20` | `docs/NON_APK_COMPLETION_STATUS.md` | snapshot مستندات به‌روزرسانی شد؛ در این مقطع سفارش‌ها و لایسنس‌ها normalized بودند، اما pairing/device lifecycle و session هنوز بخشی از snapshot compatibility بودند. |
| `97ba75d0be02` | `cloudflare/safefam-api/test/postgres-order-repository.test.ts` | تست فهرست سفارش مدیر با LEFT JOIN لایسنس و تست license lookup با owner/redeemed/expiry filters اضافه شد. |
| `6149a3f1aef7` | `cloudflare/safefam-api/test/postgres-order-routing.test.ts` | mockهای routing سفارش برای listAllOrders و findActiveRedeemedLicense تکمیل شدند. |
| `50c02071442f` | `cloudflare/safefam-api/src/index.ts` | interface متدهای listAllOrders و findActiveRedeemedLicense اضافه شد؛ مسیر admin/orders در Hyperdrive از repository می‌خواند؛ lookup لایسنس هنگام pairing در Hyperdrive از PostgreSQL انجام می‌شود، اما شمارش device seat در این نسخه هنوز از db.devices snapshot بود. |
| `f023a0b1842e` | `cloudflare/safefam-api/src/index.ts` | listAllOrders با LEFT JOIN licenses و findActiveRedeemedLicense با فیلتر user_id، redeemed_by_user_id و expires_at پیاده‌سازی شد. |

**نکات پیگیری:** در commit 50c020، lookup لایسنس normalized شده اما شمارش seatها از snapshot devices انجام می‌شود؛ این مرز دو منبع حقیقت، در commitهای transactional pairing بعدی باید با قفل و شمارش DB یکپارچه شود. تست‌های اضافه‌شده به‌تنهایی اجراشدن موفق را اثبات نمی‌کنند.

**پوشش فعلی:** ۴۹ از ۳۴۵ commit؛ ۲۹۶ commit دیگر باقی مانده‌اند.


## 21. ممیزی مستقیم فایل‌ها و patch — batch نهم

۶ commit قدیمی‌تر از مسیر مهاجرت و کنترل export بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `c7e96bd04f34` | `cloudflare/safefam-api/wrangler.jsonc` | مقدار ENVIRONMENT=staging به vars اضافه شد؛ این مقدار پیش‌فرض در پیکربندی Worker است و باید در محیط‌های دیگر override/کنترل شود. |
| `5715ff1b6f15` | `cloudflare/safefam-api/src/index.ts` و type Env | endpoint خروجی state علاوه بر ENABLE_STATE_EXPORT، مقدار ENVIRONMENT=staging را الزام می‌کند؛ در غیر staging حتی با token و flag فعال، 404 می‌دهد. |
| `90d4337c1011` | `scripts/import-state-to-postgres.ts` | شرط خالی بودن مقصد از سه جدول user/device/order به شمارش ۲۰ جدول گسترش یافت؛ import در transaction فقط در دیتابیس کاملاً خالی ادامه می‌یابد. |
| `7458347f8d70` | `scripts/verify-state-import.ts` | fixture تست import اکنون وجود حساب legacy_reset و حفظ passwordResetRequired=true را بررسی می‌کند. |
| `d9fb9292099c` | `scripts/fixtures/state-import.json` | حساب legacy_reset با passwordResetRequired=true به fixture اضافه شد تا مهاجرت این وضعیت قدیمی قابل آزمون باشد. |
| `7d4a0e2faa1f` | `scripts/import-state-to-postgres.ts` | اعتبارسنجی snapshot نوع boolean برای passwordResetRequired را می‌پذیرد؛ mapping به DB از شرط قدیمی !salt به مقدار صریح true تغییر کرد تا الزام reset از دست نرود. |

**نکات پیگیری:** ENVIRONMENT در wrangler vars به‌عنوان staging پیش‌فرض تعریف شده است؛ این تنظیم به‌تنهایی تضمین نمی‌کند محیط production هرگز staging تلقی نشود، بنابراین deployment configuration و overrideهای محیطی باید مستقل بررسی شوند. import اکنون خالی بودن جداول بیشتری را بررسی می‌کند، اما صحت کامل جدول‌های شمارش‌شده باید با schema و هر جدول جدید در آینده همگام بماند. fixture حفظ passwordResetRequired را نشان می‌دهد، ولی اجرای موفق import/verify در CI جداگانه لازم است.

**پوشش به‌روز:** ۵۵ commit یکتا از تاریخچه فعلی ۳۴۹ commitی دارای بررسی مستقیم فایل/patch هستند؛ ۲۹۱ commit دیگر باقی مانده‌اند. شاخه هدف همچنان `work/devicescope-unified-backend-redesign` است.


## 22. ممیزی مستقیم فایل‌ها و patch — batch دهم

۶ commit دیگر در لایه runbook، import و کنترل کیفیت Worker بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `63d70e3d7e1c` | `docs/NON_APK_COMPLETION_STATUS.md` | وضعیت آخرین run CI را از 53003839856 به 53003919187 به‌روزرسانی کرد؛ در هر دو مورد runner تخصیص نیافته و step/log ایجاد نشده بود. |
| `3828ac869b3e` | `docs/STAGING-STATE-MIGRATION-RUNBOOK.md` | بخش فعال‌سازی Hyperdrive جابه‌جا شد تا ابتدا dry-run/import و سپس اتصال staging انجام شود؛ متن نهایی روشن می‌کند تا قبل از binding واقعی Hyperdrive، Worker همچنان از Durable Object به‌عنوان منبع state استفاده می‌کند. |
| `2e37a9a3d0b6` | `docs/NON_APK_COMPLETION_STATUS.md` | نسخه pg حداقل 8.16.3 و وجود تست‌های واحد checksum/fail-closed را مستند کرد؛ در همان سند تصریح شده Hyperdrive واقعی هنوز ساخته و به پیکربندی اضافه نشده است. |
| `4f8780900248` | `.github/workflows/phase2.yml` | مرحله CI پس از npm test، اجرای npm run typecheck را نیز اضافه کرد؛ اجرای واقعی این مرحله در runهای بعدی به دلیل عدم تخصیص runner اثبات نشد. |
| `d67671fe347c` | `cloudflare/safefam-api/tsconfig.json` | TypeScript با strict=true، noEmit، ES2022، moduleResolution Bundler و پوشش src/test پیکربندی شد؛ فایل types به Node محدود شده است. |
| `47d0822347ab` | `cloudflare/safefam-api/package.json` | TypeScript و @types/node به devDependencies و اسکریپت typecheck به package scripts اضافه شد؛ تست با tsx باقی ماند. |

**نکات پیگیری:** افزودن typecheck به workflow کیفیت gate را بهتر می‌کند، اما بدون runner تخصیص‌یافته هیچ نتیجه‌ای برای آن وجود ندارد. همچنین در این مقطع npm install به‌جای npm ci در workflow استفاده می‌شود؛ برای buildهای تکرارپذیر باید وجود و نگهداری lockfile و استفاده از نصب مبتنی بر lockfile بررسی شود. runbook صریحاً از فعال‌سازی production یا cutover بدون staging واقعی منع می‌کند.

**پوشش به‌روز:** ۵۵ commit یکتا از تاریخچه ۳۴۹ commitی فعلی دارای بررسی مستقیم فایل/patch هستند؛ ۲۹۱ commit دیگر باقی مانده‌اند.


## 23. ممیزی مستقیم فایل‌ها و patch — batch یازدهم

۶ commit دیگر از مسیر PostgreSQL snapshot و fail-closed بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `16b35f8bdb3c` | `cloudflare/safefam-api/test/postgres-state-routing.test.ts` | تست ثبت حساب در حالت Hyperdrive بررسی می‌کند state در PostgreSQL ذخیره شود و Durable Object خوانده/نوشته نشود؛ تست دوم نبود snapshot را با 503 و بدون fallback به DO انتظار دارد. |
| `e0de7fa125d7` | `cloudflare/safefam-api/src/index.ts` | StateSnapshotStore و factory تزریقی به SafeFamState اضافه شد تا مسیر PostgreSQL قابل تست deterministic باشد؛ در نبود Hyperdrive، Durable Object همچنان مسیر fallback است. |
| `16f9ab1bfcf4` | `docs/NON_APK_COMPLETION_STATUS.md` | وضعیت آن snapshot را اصلاح کرد: Hyperdrive اختیاری و adapter snapshot موجود است، اما شناسه واقعی هنوز تنظیم نشده و API هنوز JSON snapshot می‌خواند/می‌نویسد؛ CRUD نرمال‌شده هنوز مرحله بعدی است. |
| `4c3b42485517` | `docs/STAGING-STATE-MIGRATION-RUNBOOK.md` | دستورالعمل فعال‌سازی Hyperdrive staging به runbook اضافه شد؛ صریحاً binding واقعی حساب مالک، checksum و fail-closed را لازم می‌داند و محدودیت JSON snapshot را ثبت می‌کند. |
| `0ce20b210ea1` | `cloudflare/safefam-api/test/postgres-state.test.ts` | تست checksum mismatch اضافه شد؛ snapshot با checksum اشتباه باید reject شود. |
| `c579f6922a60` | `scripts/verify-state-import.ts` | پس از import، وجود ردیف worker_state_snapshots با شناسه ثابت، checksum ۶۴ کاراکتری hex و حفظ نقشه کاربران سازگاری بررسی می‌شود. |

**نکات پیگیری:** این مجموعه تست‌ها fail-closed و عدم استفاده از DO در حالت Hyperdrive را هدف می‌گیرند؛ اما factoryهای mock و تست‌های واحد جای اتصال واقعی Hyperdrive، آزمون transaction با PostgreSQL واقعی، بازیابی backup و آزمون cutover را نمی‌گیرند. در نسخه‌ای از معماری که در این commitها مستند شده، منبع state همچنان یک JSON snapshot است و نباید با مهاجرت کامل CRUD به جداول normalized اشتباه شود.

**پوشش به‌روز:** ۶۱ commit یکتا از تاریخچه ۳۴۶ commitی فعلی دارای بررسی مستقیم فایل/patch هستند؛ ۲۸۸ commit دیگر باقی مانده‌اند.



## 24. ممیزی مستقیم فایل‌ها و patch — batch دوازدهم

۶ commit دیگر از مسیر checksum snapshot و اتصال persistence بررسی شد:

| Commit | فایل | یافته مستند از diff |
|---|---|---|
| `45ae0edcc4f8` | `cloudflare/safefam-api/test/postgres-state.test.ts` | mock خواندن SELECT را به بازگرداندن checksum نیز مجهز کرد تا تست adapter با قرارداد جدید خواندن state و checksum سازگار شود. |
| `b1596c796e5c` | `backend/scripts/import-worker-state.ts` | فیلد exportedAt به نوع Snapshot افزوده شد؛ canonicalJson برای مرتب‌سازی کلیدهای object و checksum پایدار اضافه شد؛ هنگام انتقال، format و exportedAt از workerState جدا شدند و snapshot سازگاری به‌همراه SHA-256 در همان transaction درج می‌شود. |
| `56055da5372a` | `cloudflare/safefam-api/src/postgres-state.ts` | خواندن snapshot اکنون state و checksum را می‌گیرد و checksum محاسبه‌شده از canonical JSON را مقایسه می‌کند؛ mismatch خطا می‌دهد. نوشتن نیز checksum را از canonical JSON می‌سازد، نه JSON.stringify خام. |
| `89b6bc477193` | `cloudflare/safefam-api/src/index.ts` | مسیر fallback در saveState از فراخوانی بازگشتی saveState به نوشتن مستقیم در Durable Object تغییر کرد؛ این تغییر recursion بی‌نهایت در شاخه بدون Hyperdrive را رفع می‌کند. |
| `6dfd9df78139` | `cloudflare/safefam-api/src/index.ts` | تعداد زیادی از مسیرهای تغییر state، از register/login/session و recovery تا pairing، sync، SOS، order/license و admin به saveState منتقل شدند تا مسیر انتخاب‌شده persistence را طی کنند. |
| `a97174a5caa4` | `cloudflare/safefam-api/src/index.ts` | adapter PostgreSQL و انتخاب load/save بر اساس HYPERDRIVE اضافه شد؛ در صورت نبود snapshot هنگام فعال بودن Hyperdrive پاسخ 503 می‌دهد. اما شاخه fallback داخل saveState در همین patch به‌اشتباه خودش را بازگشتی صدا می‌زند؛ commit بعدی 89b6bc این recursion را اصلاح کرد. خطاهای load نیز fail-closed و با 503 پاسخ داده می‌شوند. |

**نکات پیگیری:** این توالی نشان می‌دهد checksum canonical در هر دو سمت import و runtime هم‌راستا شده و خواندن snapshot در صورت mismatch fail می‌شود. همچنین یک regression واقعی در fallback ذخیره‌سازی (recursion) در patch اولیه معرفی و در commit بعدی اصلاح شده است. باید در بررسی‌های بعدی مطمئن شد تمام مسیرهای نوشتن state از adapter عبور می‌کنند و مسیر fallback و Hyperdrive هر دو با تست اجراشده پوشش دارند. وجود patch تست یا نام تست به معنی PASS شدن آن نیست؛ وضعیت runner و اجرای واقعی PostgreSQL/Hyperdrive همچنان جداگانه باید اثبات شود.

**پوشش به‌روز:** ۶۷ commit یکتا از ۳۵۰ commit موجود در شاخه پیش از این به‌روزرسانی گزارش دارای بررسی مستقیم فایل/patch هستند؛ ۲۸۳ commit دیگر باقی مانده‌اند. این شمارش commit گزارش حاضر را که اکنون به شاخه افزوده می‌شود، در مخرج ۳۵۰ منظور نمی‌کند. شاخه هدف همچنان `work/devicescope-unified-backend-redesign` است و هیچ merge یا deploy انجام نشده است.
