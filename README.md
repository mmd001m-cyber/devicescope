# Safe Fam — فاز ۲ (دیتابیس)

## پیش‌نیازها

- Node.js 22
- Docker همراه با Docker Compose v2
- Bash (در ویندوز از Git Bash یا WSL استفاده کنید)
- پورت آزاد 5432 و اتصال اینترنت

## روش ۱: اجرای همه تست‌ها با یک دستور

    bash scripts/verify-phase2.sh

خروجی در `verify-phase2.log` ذخیره می‌شود. اجرای موفق با `ALL CHECKS PASSED` تمام می‌شود.

## روش ۲: GitHub Actions

### بارگذاری (روی کامپیوتر)

۱. در github.com/new یک مخزن با حالت **Private** بسازید و README اضافه نکنید.
۲. ZIP را باز کنید و داخل پوشه `devicescope` دستورهای زیر را بزنید (`USER` را عوض کنید):

    git init -b main
    git add .
    git commit -m "phase 2"
    git remote add origin https://github.com/USER/devicescope.git
    git push -u origin main

۳. تب **Actions** ← `phase2-verify`. جدول نتایج در Summary همان اجراست.

بدون Git: فایل‌ها را با «Add file ← Upload files» بارگذاری کنید. اگر پوشه `.github` منتقل نشد، با «Add file ← Create new file» فایلی به مسیر `.github/workflows/phase2.yml` بسازید و محتوای آن را جای‌گذاری کنید.

### بعد از اجرای موفق

Migration اولیه در مخزن موجود است. فقط `package-lock.json` را از `phase2-result` بردارید، در `backend/` قرار دهید، Commit کنید و دوباره تست بگیرید.

## رضایت و شفافیت

- همه قابلیت‌های جمع‌آوری به‌طور پیش‌فرض خاموش‌اند.
- جدول `consent_records` سابقه دادن و پس‌گرفتن رضایت را نگه می‌دارد (API آن در فاز ۳ اضافه می‌شود).
- حذف دستگاه، همه داده‌های آن را حذف می‌کند.

### خطاهای احتمالی

| خطا | راه‌حل |
|---|---|
| Workflow دیده نمی‌شود | مسیر باید دقیقاً `.github/workflows/phase2.yml` در ریشه مخزن باشد |
| `private` ناموفق | مخزن را Private کنید |
| `refusing to allow ... workflow` هنگام Push | توکن به دسترسی `workflow` نیاز دارد |
| `ETARGET` در نصب | نسخه پکیج در npm پیدا نشده است؛ لاگ را بفرستید |
| `E429` یا خطای دریافت Image | خطای موقت شبکه؛ Re-run کنید |
| خطای Type یا Migration | لاگ همان مرحله را بفرستید |
| Actions اجرا نمی‌شود | فعال بودن Actions و سقف دقیقه‌های رایگان حساب را بررسی کنید |

## روش ۳: اجرای دستی

    docker compose -f deploy/docker-compose.dev.yml up -d --wait
    cd backend
    cp .env.example .env
    npm install
    npm run db:migrate
    npm run db:seed
    npm run db:verify
    npm run typecheck

Migration اولیه همراه پروژه است.

## بعد از اولین اجرای موفق

فایل `backend/package-lock.json` را Commit کنید.

## توقف و پاک‌سازی

    docker compose -f deploy/docker-compose.dev.yml down      # توقف
    docker compose -f deploy/docker-compose.dev.yml down -v   # حذف کامل داده‌های آزمایشی

## نکته‌ها

- رمز دیتابیس در این فایل‌ها فقط برای توسعه محلی است.
- حساب آزمایشی `demo@devicescope.test` امکان ورود ندارد.
- اگر پورت 5432 اشغال است، پورت سمت میزبان را در فایل Compose و در `.env` تغییر دهید.

## فاز ۳ (در حال انجام)

اجرا: `cd backend && npm run build && npm start` — تست: `npm test`. فهرست API در `PHASE-3-REPORT.md`.

## مرحله ۲الف

اتصال دستگاه، رضایت و دریافت داده. جزئیات در `PHASE-3-REPORT.md`. پیش از اجرا: `npx prisma migrate deploy`.

## تغییرات سخت‌سازی ۱

- `POST auth/password` با `{currentPassword, newPassword}`: نشست فعلی می‌ماند و بقیه باطل می‌شوند.
- `POST auth/logout-all`: همه نشست‌های وب و کدهای Pairing باطل می‌شوند (توکن دستگاه‌ها تغییر نمی‌کند).
- `POST agent/sync`: رکورد نامعتبر فقط خودش رد می‌شود و در `invalid: [{list, index}]` برمی‌گردد. خطای ساختار کل بسته همچنان 400 است.
- Audit Log: ورود، خروج، تغییر رمز، مشاهده داده‌ها و تغییر تنظیمات دستگاه ثبت می‌شود.

## دمو و ورود ماندگار

- `POST devices/pairing-code` با `{demo: true}`: یک دمو برای هر حساب.
- تایمر ۳ دقیقه‌ای از اولین رضایت شروع می‌شود و `demoEndsAt` در `GET agent/settings` برمی‌گردد.
- قابلیت‌ها: مکان، رویدادها، مشخصات و وضعیت اتصال، و `POST agent/sos-test` (بدون ارسال پیام واقعی). مصرف برنامه‌ها در دمو نیست.
- داده‌های دمو یک ساعت بعد از پایان پاک می‌شوند. سابقه رضایت می‌ماند.
- `POST auth/login` با `remember: true`: نشست ۳۰ روزه (پیش‌فرض ۷ روز).

## نام کاربری و کلمات بازیابی (جایگزین ایمیل)

- نام کاربری: ۴ تا ۳۰ نویسه انگلیسی، عدد، `_` یا `.`، با شروع حرف. یکتا است و API برای تغییر آن وجود ندارد.
- `GET auth/username-available?username=`، `POST auth/register` (۲۴ واژه (۲۶۴ بیت آنتروپی) را فقط یک بار برمی‌گرداند).
- `POST auth/recover` با `{username, words, newPassword}` و `POST auth/recovery-words` با `{password}`.
- مدت دمو اکنون ۲ دقیقه است.
- حساب‌های قدیمی ساخته‌شده با ایمیل دیگر قابل ورود نیستند.


## Safe Fam — حساب، بازیابی و رضایت
- ثبت‌نام بدون ایمیل با نام کاربری یکتا (۴ تا ۳۰ نویسه) و رمز حداقل ۸ نویسه؛ صفحه Android تکرار رمز را پیش از ارسال بررسی می‌کند.
- کد بازیابی جدید ۲۴ واژه تصادفی از فهرست ۲۰۴۸ واژه‌ای (۲۶۴ بیت آنتروپی) است. متن اصلی فقط یک‌بار برگردانده می‌شود؛ سرور scrypt salted hash را نگه می‌دارد.
- اثر انگشت SHA-256 کد بازیابی در ستون دارای UNIQUE index نگهداری می‌شود تا تکرار در سطح دیتابیس رد شود. در برخورد تصادفی، تولید مجدد انجام می‌شود؛ شاخص یکتا آخرین مرجع است.
- بازیابی حساب کد قبلی را یک‌بارمصرف می‌کند، رمز را عوض می‌کند، نشست‌های قبلی را باطل می‌کند و کد تازه‌ای نمایش می‌دهد.
- مرور رضایت A تا N در اولین ورود به‌صورت مرحله‌ای ارائه می‌شود. این مرور جایگزین مجوز Android نیست؛ مجوز واقعی هر قابلیت فقط هنگام استفاده و از مسیر رسمی سیستم درخواست می‌شود.
- ورود بیومتریک اختیاری است و فقط در صورت پشتیبانی دستگاه و آماده‌بودن احراز هویت فعال می‌شود؛ در نبود پشتیبانی، ورود با رمز باقی می‌ماند.
