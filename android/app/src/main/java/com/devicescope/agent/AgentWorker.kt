package com.devicescope.agent
import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.withTimeoutOrNull

class AgentWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val token = SecureStore.read(applicationContext) ?: return Result.failure()
        val prefs = applicationContext.getSharedPreferences("agent", Context.MODE_PRIVATE)
        return try {
            if (prefs.getBoolean("revoke_pending", false)) {
                Api.request("agent/consent", "POST", token, JSONObject()
                    .put("feature", "activity").put("granted", false)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("revoke_pending", false).apply()
            }
            if (prefs.getBoolean("location_revoke_pending", false)) {
                Api.request("agent/consent", "POST", token, JSONObject()
                    .put("feature", "location").put("granted", false)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("location_revoke_pending", false).apply()
                prefs.edit().remove("pending_emergency_location").apply()
            }
            if (prefs.getBoolean("unpair_pending", false)) {
                Api.request("agent/unpair", "POST", token, JSONObject())
                SecureStore.clear(applicationContext)
                prefs.edit().clear().apply()
                androidx.work.WorkManager.getInstance(applicationContext).cancelUniqueWork("devicescope-agent")
                return Result.success()
            }
            pollCommands(token)
            val settings = Api.request("agent/settings", token = token)
            if (!settings.optBoolean("activityEnabled", false)) prefs.edit().putBoolean("activity_consent", false).apply()
            if (!settings.optBoolean("locationEnabled", false)) {
                prefs.edit().putBoolean("location_consent", false).remove("pending_emergency_location").apply()
            }
            if (!settings.optBoolean("emergencyMode", false)) {
                prefs.edit().putBoolean("emergency_received", false).remove("emergency_received_at").remove("pending_emergency_location").apply()
            }
            if (prefs.getBoolean("activity_consent", false) && !UsageAccess.granted(applicationContext)) {
                Api.request("agent/consent", "POST", token, JSONObject()
                    .put("feature", "activity").put("granted", false)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("activity_consent", false).apply()
            }
            if (prefs.getBoolean("location_consent", false) && !LocationAccess.granted(applicationContext)) {
                Api.request("agent/consent", "POST", token, JSONObject()
                    .put("feature", "location").put("granted", false)
                    .put("noticeVersion", "2026-12-30").put("source", "on_device"))
                prefs.edit().putBoolean("location_consent", false).remove("pending_emergency_location").apply()
            }
            if (prefs.getBoolean("activity_consent", false) && UsageAccess.granted(applicationContext)) syncUsage(token, prefs)
            if (settings.optBoolean("emergencyMode", false) &&
                settings.optBoolean("locationEnabled", false) &&
                prefs.getBoolean("location_consent", false) &&
                LocationAccess.granted(applicationContext)) {
                syncEmergencyLocation(token, prefs)
            }
            Result.success()
        } catch (_: Exception) { Result.retry() }
    }

    private fun pollCommands(token: String) {
        val data = Api.request("agent/commands", token = token)
        val commands = data.optJSONArray("commands") ?: JSONArray()
        for (i in 0 until commands.length()) {
            val command = commands.optJSONObject(i) ?: continue
            if (command.optString("type") == "emergency_mode") {
                applicationContext.getSharedPreferences("agent", Context.MODE_PRIVATE).edit()
                    .putBoolean("emergency_received", true)
                    .putString("emergency_received_at", command.optString("createdAt")).apply()
                // Receipt acknowledgement is not proof of location acquisition or delivery.
                Api.request("agent/commands/ack", "POST", token, JSONObject().put("commandId", command.getString("id")))
            }
        }
    }

    private suspend fun syncEmergencyLocation(token: String, prefs: android.content.SharedPreferences) {
        val pending = prefs.getString("pending_emergency_location", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
        val batch = pending ?: run {
            val location = withTimeoutOrNull(25_000) { LocationAccess.currentLocation(applicationContext) } ?: return
            val now = System.currentTimeMillis()
            if (location.time < now - 20 * 60 * 1000L || location.time > now + 2 * 60 * 1000L) return
            if (location.hasAccuracy() && location.accuracy > 10000f) return
            val rows = JSONArray().put(JSONObject()
                .put("clientEventId", UUID.randomUUID().toString())
                .put("recordedAt", Instant.ofEpochMilli(location.time).toString())
                .put("latitude", location.latitude)
                .put("longitude", location.longitude)
                .put("accuracyM", if (location.hasAccuracy()) location.accuracy.toDouble() else JSONObject.NULL))
            JSONObject().put("batchId", UUID.randomUUID().toString()).put("locations", rows).also {
                prefs.edit().putString("pending_emergency_location", it.toString()).apply()
            }
        }
        Api.request("agent/sync", "POST", token, batch)
        prefs.edit().remove("pending_emergency_location").apply()
    }

    private fun syncUsage(token: String, prefs: android.content.SharedPreferences) {
        val now = System.currentTimeMillis()
        val hourEnd = now / 3600000L * 3600000L
        val hourStart = hourEnd - 3600000L
        if (hourStart <= prefs.getLong("last_usage_hour", 0L)) return
        if (now - hourEnd < 10 * 60 * 1000L) return
        val pending = prefs.getString("pending_usage_batch", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
        val batch = pending ?: run {
            val rows = UsageAccess.collectHourly(applicationContext, hourStart, hourEnd)
            if (rows.isEmpty()) { prefs.edit().putLong("last_usage_hour", hourStart).apply(); return }
            val events = JSONArray()
            rows.forEach { row ->
                events.put(JSONObject().put("clientEventId", UUID.randomUUID().toString())
                    .put("type", "app_usage").put("packageName", row.packageName)
                    .put("foregroundMs", row.foregroundMs)
                    .put("intervalStartAt", Instant.ofEpochMilli(row.start).toString())
                    .put("intervalEndAt", Instant.ofEpochMilli(row.end).toString())
                    .put("occurredAt", Instant.ofEpochMilli(row.end).toString()))
            }
            JSONObject().put("batchId", UUID.randomUUID().toString()).put("events", events).also {
                prefs.edit().putString("pending_usage_batch", it.toString()).apply()
            }
        }
        Api.request("agent/sync", "POST", token, batch)
        prefs.edit().remove("pending_usage_batch").putLong("last_usage_hour", hourStart).apply()
    }
}
