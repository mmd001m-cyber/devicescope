package app.safefamily

data class FeatureSpec(
  val key: String,
  val title: String,
  val ownerAction: String,
  val platformGate: String,
  val safeScope: String
)

/**
 * DeviceScope A-N capability foundation.
 * Product capability catalog only. A listed feature is not automatically active.
 * Each implementation must obtain its own Android/system authorization and explicit consent.
 */
object FeatureCatalog {
  val all = listOf(
    FeatureSpec("location", "موقعیت مکانی", "فعال‌سازی جداگانه و اعلان پایش", "مجوز موقعیت Android و محدودیت‌های پس‌زمینه", "موقعیت فقط در بازه و هدف اعلام‌شده"),
    FeatureSpec("screen", "اشتراک‌گذاری صفحه", "شروع نشست از خود گوشی و تأیید پنجره سیستم", "MediaProjection consent برای هر نشست", "بدون ضبط یا انتقال پنهانی"),
    FeatureSpec("microphone", "میکروفن", "شروع مستقیم توسط صاحب گوشی و اعلان دائمی", "مجوز RECORD_AUDIO و Foreground Service مجاز", "بدون شنود از راه دور یا پنهانی"),
    FeatureSpec("camera", "دوربین", "بازکردن دوربین با اقدام مستقیم کاربر", "مجوز CAMERA و محدودیت‌های سرویس", "فقط ثبت و ارسال مورد تأیید کاربر"),
    FeatureSpec("files", "فایل‌ها", "انتخاب فایل/پوشه توسط صاحب دستگاه", "Storage Access Framework", "فقط URIهای انتخاب‌شده"),
    FeatureSpec("gallery", "گالری", "انتخاب تصاویر توسط صاحب دستگاه", "Android Photo Picker", "بدون پیمایش کل گالری"),
    FeatureSpec("sms", "پیامک‌ها", "خروجی انتخابی و تأییدشده توسط صاحب گوشی", "نقش/مجوز محدود SMS و سیاست فروشگاه", "عدم جمع‌آوری پنهان محتوای پیام"),
    FeatureSpec("callLog", "گزارش تماس", "مجوز واجد شرایط یا خروجی انتخابی", "محدودیت Call Log و Google Play", "بدون دور زدن نقش‌ها و مجوزها"),
    FeatureSpec("contacts", "مخاطبین", "انتخاب مخاطب یا مجوز روشن و قابل لغو", "Contacts Provider و runtime permission", "حداقل فیلدهای مورد نیاز"),
    FeatureSpec("deviceInfo", "مشخصات دستگاه", "نمایش و تأیید مشخصات", "Android platform APIs", "فقط اطلاعات غیرحساس و ضروری"),
    FeatureSpec("appInventory", "برنامه‌های نصب‌شده", "انتخاب فهرست یا اعطای دسترسی مجاز", "Package Visibility / Usage Access", "عدم استفاده بی‌دلیل از QUERY_ALL_PACKAGES"),
    FeatureSpec("notifications", "اعلان‌ها", "فعال‌سازی دستی دسترسی اعلان", "Notification Listener special access", "حداقل‌سازی محتوای حساس اعلان"),
    FeatureSpec("activity", "گزارش فعالیت", "شروع/توقف آشکار با رضایت جداگانه", "رویدادهای مجاز و محدود Android", "فقط رویدادهای تعریف‌شده"),
    FeatureSpec("deviceManagement", "مدیریت دستگاه", "تأیید جداگانه هر فرمان", "Device Owner فقط در استقرار مجاز", "بدون قفل، پاک‌سازی یا کنترل مخفیانه")
  )
}
