package app.safefamily

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.text.InputType
import android.view.View
import android.widget.*
import org.json.JSONObject
import javax.crypto.Cipher
import kotlin.concurrent.thread

class MainActivity : Activity() {
  private var session: String? = null
  private var code = ""
  private lateinit var box: LinearLayout

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    readLink(intent)
    if (prefs().getBoolean("bio", false)) { loginScreen(); fingerprintLogin() }
    else { session = Vault.read(this, "session"); if (session != null) home() else loginScreen() }
  }
  override fun onNewIntent(i: Intent) { super.onNewIntent(i); readLink(i); if (session != null) home() }
  private fun readLink(i: Intent) { i.data?.getQueryParameter("code")?.let { code = it } }

  private fun screen(title: String) {
    box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(48, 96, 48, 48); layoutDirection = View.LAYOUT_DIRECTION_RTL }
    setContentView(ScrollView(this).apply { addView(box) })
    text(title, 24f)
  }
  private fun text(t: String, size: Float = 15f) = TextView(this).apply { text = t; textSize = size; setPadding(0, 16, 0, 16); box.addView(this) }
  private fun input(hint: String, value: String = "", secret: Boolean = false) = EditText(this).apply {
    this.hint = hint; setText(value)
    inputType = InputType.TYPE_CLASS_TEXT or (if (secret) InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS)
    box.addView(this)
  }
  private fun button(t: String, run: () -> Unit) = Button(this).apply { text = t; setOnClickListener { run() }; box.addView(this) }
  private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()
  private fun ask(t: String, yes: () -> Unit) {
    AlertDialog.Builder(this).setMessage(t).setPositiveButton("موافقم") { _, _ -> yes() }.setNegativeButton("انصراف", null).show()
  }
  private fun <T> io(work: () -> T, done: (T) -> Unit) = thread {
    val r = runCatching(work)
    runOnUiThread { r.onSuccess(done).onFailure { toast(it.message ?: "خطا") } }
  }

  private fun loginScreen() {
    screen("ورود / ساخت حساب")
    val defaultServer = "https://safefam-staging.14aug1995.workers.dev"
    val savedServer = prefs().getString("server", null)?.takeIf { it.isNotBlank() } ?: defaultServer
    val server = input("آدرس سرور Safe Fam", savedServer)
    val user = input("نام کاربری انگلیسی")
    val pass = input("رمز عبور (حداقل ۱۲ نویسه)", secret = true)
    text("دقت کنید: نام کاربری بعداً قابل تغییر نیست.")
    fun send(path: String) {
      prefs().edit().putString("server", server.text.toString().trim()).apply()
      val body = JSONObject().put("username", user.text.toString().trim()).put("password", pass.text.toString())
      if (path == "auth/login") body.put("remember", true)
      io({ api(this, "POST", path, body) }) { r ->
        session = r.cookie
        prefs().edit().putBoolean("bio", false).apply()
        Vault.save(this, "session", session!!)
        val words = r.data.optJSONArray("recoveryWords")
        if (words == null) home() else {
          val list = (0 until words.length()).joinToString("\n") { "${it + 1}. ${words.getString(it)}" }
          AlertDialog.Builder(this).setTitle("۱۲ کلمه را بنویسید").setMessage(list).setCancelable(false)
            .setPositiveButton("نوشتم") { _, _ -> home() }.show()
        }
      }
    }
    button("ورود") { send("auth/login") }
    button("ساخت حساب") { send("auth/register") }
    if (prefs().getBoolean("bio", false)) button("ورود با اثر انگشت") { fingerprintLogin() }
  }

  private fun fingerprint(cipher: Cipher, done: (Cipher) -> Unit) {
    BiometricPrompt.Builder(this).setTitle("Safe Family").setNegativeButton("انصراف", mainExecutor) { _, _ -> }.build()
      .authenticate(BiometricPrompt.CryptoObject(cipher), CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(r: BiometricPrompt.AuthenticationResult) = done(r.cryptoObject!!.cipher!!)
      })
  }
  private fun fingerprintLogin() {
    runCatching { Vault.decryptor(this, "session", true) }
      .onSuccess { c -> fingerprint(c) { session = Vault.open(this, "session", it); home() } }
      .onFailure { toast("اثر انگشت‌ها تغییر کرده است؛ با رمز وارد شوید") }
  }

  private fun home() {
    screen("Safe Family")
    val device = Vault.read(this, "device")
    text("گوشی: ${Build.MANUFACTURER} ${Build.MODEL}، Android ${Build.VERSION.RELEASE}\nوضعیت: ${if (device == null) "متصل نیست" else "متصل به حساب ${prefs().getString("owner", "")}"}")
    button("فهرست قابلیت‌های DeviceScope") {
      val labels = FeatureCatalog.all.map { it.title }.toTypedArray()
      AlertDialog.Builder(this).setTitle("قابلیت‌ها و سطح دسترسی")
        .setItems(labels) { _, which ->
          val f = FeatureCatalog.all[which]
          AlertDialog.Builder(this).setTitle(f.title)
            .setMessage("اقدام صاحب دستگاه: ${f.ownerAction}\n\nمجوز/درگاه Android: ${f.platformGate}\n\nمحدوده ایمن: ${f.safeScope}\n\nوضعیت: در فهرست معماری ثبت شده؛ فعال‌سازی عملیاتی پس از پیاده‌سازی و تأیید مجوز انجام می‌شود.")
            .setPositiveButton("متوجه شدم", null).show()
        }.setNegativeButton("بستن", null).show()
    }
    if (device == null) {
      val field = input("کد فعال‌سازی", code)
      button("دریافت کد آزمایشی") {
        io({ api(this, "POST", "devices/pairing-code", JSONObject().put("demo", true), session) }) { field.setText(it.data.getString("code")) }
      }
      button("فعال‌سازی این گوشی") {
        ask("این گوشی به حسابی که کد را ساخته وصل می‌شود. فقط اگر خودتان آن را می‌شناسید ادامه دهید.") {
          val body = JSONObject().put("code", field.text.toString().trim()).put("name", Build.MODEL).put("model", Build.MODEL).put("androidVersion", Build.VERSION.RELEASE)
          io({ api(this, "POST", "pairing", body) }) {
            Vault.save(this, "device", it.data.getString("token"))
            prefs().edit().putString("owner", it.data.getString("owner")).apply()
            code = ""; home()
          }
        }
      }
    } else {
      button("شروع دموی ۲ دقیقه‌ای") {
        ask("مکان و روشن/خاموش شدن صفحه این گوشی برای حساب ${prefs().getString("owner", "")} ارسال می‌شود. با اعلان دائمی قابل مشاهده و توقف است.") { startDemo() }
      }
      button("توقف دمو") { startService(Intent(this, DemoService::class.java).setAction("stop")) }
      button("SOS آزمایشی (پیامی ارسال نمی‌شود)") {
        io({ api(this, "POST", "agent/sos-test", JSONObject().put("clientEventId", java.util.UUID.randomUUID().toString()), bearer = device) }) { toast("SOS آزمایشی ثبت شد") }
      }
    }
    if (prefs().getBoolean("bio", false)) button("خاموش کردن ورود با اثر انگشت") {
      Vault.save(this, "session", session!!); prefs().edit().putBoolean("bio", false).apply(); home()
    } else button("تنظیمات: ورود با اثر انگشت") {
      runCatching { Vault.encryptor(true) }
        .onSuccess { c -> fingerprint(c) { Vault.save(this, "session", session!!, it); prefs().edit().putBoolean("bio", true).apply(); home() } }
        .onFailure { toast("ابتدا در تنظیمات گوشی اثر انگشت ثبت کنید") }
    }
    button("خروج") {
      val old = session
      io({ api(this, "POST", "auth/logout", cookie = old) }) {
        session = null; prefs().edit().remove("session").putBoolean("bio", false).apply(); loginScreen()
      }
    }
  }

  private fun startDemo() {
    if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
      val wanted = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
      if (Build.VERSION.SDK_INT >= 33) wanted.add(Manifest.permission.POST_NOTIFICATIONS)
      requestPermissions(wanted.toTypedArray(), 1)
      toast("پس از دادن مجوز دوباره شروع را بزنید")
    } else startForegroundService(Intent(this, DemoService::class.java))
  }
}
