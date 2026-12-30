package com.devicescope.agent

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors

/**
 * A visible, user-armed standby service. It sends no coordinates while idle.
 * Location updates begin only after the account owner activates emergency mode.
 */
class LocationTrackingService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private lateinit var locationManager: LocationManager
    private var listening = false
    @Volatile private var emergencyActive = false

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            if (!emergencyActive || !isAuthorizedLocally()) return
            val token = SecureStore.read(this@LocationTrackingService) ?: return
            io.execute {
                runCatching {
                    val point = JSONObject()
                        .put("clientEventId", UUID.randomUUID().toString())
                        .put("recordedAt", Instant.ofEpochMilli(location.time).toString())
                        .put("latitude", location.latitude)
                        .put("longitude", location.longitude)
                        .put("accuracyM", location.accuracy.toDouble())
                    val batch = JSONObject()
                        .put("batchId", UUID.randomUUID().toString())
                        .put("locations", JSONArray().put(point))
                        .put("events", JSONArray())
                    Api.request("agent/sync", "POST", token, batch)
                }
            }
        }
    }

    private val settingsPoll = object : Runnable {
        override fun run() {
            val token = SecureStore.read(this@LocationTrackingService)
            if (token == null || !isAuthorizedLocally()) {
                stopSelf()
                return
            }
            io.execute {
                val settings = runCatching { Api.request("agent/settings", token = token) }.getOrNull()
                handler.post {
                    if (settings == null) {
                        handler.postDelayed(this, POLL_INTERVAL_MS)
                        return@post
                    }
                    if (!settings.optBoolean("locationEnabled", false)) {
                        getSharedPreferences("agent", MODE_PRIVATE).edit()
                            .putBoolean("location_consent", false).putBoolean("location_standby", false).apply()
                        stopSelf()
                        return@post
                    }
                    emergencyActive = settings.optBoolean("emergencyMode", false)
                    if (emergencyActive) startUpdates() else stopUpdates()
                    handler.postDelayed(this, POLL_INTERVAL_MS)
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        createNotificationChannel()
        val stopIntent = Intent(this, LocationTrackingService::class.java).setAction(ACTION_STOP_STANDBY)
        val stopPendingIntent = PendingIntent.getService(
            this, 4103, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("DeviceScope — آماده‌باش اضطراری")
            .setContentText("موقعیت فقط پس از فعال‌سازی اضطراری ارسال می‌شود.")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_media_pause, "لغو آماده‌باش", stopPendingIntent)
            .build()
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_STANDBY) {
            getSharedPreferences("agent", MODE_PRIVATE).edit().putBoolean("location_standby", false).apply()
            stopSelf(startId)
            return START_NOT_STICKY
        }
        if (!isAuthorizedLocally() || !LocationAccess.granted(this)) {
            stopSelf(startId)
            return START_NOT_STICKY
        }
        handler.removeCallbacks(settingsPoll)
        handler.post(settingsPoll)
        return START_NOT_STICKY
    }

    private fun isAuthorizedLocally(): Boolean {
        val prefs = getSharedPreferences("agent", MODE_PRIVATE)
        return prefs.getBoolean("location_consent", false) && prefs.getBoolean("location_standby", false)
    }

    private fun startUpdates(): Boolean {
        if (listening) return true
        if (!emergencyActive || !LocationAccess.granted(this)) return false
        val fineGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val providers = runCatching { locationManager.getProviders(true) }.getOrDefault(emptyList())
        val provider = if (fineGranted && LocationManager.GPS_PROVIDER in providers) LocationManager.GPS_PROVIDER
            else LocationManager.NETWORK_PROVIDER.takeIf { it in providers }
        if (provider == null) return false
        return runCatching {
            locationManager.requestLocationUpdates(provider, 120_000L, 50f, listener, Looper.getMainLooper())
            listening = true
            true
        }.getOrDefault(false)
    }

    private fun stopUpdates() {
        if (listening) runCatching { locationManager.removeUpdates(listener) }
        listening = false
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(
                CHANNEL_ID, "آماده‌باش مکان‌یابی اضطراری", NotificationManager.IMPORTANCE_LOW
            ).apply { description = "اعلان دائمی آماده‌باش مکان‌یابی اضطراری" })
        }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        stopUpdates()
        io.shutdown()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL_ID = "devicescope_emergency_location"
        private const val NOTIFICATION_ID = 4102
        private const val ACTION_STOP_STANDBY = "com.devicescope.agent.STOP_LOCATION_STANDBY"
        private const val POLL_INTERVAL_MS = 30_000L

        fun start(context: Context) {
            val intent = Intent(context, LocationTrackingService::class.java)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, LocationTrackingService::class.java))
        }
    }
}
