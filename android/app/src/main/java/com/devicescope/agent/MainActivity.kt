package com.devicescope.agent

import android.Manifest
import android.app.Activity
import android.content.Intent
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
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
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
        root.addView(Button(this).apply { text = "ثبت رضایت و فعال‌سازی گزارش فعالیت"; setOnClickListener { saveConsent() } })
        root.addView(Button(this).apply { text = "لغو رضایت فعالیت"; setOnClickListener { revokeConsent() } })

        root.addView(TextView(this).apply {
            text = "مکان‌یابی اضطراری یک رضایت جداگانه است. برای جلوگیری از شروع مخفیانه، آماده‌باش باید در حالی که برنامه باز و قابل مشاهده است فعال شود. در آماده‌باش هیچ مختصاتی ارسال نمی‌شود؛ فقط پس از فعال‌سازی حالت اضطراری از پنل، مکان‌یابی شروع می‌شود و اعلان دائمی Android نمایش داده خواهد شد. مجوز مکان‌یابی پس‌زمینه درخواست نمی‌شود."
            textSize = 14f
            setPadding(0, 24, 0, 8)
        })
        locationConsent = CheckBox(this).apply {
            text = "موافقم که موقعیت این دستگاه فقط هنگام فعال بودن حالت اضطراری ارسال شود"
            isChecked = prefs.getBoolean("location_consent", false)
        }
        root.addView(locationConsent)
        root.addView(Button(this).apply { text = "تنظیم مجوز مکان‌یابی"; setOnClickListener { requestLocationPermissions() } })
        root.addView(Button(this).apply { text = "ثبت رضایت مکان‌یابی اضطراری"; setOnClickListener { saveLocationConsent() } })
        root.addView(Button(this).apply { text = "شروع آماده‌باش اضطراری"; setOnClickListener { armLocationStandby() } })
        root.addView(Button(this).apply { text = "لغو آماده‌باش و رضایت مکان‌یابی"; setOnClickListener { revokeLocationConsent() } })

        root.addView(Button(this).apply {
            text = "قطع اتصال این دستگاه"
            setOnClickListener {
                if (SecureStore.read(this@MainActivity) == null) {
                    status.text = "این دستگاه متصل نیست."
                } else {
                    LocationTrackingService.stop(this@MainActivity)
                    prefs.edit().putBoolean("activity_consent", false)
                        .putBoolean("location_consent", false).putBoolean("location_standby", false)
                        .putBoolean("revoke_pending", true).putBoolean("location_revoke_pending", true)
                        .putBoolean("unpair_pending", true).apply()
                    consent.isChecked = false
                    locationConsent.isChecked = false
                    scheduleWorker()
                    status.text = "جمع‌آوری محلی فوراً متوقف شد؛ ابطال اتصال سرور پس از اتصال شبکه تکمیل می‌شود."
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
            else if (prefs.getBoolean("location_consent", false) && !LocationAccess.granted(this)) revokeLocationConsent()
            else {
                if (prefs.getBoolean("location_standby", false) && prefs.getBoolean("location_consent", false)) {
                    runCatching { LocationTrackingService.start(this) }
                }
                refreshStatus()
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
                runOnUiThread { status.text = "رضایت فعالیت ثبت شد؛ همگام‌سازی دوره‌ای فعال شد."; scheduleWorker() }
            } catch (e: Exception) { runOnUiThread { status.text = "ثبت رضایت ناموفق: " + (e.message ?: "خطای نامشخص") } }
        }.start()
    }

    private fun revokeConsent() {
        prefs.edit().putBoolean("activity_consent", false).putBoolean("revoke_pending", true).apply()
        consent.isChecked = false
        if (SecureStore.read(this) == null) { status.text = "رضایت محلی لغو شد."; return }
        scheduleWorker()
        status.text = "رضایت محلی فوراً لغو شد؛ ارسال لغو به سرور در پس‌زمینه انجام می‌شود."
    }

    private fun requestLocationPermissions() {
        if (!LocationAccess.granted(this)) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), LOCATION_PERMISSION_REQUEST)
        } else {
            status.text = "مجوز مکان‌یابی آماده است؛ رضایت را ثبت و آماده‌باش را هنگام باز بودن برنامه فعال کنید."
        }
    }

    private fun saveLocationConsent() {
        val token = SecureStore.read(this) ?: run { status.text = "ابتدا دستگاه را متصل کنید."; return }
        if (!locationConsent.isChecked) { revokeLocationConsent(); return }
        if (!LocationAccess.granted(this)) {
            status.text = "برای مکان‌یابی اضطراری، ابتدا مجوز مکان را در Android اعطا کنید."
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
                runOnUiThread { status.text = "رضایت ثبت شد. برای فعال شدن قابلیت اضطراری، آماده‌باش را همین‌جا شروع کنید."; scheduleWorker() }
            } catch (e: Exception) { runOnUiThread { status.text = "ثبت رضایت مکان‌یابی ناموفق: " + (e.message ?: "خطای نامشخص") } }
        }.start()
    }

    private fun armLocationStandby() {
        if (SecureStore.read(this) == null) { status.text = "ابتدا دستگاه را متصل کنید."; return }
        if (!prefs.getBoolean("location_consent", false) || !locationConsent.isChecked) {
            status.text = "ابتدا رضایت جداگانه مکان‌یابی اضطراری را ثبت کنید."
            return
        }
        if (!LocationAccess.granted(this)) { requestLocationPermissions(); return }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            status.text = "برای نمایش شفاف آماده‌باش، مجوز اعلان را نیز در Android اعطا کنید."
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTIFICATION_PERMISSION_REQUEST)
            return
        }
        prefs.edit().putBoolean("location_standby", true).apply()
        try {
            LocationTrackingService.start(this)
            status.text = "آماده‌باش فعال شد. اعلان دائمی نمایش داده می‌شود؛ تا زمان اعلام اضطراری هیچ مختصاتی ارسال نمی‌شود."
        } catch (e: Exception) {
            prefs.edit().putBoolean("location_standby", false).apply()
            status.text = "شروع آماده‌باش ناموفق: " + (e.message ?: "خطای نامشخص")
        }
        refreshStatus()
    }

    private fun revokeLocationConsent() {
        prefs.edit().putBoolean("location_consent", false).putBoolean("location_standby", false)
            .putBoolean("emergency_received", false).putBoolean("location_revoke_pending", true).apply()
        locationConsent.isChecked = false
        LocationTrackingService.stop(this)
        if (SecureStore.read(this) == null) { status.text = "رضایت محلی مکان‌یابی لغو شد."; return }
        scheduleWorker()
        status.text = "آماده‌باش و مکان‌یابی محلی فوراً متوقف شد؛ لغو رضایت به سرور ارسال می‌شود."
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == LOCATION_PERMISSION_REQUEST) {
            refreshStatus()
            status.text = if (LocationAccess.granted(this)) "مجوز مکان آماده است؛ رضایت و آماده‌باش را جداگانه فعال کنید."
                else "مجوز مکان‌یابی اعطا نشد؛ قابلیت اضطراری غیرفعال می‌ماند."
        } else if (requestCode == NOTIFICATION_PERMISSION_REQUEST) {
            status.text = if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED)
                "مجوز اعلان آماده است؛ دوباره شروع آماده‌باش را بزنید."
            else "بدون مجوز اعلان، آماده‌باش شروع نشد."
        }
    }

    private fun scheduleWorker() {
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val work = PeriodicWorkRequestBuilder<AgentWorker>(15, TimeUnit.MINUTES).setConstraints(constraints).build()
        val manager = WorkManager.getInstance(this)
        manager.enqueueUniquePeriodicWork("devicescope-agent", ExistingPeriodicWorkPolicy.UPDATE, work)
        val immediate = OneTimeWorkRequestBuilder<AgentWorker>().setConstraints(constraints).build()
        manager.enqueueUniqueWork("devicescope-agent-immediate", ExistingWorkPolicy.REPLACE, immediate)
    }

    private fun refreshStatus() {
        val connected = SecureStore.read(this) != null
        status.text = listOf(
            "اتصال: " + (if (connected) "فعال" else "ندارد"),
            "مجوز Usage Access: " + (if (UsageAccess.granted(this)) "اعطا شده" else "اعطا نشده"),
            "رضایت فعالیت: " + (if (prefs.getBoolean("activity_consent", false)) "فعال" else "لغوشده"),
            "مجوز مکان‌یابی: " + (if (LocationAccess.granted(this)) "آماده" else "اعطا نشده"),
            "رضایت مکان‌یابی اضطراری: " + (if (prefs.getBoolean("location_consent", false)) "فعال" else "لغوشده"),
            "آماده‌باش قابل مشاهده: " + (if (prefs.getBoolean("location_standby", false)) "فعال" else "خاموش"),
            "حالت اضطراری دریافت‌شده: " + (if (prefs.getBoolean("emergency_received", false)) "بله" else "خیر")
        ).joinToString("\n")
    }

    companion object {
        private const val LOCATION_PERMISSION_REQUEST = 701
        private const val NOTIFICATION_PERMISSION_REQUEST = 702
    }
}
