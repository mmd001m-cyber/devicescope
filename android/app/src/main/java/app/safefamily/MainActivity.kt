package app.safefamily

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.*
import com.google.zxing.integration.android.IntentIntegrator
import org.json.JSONObject
import kotlin.concurrent.thread
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Safe Fam Target app.
 * This app is enrolled by a purchaser-issued license; dashboard access belongs to the web panel.
 */
class MainActivity : Activity() {
  private lateinit var box: LinearLayout
  private val ink = Color.rgb(238, 245, 252)
  private val muted = Color.rgb(151, 169, 190)
  private val accent = Color.rgb(43, 210, 178)
  private val surface = Color.rgb(17, 31, 49)
  private val defaultServer = "https://safefam-staging.14aug1995.workers.dev"

  override fun onResume() {
    super.onResume()
    if (BuildConfig.DEBUG) recordPermissionChanges()
  }

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    if (prefs().getString("server", "").isNullOrBlank()) prefs().edit().putString("server", defaultServer).apply()
    val linkedToken = Vault.read(this, "device")
    if (linkedToken.isNullOrBlank()) enrollmentScreen() else linkedScreen()
  }

  private fun shape(color: Int, radius: Float = 24f) = GradientDrawable().apply {
    setColor(color); cornerRadius = radius
  }

  private fun screen(title: String) {
    box = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(22, 30, 22, 32)
      layoutDirection = View.LAYOUT_DIRECTION_RTL
      background = shape(Color.rgb(7, 17, 31), 0f)
    }
    setContentView(ScrollView(this).apply {
      setBackgroundColor(Color.rgb(7, 17, 31))
      isFillViewport = true
      addView(box)
    })
    text("SAFE FAM  •  TARGET DEVICE", 11f).apply { setTextColor(accent); letterSpacing = .12f }
    text(title, 27f).apply { setTextColor(ink); setPadding(0, 8, 0, 20); typeface = android.graphics.Typeface.DEFAULT_BOLD }
  }

  private fun text(value: String, size: Float = 15f) = TextView(this).apply {
    text = value; textSize = size; setTextColor(muted); setLineSpacing(3f, 1f)
    setPadding(0, 10, 0, 10); box.addView(this)
  }

  private fun panel(title: String, detail: String) {
    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL; layoutDirection = View.LAYOUT_DIRECTION_RTL
      setPadding(18, 14, 18, 14); background = shape(surface)
    }
    card.addView(TextView(this).apply {
      text = title; textSize = 16f; setTextColor(ink); typeface = android.graphics.Typeface.DEFAULT_BOLD
      setPadding(0, 4, 0, 8)
    })
    card.addView(TextView(this).apply {
      text = detail; textSize = 13f; setTextColor(muted); setLineSpacing(3f, 1f)
    })
    box.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = 12 })
  }

  private fun input(hint: String) = EditText(this).apply {
    this.hint = hint
    textSize = 16f
    setSingleLine(true)
    inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
    box.addView(this, LinearLayout.LayoutParams(-1, -2).apply { topMargin = 10; bottomMargin = 12 })
  }

  private fun button(label: String, run: () -> Unit) = Button(this).apply {
    text = label; isAllCaps = false; textSize = 14f; setTextColor(Color.rgb(5, 25, 34))
    typeface = android.graphics.Typeface.DEFAULT_BOLD
    background = shape(accent, 18f); minimumHeight = 54
    setPadding(18, 8, 18, 8)
    setOnClickListener { run() }
    box.addView(this, LinearLayout.LayoutParams(-1, -2).apply { topMargin = 5; bottomMargin = 5 })
  }

  private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()

  private fun enrollmentScreen(prefill: String = "") {
    screen("اتصال دستگاه")
    panel(
      "این گوشی به‌عنوان Target ثبت می‌شود",
      "برای اتصال، کد یک‌بارمصرف را از پنل مالک دستگاه دریافت کنید یا QR اختصاصی اتصال را اسکن کنید. ورود به حساب و داشبورد در وب‌پنل انجام می‌شود، نه در این برنامه."
    )
    val pairingCode = input("کد اتصال یک‌بارمصرف")
    pairingCode.setText(prefill)
    button("اتصال دستگاه") { pairDevice(pairingCode.text.toString()) }
    button("اسکن QR Code") {
      IntentIntegrator(this)
        .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
        .setPrompt("QR اتصال Safe Fam را مقابل دوربین قرار دهید")
        .setBeepEnabled(false)
        .setOrientationLocked(false)
        .initiateScan()
    }
    text("پس از تأیید کد اتصال، این گوشی به حساب مالک متصل می‌شود. هیچ داده‌ای پیش از فعال‌سازی و اخذ مجوزهای لازم جمع‌آوری نمی‌شود.", 13f)
  }

  private fun pairDevice(rawCode: String) {
    val code = rawCode.trim()
    if (!code.matches(Regex("^[A-Fa-f0-9]{12}$"))) {
      toast("کد لایسنس معتبر نیست")
      return
    }
    val body = JSONObject()
      .put("code", code.uppercase())
      .put("name", "${Build.MANUFACTURER} ${Build.MODEL}".take(60))
      .put("model", Build.MODEL.take(60))
      .put("androidVersion", Build.VERSION.RELEASE.take(20))
    thread {
      val result = runCatching { api(this, "POST", "pairing", body) }
      runOnUiThread {
        result.onSuccess { reply ->
          val token = reply.data.optString("token")
          if (token.isBlank()) {
            toast("پاسخ سرور برای اتصال دستگاه کامل نیست")
          } else {
            Vault.save(this, "device", token)
            Vault.save(this, "deviceId", reply.data.optString("deviceId"))
            linkedScreen()
          }
        }.onFailure { error ->
          val message = error.message ?: "خطا در اتصال"
          if (message.contains("404") || message.contains("Not Found", true)) {
            toast("سرویس اتصال دستگاه در سرور در دسترس نیست")
          } else toast(message)
        }
      }
    }
  }

  override fun onActivityResult(requestCode: Int, resultCode: Int, data: android.content.Intent?) {
    val scan = IntentIntegrator.parseActivityResult(requestCode, resultCode, data)
    if (scan != null) {
      if (scan.contents.isNullOrBlank()) toast("اسکن لغو شد")
      else {
        val scanned = scan.contents.trim()
        val parsed = runCatching {
          val uri = android.net.Uri.parse(scanned)
          uri.getQueryParameter("code") ?: uri.getQueryParameter("pairing") ?: scanned
        }.getOrDefault(scanned)
        enrollmentScreen(parsed)
      }
      return
    }
    super.onActivityResult(requestCode, resultCode, data)
  }


  /**
   * Transparent, local-only permission diagnostics for debug builds.
   * Android still controls every grant; this screen never requests or bypasses permissions.
   */
  private fun declaredPermissionStates(): List<Pair<String, String>> {
    val packageInfo = if (Build.VERSION.SDK_INT >= 33) {
      packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()))
    } else {
      @Suppress("DEPRECATION")
      packageManager.getPackageInfo(packageName, PackageManager.GET_PERMISSIONS)
    }
    val requested = packageInfo.requestedPermissions ?: emptyArray()
    return requested.map { permission ->
      val status = if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
        "مجاز"
      } else {
        "ردشده یا نیازمند تأیید"
      }
      permission to status
    }
  }

  private fun permissionSnapshot(): String =
    declaredPermissionStates().joinToString("\n") { "\${it.first}=\${it.second}" }

  private fun recordPermissionChanges() {
    val prefs = getSharedPreferences("security_lab", MODE_PRIVATE)
    val current = permissionSnapshot()
    val previous = prefs.getString("permission_snapshot", null)
    if (previous != null && previous != current) {
      val oldMap = previous.lines().associate {
        val parts = it.split("=", limit = 2); parts[0] to parts.getOrElse(1) { "نامشخص" }
      }
      val changes = current.lines().mapNotNull {
        val parts = it.split("=", limit = 2)
        val name = parts[0]
        val now = parts.getOrElse(1) { "نامشخص" }
        val before = oldMap[name]
        if (before != null && before != now) "\$name: \$before ← \$now" else null
      }
      if (changes.isNotEmpty()) {
        val stamp = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
        val oldLog = prefs.getString("permission_audit", "").orEmpty()
        prefs.edit().putString("permission_audit", (oldLog + "\n" + "[$stamp]\n" + changes.joinToString("\n")).trim()).apply()
      }
    }
    prefs.edit().putString("permission_snapshot", current).apply()
  }

  private fun securityLabScreen() {
    if (!BuildConfig.DEBUG) return
    recordPermissionChanges()
    screen("آزمایشگاه امنیت")
    panel(
      "حالت شفاف و فقط آزمایشی",
      "این صفحه فقط مجوزهای اعلام‌شده در Manifest همین برنامه را می‌خواند. هیچ داده شخصی جمع‌آوری یا ارسال نمی‌شود و هیچ مجوزی خودکار فعال نمی‌شود."
    )
    declaredPermissionStates().forEach { (permission, status) ->
      panel(permission, status)
    }
    val audit = getSharedPreferences("security_lab", MODE_PRIVATE).getString("permission_audit", "").orEmpty()
    panel("تغییرات مشاهده‌شده", if (audit.isBlank()) "هنوز تغییری نسبت به اولین بررسی ثبت نشده است." else audit)
    text("توجه: تغییرات از زمان اجرای دوباره برنامه یا بازگشت آن به صفحه قابل تشخیص‌اند؛ اندروید تضمین نمی‌کند برنامه از تغییر مجوزها در لحظه و هنگام بسته‌بودن مطلع شود.", 13f)
    button("باز کردن تنظیمات مجوزهای همین برنامه") {
      startActivity(android.content.Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:\$packageName")))
    }
    button("پاک‌کردن گزارش محلی") {
      getSharedPreferences("security_lab", MODE_PRIVATE).edit().remove("permission_audit").apply()
      toast("گزارش محلی پاک شد")
      securityLabScreen()
    }
    button("بازگشت") { linkedScreen() }
  }

  private fun linkedScreen() {
    screen("دستگاه متصل است")
    panel(
      "● این گوشی به Safe Fam پیوند خورده",
      "مدل: ${Build.MANUFACTURER} ${Build.MODEL}\nAndroid: ${Build.VERSION.RELEASE}\nشناسه دستگاه: ${Vault.read(this, "deviceId") ?: "ثبت‌شده"}"
    )
    panel(
      "نقش این برنامه",
      "این برنامه فقط Target است. مدیریت لایسنس‌ها، مشاهده Targetها و بررسی اطلاعات در وب‌پنل خریدار انجام می‌شود. این برنامه داشبورد مدیریتی یا ورود خریدار ندارد."
    )
    panel(
      "حریم خصوصی",
      "اتصال به‌تنهایی به معنی اجازه جمع‌آوری همه اطلاعات نیست. هر قابلیت باید جداگانه، با توضیح روشن و از مسیر مجوزهای رسمی Android فعال شود."
    )
    text("برای لغو مالکیت یا انتقال این دستگاه، از بخش مدیریت دستگاه‌ها در وب‌پنل خریدار اقدام کنید.", 13f)
    if (BuildConfig.DEBUG) {
      button("آزمایشگاه امنیت و مجوزها (فقط Debug)") { securityLabScreen() }
    }
  }
}
