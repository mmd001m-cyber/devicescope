package com.devicescope.agent
import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Process

object UsageAccess {
    fun granted(context: Context): Boolean {
        val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        @Suppress("DEPRECATION")
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName) == AppOpsManager.MODE_ALLOWED
    }

    fun collectHourly(context: Context, start: Long, end: Long): List<UsageRow> {
        val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val stream = manager.queryEvents((start - 24 * 60 * 60 * 1000L).coerceAtLeast(0L), end)
        val event = UsageEvents.Event()
        val totals = linkedMapOf<String, Long>()
        var activePackage: String? = null
        var activeSince = start
        while (stream.hasNextEvent()) {
            stream.getNextEvent(event)
            val packageName = event.packageName ?: continue
            val foreground = event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND ||
                (android.os.Build.VERSION.SDK_INT >= 29 && event.eventType == UsageEvents.Event.ACTIVITY_RESUMED)
            val background = event.eventType == UsageEvents.Event.MOVE_TO_BACKGROUND ||
                (android.os.Build.VERSION.SDK_INT >= 29 && (event.eventType == UsageEvents.Event.ACTIVITY_PAUSED ||
                    event.eventType == UsageEvents.Event.ACTIVITY_STOPPED))
            if (foreground) {
                if (activePackage != packageName) {
                    if (activePackage != null) {
                        totals[activePackage!!] = (totals[activePackage!!] ?: 0L) + (event.timeStamp - activeSince).coerceAtLeast(0L)
                    }
                    activePackage = packageName
                    activeSince = event.timeStamp.coerceIn(start, end)
                }
            } else if (background && activePackage == packageName) {
                totals[packageName] = (totals[packageName] ?: 0L) + (event.timeStamp - activeSince).coerceAtLeast(0L)
                activePackage = null
            }
        }
        if (activePackage != null) totals[activePackage!!] = (totals[activePackage!!] ?: 0L) + (end - activeSince).coerceAtLeast(0L)
        return totals.filter { it.key != context.packageName && it.value > 0L }
            .map { UsageRow(it.key, it.value.coerceAtMost(3_600_000L), start, end) }
    }
}
data class UsageRow(val packageName: String, val foregroundMs: Long, val start: Long, val end: Long)
