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
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors

/**
 * User-started, visible location foreground service.
 *
 * The service is armed only after an on-device consent action while MainActivity is visible.
 * It uploads coordinates only while the account owner has enabled emergency mode on the server.
 * A persistent notification is always shown while this service is armed.
 */
class EmergencyLocationService : Service() {
    companion object {
        const val ACTION_START = "com.devicescope.agent.LOCATION_START"
        const val ACTION_STOP = "com.devicescope.agent.LOCATION_STOP"
        private const val CHANNEL_ID = "devicescope_emergency_location"
        private const val NOTIFICATION_ID = 4107
        private const val ACTIVE_POLL_MS = 30_000L
        private const val STANDBY_POLL_MS = 180_000L
        private const val LOCATION_INTERVAL_MS = 60_000L
        private const val MIN_DISTANCE_M = 50f
    }

    private val handler = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private lateinit var locationManager: LocationManager
    private var listener: LocationListener? = null
    @Volatile private var locationEnabled = false
    @Volatile private var emergencyMode = false
    @Volatile private var lastSettingsAt = 0L
    @Volatile private var destroyed = false

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        createNotificationChannel()
        if (!hasLocationPermission() || !notificationsAllowed()) {
            stopSelf()
            return
        }
        runCatching { promoteToForeground("آماده‌باش فعال است؛ مکان فقط هنگام فعال بودن حالت اضطراری ارسال می‌شود.") }
            .onFailure { stopSelf() }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            getSharedPreferences("agent", MODE_PRIVATE).edit()
                .putBoolean("location_consent", false)
                .putBoolean("location_revoke_pending", true)
                .remove("pending_location_batch").apply()
            disableStandby()
            return START_NOT_STICKY
        }
        if (!hasLocationPermission() || !notificationsAllowed() ||
            !getSharedPreferences("agent", MODE_PRIVATE).getBoolean("location_consent", false)) {
            stopSelf()
            return START_NOT_STICKY
        }
        handler.removeCallbacks(pollRunnable)
        handler.post(pollRunnable)
        return START_STICKY
    }

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (destroyed) return
            val token = SecureStore.read(this@EmergencyLocationService)
            if (token == null || !hasLocationPermission() || !notificationsAllowed() ||
                !getSharedPreferences("agent", MODE_PRIVATE).getBoolean("location_consent", false)) {
                disableStandby()
                return
            }
            io.execute {
                try {
                    val settings = Api.request("agent/settings", token = token)
                    val allowed = settings.optBoolean("locationEnabled", false)
                    val active = settings.optBoolean("emergencyMode", false)
                    lastSettingsAt = System.currentTimeMillis()
                    handler.post {
                        if (destroyed) return@post
                        locationEnabled = allowed
                        emergencyMode = allowed && active
                        if (!allowed) {
                            getSharedPreferences("agent", MODE_PRIVATE).edit()
                                .putBoolean("location_consent", false).remove("pending_location_batch").apply()
                            disableStandby()
                            return@post
                        }
                        if (emergencyMode) startLocationUpdates() else {
                            stopLocationUpdates()
                            getSharedPreferences("agent", MODE_PRIVATE).edit().remove("pending_location_batch").apply()
                        }
                        updateNotification()
                        handler.postDelayed(this, if (emergencyMode) ACTIVE_POLL_MS else STANDBY_POLL_MS)
                    }
                    if (allowed && active) flushPendingLocation(token)
                } catch (_: Exception) {
                    handler.post {
                        if (System.currentTimeMillis() - lastSettingsAt > 90_000L) {
                            stopLocationUpdates()
                            updateNotification()
                        }
                        handler.postDelayed(this, ACTIVE_POLL_MS)
                    }
                }
            }
        }
    }

    private fun startLocationUpdates() {
        if (listener != null || !hasLocationPermission()) return
        val providers = locationManager.getProviders(true)
        val fineGranted = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val provider = when {
            fineGranted && providers.contains(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            providers.contains(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
            fineGranted && providers.contains(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            else -> null
        } ?: return
        val callback = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                if (!emergencyMode || !locationEnabled) return
                if (System.currentTimeMillis() - lastSettingsAt > 90_000L) {
                    stopLocationUpdates()
                    return
                }
                persistAndUpload(location)
            }
            @Deprecated("Deprecated by Android")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
            override fun onProviderEnabled(provider: String) = Unit
            override fun onProviderDisabled(provider: String) {
                if (provider == LocationManager.GPS_PROVIDER && emergencyMode) {
                    handler.post { stopLocationUpdates(); startLocationUpdates() }
                }
            }
        }
        try {
            locationManager.requestLocationUpdates(provider, LOCATION_INTERVAL_MS, MIN_DISTANCE_M, callback, Looper.getMainLooper())
            listener = callback
        } catch (_: SecurityException) {
            getSharedPreferences("agent", MODE_PRIVATE).edit()
                .putBoolean("location_consent", false).putBoolean("location_revoke_pending", true).apply()
            disableStandby()
        }
    }

    private fun stopLocationUpdates() {
        listener?.let { runCatching { locationManager.removeUpdates(it) } }
        listener = null
    }

    private fun persistAndUpload(location: Location) {
        val prefs = getSharedPreferences("agent", MODE_PRIVATE)
        if (!emergencyMode || !locationEnabled || System.currentTimeMillis() - lastSettingsAt > 90_000L ||
            prefs.getString("pending_location_batch", null) != null) return
        val now = System.currentTimeMillis()
        val event = JSONObject()
            .put("clientEventId", UUID.randomUUID().toString())
            .put("recordedAt", Instant.ofEpochMilli(now).toString())
            .put("latitude", location.latitude)
            .put("longitude", location.longitude)
            .put("accuracyM", location.accuracy.toDouble())
        val batch = JSONObject().put("batchId", UUID.randomUUID().toString()).put("locations", JSONArray().put(event))
        prefs.edit().putString("pending_location_batch", batch.toString()).apply()
        SecureStore.read(this)?.let { token -> io.execute { flushPendingLocation(token) } }
    }

    private fun flushPendingLocation(token: String) {
        val prefs = getSharedPreferences("agent", MODE_PRIVATE)
        val raw = prefs.getString("pending_location_batch", null) ?: return
        try {
            val result = Api.request("agent/sync", "POST", token, JSONObject(raw))
            if (result.optInt("rejected", 0) == 0) prefs.edit().remove("pending_location_batch").apply()
        } catch (_: Exception) {
            // Keep the stable batch and event IDs for idempotent retry on the next poll.
        }
    }

    private fun disableStandby() {
        stopLocationUpdates()
        val prefs = getSharedPreferences("agent", MODE_PRIVATE)
        prefs.edit().remove("pending_location_batch").apply()
        val token = SecureStore.read(this)
        if (token != null && prefs.getBoolean("location_revoke_pending", false)) {
            io.execute {
                runCatching {
                    Api.request("agent/consent", "POST", token, JSONObject()
                        .put("feature", "location").put("granted", false)
                        .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                    prefs.edit().putBoolean("location_revoke_pending", false).apply()
                }
            }
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun hasLocationPermission(): Boolean {
        val fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun notificationsAllowed(): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun promoteToForeground(message: String) {
        val openIntent = PendingIntent.getActivity(
            this, 1, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this, 2, Intent(this, EmergencyLocationService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("DeviceScope · مکان اضطراری")
            .setContentText(message)
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(android.R.drawable.ic_media_pause, "توقف", stopIntent)
            .build()
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
    }

    private fun updateNotification() {
        val text = when {
            System.currentTimeMillis() - lastSettingsAt > 90_000L ->
                "ارتباط با سرور برقرار نیست؛ جمع‌آوری مکان موقتاً متوقف شده است."
            emergencyMode -> "حالت اضطراری فعال است؛ مکان با رضایت ثبت‌شده ارسال می‌شود."
            else -> "آماده‌باش فعال است؛ مکان فقط هنگام فعال بودن حالت اضطراری ارسال می‌شود."
        }
        promoteToForeground(text)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(CHANNEL_ID, "مکان اضطراری DeviceScope", NotificationManager.IMPORTANCE_LOW)
            channel.description = "نمایش دائمی وضعیت آماده‌باش و اشتراک‌گذاری مکان اضطراری"
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        destroyed = true
        handler.removeCallbacksAndMessages(null)
        stopLocationUpdates()
        io.shutdown()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
