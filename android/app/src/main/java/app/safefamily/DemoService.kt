package app.safefamily

import android.annotation.SuppressLint
import android.app.*
import android.content.*
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.*
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

class DemoService : Service(), LocationListener {
  private val thread = HandlerThread("demo").apply { start() }
  private val handler by lazy { Handler(thread.looper) }
  private val places = mutableListOf<JSONObject>()
  private val events = mutableListOf<JSONObject>()
  private var token = ""
  private var endsAt = 0L
  private var running = false
  private val screen = object : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
      events.add(record("occurredAt").put("type", if (i.action == Intent.ACTION_SCREEN_ON) "screen_on" else "screen_off").put("payload", JSONObject()))
    }
  }
  private fun record(time: String) = JSONObject().put("clientEventId", UUID.randomUUID().toString()).put(time, Instant.now().toString())
  override fun onBind(i: Intent?) = null

  override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
    if (intent?.action == "stop") { handler.post { finish() }; return START_NOT_STICKY }
    if (running) return START_NOT_STICKY
    running = true
    getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("demo", "Demo", NotificationManager.IMPORTANCE_LOW))
    val stop = PendingIntent.getService(this, 0, Intent(this, DemoService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
    startForeground(1, Notification.Builder(this, "demo").setSmallIcon(android.R.drawable.ic_menu_mylocation)
      .setContentTitle("Safe Family: پایش دمو فعال است").setOngoing(true)
      .addAction(Notification.Action.Builder(null, "توقف", stop).build()).build())
    handler.post { begin() }
    return START_NOT_STICKY
  }

  @SuppressLint("MissingPermission")
  private fun begin() {
    token = Vault.read(this, "device") ?: return stopSelf()
    try {
      consent(true)
      endsAt = Instant.parse(api(this, "GET", "agent/settings", bearer = token).data.getString("demoEndsAt")).toEpochMilli()
    } catch (e: Exception) { return finish() }
    registerReceiver(screen, IntentFilter(Intent.ACTION_SCREEN_ON).apply { addAction(Intent.ACTION_SCREEN_OFF) }, null, handler)
    val manager = getSystemService(LocationManager::class.java)
    for (p in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER))
      if (manager.allProviders.contains(p)) manager.requestLocationUpdates(p, 10_000L, 0f, this, thread.looper)
    tick()
  }

  private fun tick() {
    send()
    if (System.currentTimeMillis() >= endsAt) finish() else handler.postDelayed({ tick() }, 10_000)
  }
  override fun onLocationChanged(l: Location) {
    places.add(record("recordedAt").put("latitude", l.latitude).put("longitude", l.longitude).put("accuracyM", l.accuracy.toDouble()))
  }
  private fun consent(granted: Boolean) {
    for (f in listOf("location", "activity"))
      api(this, "POST", "agent/consent", JSONObject().put("feature", f).put("granted", granted).put("noticeVersion", "demo-1"), bearer = token)
  }
  private fun send() {
    if (places.isEmpty() && events.isEmpty()) return
    val body = JSONObject().put("batchId", UUID.randomUUID().toString()).put("locations", JSONArray(places.take(200))).put("events", JSONArray(events.take(200)))
    runCatching { api(this, "POST", "agent/sync", body, bearer = token) }.onSuccess { places.clear(); events.clear() }
  }
  // Collection stops first, then the last records are sent and the permissions withdrawn.
  private fun finish() {
    handler.removeCallbacksAndMessages(null)
    getSystemService(LocationManager::class.java).removeUpdates(this)
    runCatching { unregisterReceiver(screen) }
    if (token.isNotEmpty()) { send(); runCatching { consent(false) } }
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }
  override fun onDestroy() { thread.quitSafely() }
}
