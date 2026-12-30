package com.devicescope.agent
import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var consent: CheckBox
    private lateinit var locationConsent: CheckBox
    private lateinit var code: EditText
    private val prefs by lazy { getSharedPreferences("agent", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(32, 32, 32, 32) }
        root.addView(TextView(this).apply { text = "DeviceScope Agent"; textSize = 26f })
        root.addView(TextView(this).apply {
            text = "پایش فعالیت فقط با رضایت روشن و مجوز Usage Access فعال می‌شود. فقط شناسه بسته برنامه و مدت استفاده ارسال می‌شود؛ پیام‌ها، اعلان‌ها، مخاطبان، تصویر و صدای دستگاه جمع‌آوری نمی‌شوند."
            textSize = 14f
        })
        status = TextView(this).apply { textSize = 13f; setPadding(0, 20, 0, 20) }
        root.addView(status)
        code = EditText(this).apply { hint = "کد ۱۲ رقمی اتصال از پنل کاربری" }
        root.addView(code)
        root.addView(Button(this).apply { text = "اتصال دستگاه"; setOnClickListener { pairDevice() } })
        consent = CheckBox(this).apply {
            text = "با ثبت نام برنامه‌ها و مدت استفاده آن‌ها موافقم"
            isChecked = prefs.getBoolean("activity_consent", false)
        }
        root.addView(consent)
        root.addView(Button(this).apply { text = "باز کردن مجوز Usage Access"; setOnClickListener { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) } })
        root.addView(Button(this).apply { text = "ثبت رضایت فعالیت"; setOnClickListener { saveConsent() } })
        root.addView(Button(this).apply { text = "لغو رضایت فعالیت"; setOnClickListener { revokeConsent() } })

        root.addView(TextView(this).apply {
            text = "مکان‌یابی اضطراری اختیاری است. فقط پس از فعال‌سازی اضطراری توسط مالک حساب، با رضایت جداگانه روی همین گوشی و مجوز مکان Android، حداکثر هر ۱۵ دقیقه یک موقعیت تازه ارسال می‌شود. موقعیت در حالت عادی جمع‌آوری نمی‌شود. این قابلیت برای دستگاه آفلاین یا محدودشده توسط سازنده تضمین بلادرنگ ندارد."
            textSize = 14f; setPadding(0, 24, 0, 8)
        })
        locationConsent = CheckBox(this).apply {
            text = "موافقم با ارسال موقعیت فقط هنگام حالت اضطراری"
            isChecked = prefs.getBoolean("location_consent", false)
        }
        root.addView(locationConsent)
        root.addView(Button(this).apply { text = "اعطای مجوز مکان در Android"; setOnClickListener { requestLocationPermissions() } })
        root.addView(Button(this).apply { text = "ثبت رضایت مکان‌یابی اضطراری"; setOnClickListener { saveLocationConsent() } })
        root.addView(Button(this).apply { text = "لغو رضایت مکان‌یابی"; setOnClickListener { revokeLocationConsent() } })

        root.addView(Button(this).apply {
            text = "قطع اتصال این دستگاه"
            setOnClickListener {
                if (SecureStore.read(this@MainActivity) == null) {
                    status.text = "این دستگاه متصل نیست."
                } else {
                    prefs.edit().putBoolean("activity_consent", false)
                        .putBoolean("location_consent", false)
                        .putBoolean("revoke_pending", true)
                        .putBoolean("location_revoke_pending", true)
                        .putBoolean("unpair_pending", true).apply()
                    consent.isChecked = false
                    locationConsent.isChecked = false
                    scheduleWorker()
                    status.text = "جمع‌آوری محلی فوراً متوقف شد؛ ابطال توکن سرور پس از اتصال شبکه تکمیل می‌شود."
                }
            }
        })
        setContentView(root)
        refreshStatus()
        if (SecureStore.read(this) != null) scheduleWorker()
    }

    override fun onResume() {
        super.onResume()
        if (::status.isInitialized) {
            if (prefs.getBoolean("activity_consent", false) && !UsageAccess.granted(this)) revokeConsent()
            if (prefs.getBoolean("location_consent", false) && !LocationAccess.granted(this)) revokeLocationConsent()
            refreshStatus()
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_LOCATION) {
            if (LocationAccess.foregroundGranted(this)) {
                if (Build.VERSION.SDK_INT >= 30 && !LocationAccess.backgroundGranted(this)) {
                    status.text = "برای کار زمان‌بندی‌شده در پس‌زمینه، در تنظیمات برنامه گزینه Allow all the time را انتخاب کنید."
                    openAppSettings()
                } else {
                    status.text = "مجوز مکان بررسی شد. حالا رضایت جداگانه مکان‌یابی اضطراری را ثبت کنید."
                }
            } else status.text = "مجوز مکان اعطا نشد؛ مکان‌یابی غیرفعال می‌ماند."
            refreshStatus()
        } else if (requestCode == REQUEST_BACKGROUND_LOCATION) {
            refreshStatus()
        }
    }

    private fun requestLocationPermissions() {
        if (!LocationAccess.foregroundGranted(this)) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_LOCATION)
            return
        }
        if (Build.VERSION.SDK_INT >= 30 && !LocationAccess.backgroundGranted(this)) {
            status.text = "در تنظیمات برنامه، مجوز مکان را روی Allow all the time قرار دهید."
            openAppSettings()
            return
        }
        if (Build.VERSION.SDK_INT == 29 && !LocationAccess.backgroundGranted(this)) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), REQUEST_BACKGROUND_LOCATION)
            return
        }
        status.text = "مجوز مکان از قبل اعطا شده است."
    }

    private fun openAppSettings() {
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
    }

    private fun pairDevice() {
        val value = code.text.toString().trim()
        if (!value.matches(Regex("[A-Fa-f0-9]{12}"))) { status.text = "کد اتصال باید ۱۲ نویسه هگزادسیمال باشد."; return }
        status.text = "در حال اتصال…"
        Thread {
            try {
                val data = Api.pair(value, "DeviceScope Android", Build.MODEL.take(60), "Android " + Build.VERSION.RELEASE.take(12))
                SecureStore.save(this, data.getString("token"))
                runOnUiThread { status.text = "دستگاه متصل شد. شناسه: " + data.optString("deviceId"); scheduleWorker() }
            } catch (e: Exception) { runOnUiThread { status.text = "اتصال ناموفق: " + (e.message ?: "خطای نامشخص") } }
        }.start()
    }

    private fun saveConsent() {
        val token = SecureStore.read(this) ?: run { status.text = "ابتدا دستگاه را متصل کنید."; return }
        if (!consent.isChecked) { revokeConsent(); return }
        if (!UsageAccess.granted(this)) {
            status.text = "برای فعال‌سازی، مجوز Usage Access را در تنظیمات Android اعطا کنید."
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            return
        }
        status.text = "در حال ثبت رضایت فعالیت…"
        Thread {
            try {
                Api.request("agent/consent", "POST", token, org.json.JSONObject()
                    .put("feature", "activity").put("granted", true)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("activity_consent", true).putBoolean("revoke_pending", false).apply()
                runOnUiThread { status.text = "رضایت فعالیت ثبت شد."; scheduleWorker(); refreshStatus() }
            } catch (e: Exception) { runOnUiThread { status.text = "ثبت رضایت ناموفق: " + (e.message ?: "خطای نامشخص") } }
        }.start()
    }

    private fun saveLocationConsent() {
        val token = SecureStore.read(this) ?: run { status.text = "ابتدا دستگاه را متصل کنید."; return }
        if (!locationConsent.isChecked) { revokeLocationConsent(); return }
        if (!LocationAccess.granted(this)) {
            status.text = "ابتدا مجوزهای مکان در Android، از جمله Allow all the time در نسخه‌های جدید، را اعطا کنید."
            requestLocationPermissions()
            return
        }
        status.text = "در حال ثبت رضایت مکان‌یابی…"
        Thread {
            try {
                Api.request("agent/consent", "POST", token, org.json.JSONObject()
                    .put("feature", "location").put("granted", true)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("location_consent", true).putBoolean("location_revoke_pending", false).apply()
                runOnUiThread { status.text = "رضایت مکان ثبت شد؛ موقعیت فقط هنگام حالت اضطراری ارسال می‌شود."; scheduleWorker(); refreshStatus() }
            } catch (e: Exception) { runOnUiThread { status.text = "ثبت رضایت مکان ناموفق: " + (e.message ?: "خطای نامشخص") } }
        }.start()
    }

    private fun revokeConsent() {
        prefs.edit().putBoolean("activity_consent", false).putBoolean("revoke_pending", true).apply()
        consent.isChecked = false
        if (SecureStore.read(this) == null) { status.text = "رضایت محلی لغو شد."; return }
        scheduleWorker()
        status.text = "رضایت فعالیت فوراً در دستگاه لغو شد؛ ارسال لغو به سرور در پس‌زمینه انجام می‌شود."
    }

    private fun revokeLocationConsent() {
        prefs.edit().putBoolean("location_consent", false).putBoolean("location_revoke_pending", true).apply()
        locationConsent.isChecked = false
        if (SecureStore.read(this) == null) { status.text = "رضایت مکان‌یابی محلی لغو شد."; return }
        scheduleWorker()
        status.text = "مکان‌یابی محلی فوراً متوقف شد؛ ارسال لغو به سرور در پس‌زمینه انجام می‌شود."
    }

    private fun scheduleWorker() {
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val work = PeriodicWorkRequestBuilder<AgentWorker>(15, TimeUnit.MINUTES).setConstraints(constraints).build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork("devicescope-agent", ExistingPeriodicWorkPolicy.UPDATE, work)
    }

    private fun refreshStatus() {
        val connected = SecureStore.read(this) != null
        status.text = listOf(
            "اتصال: " + (if (connected) "فعال" else "ندارد"),
            "مجوز Usage Access: " + (if (UsageAccess.granted(this)) "اعطا شده" else "اعطا نشده"),
            "رضایت فعالیت: " + (if (prefs.getBoolean("activity_consent", false)) "فعال" else "لغوشده"),
            "مجوز مکان: " + (if (LocationAccess.granted(this)) "اعطا شده" else "اعطا نشده"),
            "رضایت مکان‌یابی اضطراری: " + (if (prefs.getBoolean("location_consent", false)) "فعال" else "لغوشده"),
            "حالت اضطراری دریافت‌شده: " + (if (prefs.getBoolean("emergency_received", false)) "بله" else "خیر")
        ).joinToString("\n")
    }

    companion object {
        private const val REQUEST_LOCATION = 4101
        private const val REQUEST_BACKGROUND_LOCATION = 4102
    }
}
