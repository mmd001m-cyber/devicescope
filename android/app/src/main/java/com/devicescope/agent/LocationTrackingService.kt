package com.devicescope.agent

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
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
 * Location is collected only while the owner has granted the location consent and
 * the server-side emergency mode is active. Android displays an ongoing notification.
 */
class LocationTrackingService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private lateinit var locationManager: LocationManager
    private var listening = false
    private var pendingCommandId: String? = null

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            if (!isAuthorizedLocally()) return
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
                val enabled = runCatching {
                    Api.request("agent/settings", token = token).let {
                        it.optBoolean("emergencyMode", false) && it.optBoolean("locationEnabled", false)
                    }
                }.getOrDefault(true)
                if (!enabled) handler.post { stopSelf() }
                else handler.post {
                    if (!listening && startUpdates()) acknowledgeCommandIfNeeded()
                    handler.postDelayed(this, 60_000L)
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        createNotificationChannel()
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("DeviceScope — موقعیت اضطراری")
            .setContentText("مکان‌یابی اضطراری به‌صورت آشکار فعال است.")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        pendingCommandId = intent?.getStringExtra(EXTRA_COMMAND_ID) ?: pendingCommandId
        if (!isAuthorizedLocally() || !LocationAccess.granted(this)) {
            stopSelf(startId)
            return START_NOT_STICKY
        }
        if (startUpdates()) acknowledgeCommandIfNeeded()
        handler.removeCallbacks(settingsPoll)
        handler.post(settingsPoll)
        return START_NOT_STICKY
    }

    private fun isAuthorizedLocally(): Boolean {
        val prefs = getSharedPreferences("agent", MODE_PRIVATE)
        return prefs.getBoolean("location_consent", false) && prefs.getBoolean("emergency_received", false)
    }

    private fun startUpdates(): Boolean {
        if (listening) return true
        if (!LocationAccess.granted(this)) return false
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

    private fun acknowledgeCommandIfNeeded() {
        val commandId = pendingCommandId ?: return
        val token = SecureStore.read(this) ?: return
        pendingCommandId = null
        io.execute {
            runCatching {
                Api.request("agent/commands/ack", "POST", token, JSONObject().put("commandId", commandId))
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(
                CHANNEL_ID, "مکان‌یابی اضطراری", NotificationManager.IMPORTANCE_LOW
            ).apply { description = "اعلان دائمی هنگام مکان‌یابی اضطراری" })
        }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (listening) runCatching { locationManager.removeUpdates(listener) }
        io.shutdown()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL_ID = "devicescope_emergency_location"
        private const val NOTIFICATION_ID = 4102
        private const val EXTRA_COMMAND_ID = "emergency_command_id"

        fun start(context: Context, commandId: String? = null) {
            val intent = Intent(context, LocationTrackingService::class.java)
            if (commandId != null) intent.putExtra(EXTRA_COMMAND_ID, commandId)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, LocationTrackingService::class.java))
        }
    }
}
