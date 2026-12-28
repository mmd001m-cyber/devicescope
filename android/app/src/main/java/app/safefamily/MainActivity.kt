package app.safefamily

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricPrompt
import android.hardware.biometrics.BiometricManager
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
    if (prefs().getBoolean("bio", false)) {
      if (biometricAvailable()) { loginScreen(); fingerprintLogin() }
      else { prefs().edit().putBoolean("bio", false).apply(); session = null; loginScreen() }
    } else { session = Vault.read(this, "session"); if (session != null) home() else loginScreen() }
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
    screen("Safe Fam | ورود یا ساخت حساب")
    val server = input("آدرس سرور، مثل http://192.168.1.10:4000", prefs().getString("server", "")!!)
    val user = input("نام کاربری انگلیسی")
    val pass = input("رمز عبور (حداقل ۸ نویسه)", secret = true)
    val passAgain = input("تکرار رمز عبور برای ساخت حساب", secret = true)
    text("نام کاربری: حداقل ۴ و حداکثر ۳۰ نویسه؛ با حرف انگلیسی شروع شود. فقط حروف انگلیسی، عدد، نقطه و زیرخط مجاز است. نام کاربری بعداً قابل تغییر نیست.")
    text("برای امنیت بیشتر، رمز طولانی‌تر از حداقل ۸ نویسه و ترکیبی انتخاب کنید.")
    fun send(path: String) {
      val username = user.text.toString().trim()
      val password = pass.text.toString()
      if (!Regex("^[a-zA-Z][a-zA-Z0-9_.]{3,29}$").matches(username)) {
        toast("نام کاربری باید ۴ تا ۳۰ نویسه و با حرف انگلیسی شروع شود")
        return
      }
      if (password.length < 8) { toast("رمز عبور باید حداقل ۸ نویسه باشد"); return }
      if (path == "auth/register" && password != passAgain.text.toString()) {
        toast("رمز عبور و تکرار آن یکسان نیستند")
        return
      }
      prefs().edit().putString("server", server.text.toString().trim()).apply()
      val body = JSONObject().put("username", username).put("password", password)
      if (path == "auth/login") body.put("remember", true)
      io({ api(this, "POST", path, body) }) { r ->
        session = r.cookie
        prefs().edit().putBoolean("bio", false).apply()
        Vault.save(this, "session", session!!)
        val words = r.data.optJSONArray("recoveryWords")
        if (words == null) home() else {
          val list = (0 until words.length()).joinToString("\n") { "${it + 1}. ${words.getString(it)}" }
          AlertDialog.Builder(this).setTitle("کد بازیابی حساب — فقط همین یک‌بار")
            .setMessage("این ۲۴ واژه، کلید بازیابی حساب شماست. آن‌ها را به همان ترتیب روی کاغذ بنویسید و در جای امن و آفلاین نگه دارید. اگر رمز را فراموش کنید و این واژه‌ها را نداشته باشید، امکان بازیابی حساب وجود ندارد. این کد را برای هیچ‌کس نفرستید.\n\n$list")
            .setCancelable(false).setPositiveButton("ذخیره کردم") { _, _ -> home() }.show()
        }
      }
    }
    button("ورود") { send("auth/login") }
    button("ساخت حساب") { send("auth/register") }
    button("بازیابی حساب با کد بازیابی") { recoveryScreen() }
    if (prefs().getBoolean("bio", false)) button("ورود با اثر انگشت") { fingerprintLogin() }
  }

  private fun recoveryScreen() {
    screen("بازیابی حساب Safe Fam")
    val server = input("آدرس سرور", prefs().getString("server", "")!!)
    val user = input("نام کاربری")
    val words = input("۲۴ واژه کد بازیابی را با فاصله وارد کنید")
    val password = input("رمز عبور جدید (حداقل ۸ نویسه)", secret = true)
    val confirm = input("تکرار رمز عبور جدید", secret = true)
    button("بازیابی حساب") {
      val name = user.text.toString().trim()
      val phrase = words.text.toString().trim().lowercase().split(Regex("\\s+")).joinToString(" ")
      if (!Regex("^[a-zA-Z][a-zA-Z0-9_.]{3,29}$").matches(name)) { toast("نام کاربری معتبر نیست"); return@button }
      if (phrase.split(" ").size != 24) { toast("کد بازیابی باید دقیقاً ۲۴ واژه داشته باشد"); return@button }
      if (password.text.length < 8 || password.text.toString() != confirm.text.toString()) { toast("رمز جدید باید حداقل ۸ نویسه باشد و با تکرار آن یکسان باشد"); return@button }
      prefs().edit().putString("server", server.text.toString().trim()).apply()
      val body = JSONObject().put("username", name).put("words", phrase).put("newPassword", password.text.toString())
      io({ api(this, "POST", "auth/recover", body) }) { r ->
        session = r.cookie
        Vault.save(this, "session", session!!)
        val next = r.data.optJSONArray("recoveryWords")
        if (next == null) home() else {
          val list = (0 until next.length()).joinToString("\\n") { "${it + 1}. ${next.getString(it)}" }
          AlertDialog.Builder(this).setTitle("کد بازیابی جدید — کد قبلی باطل شد")
            .setMessage("کد جدید را به ترتیب یادداشت و در جای امن و آفلاین نگهداری کنید. این کد فقط همین بار نمایش داده می‌شود.\\n\\n$list")
            .setCancelable(false).setPositiveButton("ذخیره کردم") { _, _ -> home() }.show()
        }
      }
    }
    button("بازگشت به ورود") { loginScreen() }
  }

  private fun fingerprint(cipher: Cipher, done: (Cipher) -> Unit) {
    BiometricPrompt.Builder(this).setTitle("Safe Fam").setNegativeButton("انصراف", mainExecutor) { _, _ -> }.build()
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
    if (!prefs().getBoolean("permissions_reviewed", false) && !prefs().getBoolean("permissions_review_deferred", false)) {
      showPermissionReview(0)
      return
    }
    screen("Safe Fam")
    val device = Vault.read(this, "device")
    text("گوشی: ${Build.MANUFACTURER} ${Build.MODEL}، Android ${Build.VERSION.RELEASE}\nوضعیت: ${if (device == null) "متصل نیست" else "متصل به حساب ${prefs().getString("owner", "")}"}")
    button("فهرست قابلیت‌های Safe Fam") {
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
    button("مرور مرحله‌ای مجوزها") { showPermissionReview(0) }
    if (prefs().getBoolean("bio", false)) button("خاموش کردن ورود با اثر انگشت") {
      Vault.save(this, "session", session!!); prefs().edit().putBoolean("bio", false).apply(); home()
    } else if (biometricAvailable()) button("تنظیمات: ورود با اثر انگشت") {
      runCatching { Vault.encryptor(true) }
        .onSuccess { c -> fingerprint(c) { Vault.save(this, "session", session!!, it); prefs().edit().putBoolean("bio", true).apply(); home() } }
        .onFailure { toast("ابتدا در تنظیمات گوشی اثر انگشت ثبت کنید") }
    } else text("ورود با اثر انگشت در این دستگاه پشتیبانی نمی‌شود؛ ورود با رمز عبور در دسترس است.")
    button("خروج") {
      val old = session
      io({ api(this, "POST", "auth/logout", cookie = old) }) {
        session = null; prefs().edit().remove("session").putBoolean("bio", false).apply(); loginScreen()
      }
    }
  }


  private fun biometricAvailable(): Boolean =
    Build.VERSION.SDK_INT >= 29 && BiometricManager.from(this).canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS

  // Consent is collected one feature at a time. Android's actual runtime/special permission
  // dialog is requested only when the owner starts that feature, never as a blanket grant.
  private fun showPermissionReview(index: Int) {
    if (index >= FeatureCatalog.all.size) {
      prefs().edit().putBoolean("permissions_reviewed", true).putBoolean("permissions_review_deferred", false).apply()
      toast("مرور مجوزها به پایان رسید؛ انتخاب‌ها در تنظیمات قابل بازبینی‌اند")
      home()
      return
    }
    val f = FeatureCatalog.all[index]
    AlertDialog.Builder(this)
      .setTitle("${index + 1} از ${FeatureCatalog.all.size}: ${f.title}")
      .setMessage("برای چه کاری است؟ ${f.safeScope}\n\nمجوز/درگاه مورد نیاز: ${f.platformGate}\n\nتصمیم با صاحب دستگاه: ${f.ownerAction}\n\nانتخاب شما فقط اعلام تمایل است؛ مجوز واقعی Android هنگام استفاده از همین قابلیت و با پنجره رسمی سیستم درخواست می‌شود.")
      .setPositiveButton("در صورت نیاز فعالش می‌کنم") { _, _ ->
        prefs().edit().putBoolean("consent_${f.key}", true).apply()
        showPermissionReview(index + 1)
      }
      .setNegativeButton("فعلاً نمی‌خواهم") { _, _ ->
        prefs().edit().putBoolean("consent_${f.key}", false).apply()
        showPermissionReview(index + 1)
      }
      .setNeutralButton("بعداً") { _, _ -> prefs().edit().putBoolean("permissions_review_deferred", true).apply(); home() }
      .setCancelable(false).show()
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
