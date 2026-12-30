package com.devicescope.agent
import android.app.AppOpsManager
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
        val rows = manager.queryUsageStats(UsageStatsManager.INTERVAL_BEST, start, end) ?: return emptyList()
        return rows.asSequence().filter { it.packageName != context.packageName && it.totalTimeInForeground > 0L }
            .map { UsageRow(it.packageName, it.totalTimeInForeground.coerceIn(0L, 3600000L), start, end) }
            .filter { it.foregroundMs > 0L }.distinctBy { it.packageName }.toList()
    }
}
data class UsageRow(val packageName: String, val foregroundMs: Long, val start: Long, val end: Long)
