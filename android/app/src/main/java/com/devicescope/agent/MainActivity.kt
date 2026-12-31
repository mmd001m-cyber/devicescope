package com.devicescope.agent
import android.Manifest
import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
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
        root.addView(Button(this).apply { text = "ثبت رضایت و فعال‌سازی"; setOnClickListener { saveConsent() } })
        root.addView(Button(this).apply { text = "لغو رضایت فعالیت"; setOnClickListener { revokeConsent() } })
        locationConsent = CheckBox(this).apply {
            text = "با اشتراک‌گذاری مکان فقط هنگام فعال بودن حالت اضطراری موافقم"
            isChecked = prefs.getBoolean("location_consent", false)
        }
        root.addView(locationConsent)
        locationConsent.setOnCheckedChangeListener { _, checked ->
            if (!checked && prefs.getBoolean("location_consent", false)) disableLocationStandby()
        }
        root.addView(TextView(this).apply {
            text = "برای آماده‌باش اضطراری، سرویس مکان با اعلان دائمی و قابل مشاهده اجرا می‌شود. تا زمانی که مالک حساب حالت اضطراری را فعال نکند، مختصات ارسال نمی‌شود. می‌توانید هر لحظه آماده‌باش را از همین صفحه یا اعلان متوقف کنید."
            textSize = 13f
        })
        root.addView(Button(this).apply { text = "فعال‌سازی آماده‌باش مکان اضطراری"; setOnClickListener { enableLocationStandby() } })
        root.addView(Button(this).apply { text = "توقف آماده‌باش و لغو رضایت مکان"; setOnClickListener { disableLocationStandby() } })
        root.addView(Button(this).apply {
            text = "قطع اتصال این دستگاه"
            setOnClickListener {
                if (SecureStore.read(this@MainActivity) == null) {
                    status.text = "این دستگاه متصل نیست."
                } else {
                    prefs.edit().putBoolean("activity_consent", false)
                        .putBoolean("location_consent", false)
                        .putBoolean("revoke_pending", true).putBoolean("location_revoke_pending", true)
                        .putBoolean("unpair_pending", true).remove("pending_location_batch").apply()
                    consent.isChecked = false
                    locationConsent.isChecked = false
                    stopService(Intent(this@MainActivity, EmergencyLocationService::class.java))
                    scheduleWorker()
                    status.text = "جمع‌آوری محلی متوقف شد؛ ابطال توکن سرور پس از اتصال شبکه تکمیل می‌شود."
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
            if (prefs.getBoolean("location_consent", false) && !locationPermissionGranted()) {
                disableLocationStandby()
            } else if (prefs.getBoolean("location_consent", false)) {
                val intent = Intent(this, EmergencyLocationService::class.java).setAction(EmergencyLocationService.ACTION_START)
                ContextCompat.startForegroundService(this, intent)
            }
            refreshStatus()
        }
    }

    private fun locationPermissionGranted(): Boolean {
        val fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val notifications = Build.VERSION.SDK_INT < 33 ||
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        return (fine || coarse) && notifications
    }

    private fun enableLocationStandby() {
        val token = SecureStore.read(this) ?: run { status.text = "ابتدا دستگاه را متصل کنید."; return }
        if (!locationConsent.isChecked) { status.text = "برای فعال‌سازی، رضایت مکان را روی خود دستگاه تأیید کنید."; return }
        if (!locationPermissionGranted()) {
            val permissions = mutableListOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS)
            requestPermissions(permissions.toTypedArray(), 201)
            status.text = "برای ادامه، مجوز مکان و اعلان قابل مشاهده را تأیید کنید."
            return
        }
        status.text = "در حال ثبت رضایت مکان…"
        Thread {
            try {
                Api.request("agent/consent", "POST", token, org.json.JSONObject()
                    .put("feature", "location").put("granted", true)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("location_consent", true).putBoolean("location_revoke_pending", false).apply()
                runOnUiThread {
                    val intent = Intent(this, EmergencyLocationService::class.java).setAction(EmergencyLocationService.ACTION_START)
                    try {
                        ContextCompat.startForegroundService(this, intent)
                        status.text = "آماده‌باش مکان فعال شد؛ اعلان دائمی نمایش داده می‌شود و مکان فقط در حالت اضطراری ارسال خواهد شد."
                    } catch (_: Exception) {
                        prefs.edit().putBoolean("location_consent", false).putBoolean("location_revoke_pending", true).apply()
                        locationConsent.isChecked = false
                        scheduleWorker()
                        status.text = "Android اجازه شروع سرویس در پس‌زمینه را نداد. برنامه را در پیش‌زمینه باز نگه دارید و دوباره تلاش کنید."
                    }
                    refreshStatus()
                }
            } catch (e: Exception) {
                runOnUiThread { status.text = "ثبت رضایت مکان ناموفق بود: " + (e.message ?: "خطای نامشخص") }
            }
        }.start()
    }

    private fun disableLocationStandby() {
        prefs.edit().putBoolean("location_consent", false)
            .putBoolean("location_revoke_pending", true).remove("pending_location_batch").apply()
        locationConsent.isChecked = false
        stopService(Intent(this, EmergencyLocationService::class.java))
        if (SecureStore.read(this) != null) scheduleWorker()
        status.text = "جمع‌آوری مکان فوراً روی دستگاه متوقف شد؛ لغو رضایت سرور در پس‌زمینه ارسال می‌شود."
        refreshStatus()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 201) {
            if (locationPermissionGranted() && locationConsent.isChecked) enableLocationStandby()
            else {
                locationConsent.isChecked = false
                status.text = "مجوز مکان یا اعلان داده نشد؛ آماده‌باش فعال نشد."
            }
        }
    }

    private fun pairDevice() {
        val value = code.text.toString().trim()
        if (!value.matches(Regex("[A-Fa-f0-9]{12}"))) { status.text = "کد اتصال باید ۱۲ نویسه هگزادسیمال باشد."; return }
        status.text = "در حال اتصال…"
        Thread {
            try {
                val data = Api.pair(value, "DeviceScope Android", android.os.Build.MODEL.take(60), "Android " + android.os.Build.VERSION.RELEASE.take(12))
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
        status.text = "در حال ثبت رضایت…"
        Thread {
            try {
                Api.request("agent/consent", "POST", token, org.json.JSONObject()
                    .put("feature", "activity").put("granted", true)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("activity_consent", true).putBoolean("revoke_pending", false).apply()
                runOnUiThread { status.text = "رضایت ثبت شد؛ همگام‌سازی دوره‌ای فعال شد."; scheduleWorker() }
            } catch (e: Exception) { runOnUiThread { status.text = "ثبت رضایت ناموفق: " + (e.message ?: "خطای نامشخص") } }
        }.start()
    }

    private fun revokeConsent() {
        // Discard any locally queued usage collected under the previous consent.
        prefs.edit().putBoolean("activity_consent", false).putBoolean("revoke_pending", true)
            .remove("pending_usage_batch").apply()
        consent.isChecked = false
        if (SecureStore.read(this) == null) { status.text = "رضایت محلی لغو شد."; return }
        scheduleWorker()
        status.text = "رضایت محلی فوراً لغو شد؛ ارسال لغو به سرور در پس‌زمینه انجام می‌شود."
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
            "آماده‌باش مکان اضطراری: " + (if (prefs.getBoolean("location_consent", false)) "فعال" else "خاموش"),
            "فرمان اضطراری دریافت‌شده: " + (if (prefs.getBoolean("emergency_received", false)) "بله" else "خیر")
        ).joinToString("\n")
    }
}
