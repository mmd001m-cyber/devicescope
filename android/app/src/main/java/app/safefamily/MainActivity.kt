package app.safefamily

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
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
    session = Vault.read(this, "session")
    if (session != null) home() else activationScreen()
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

  private fun activationScreen() {
    screen("Safe Fam")
    text("برای اتصال این گوشی، یکی از روش‌های فعال‌سازی را انتخاب کنید.")
    button("اسکن QR لایسنس") {
      toast("اسکن QR پس از اتصال ماژول فعال‌سازی در دسترس قرار می‌گیرد")
    }
    button("وارد کردن کد لایسنس") {
      val field = input("کد لایسنس ۲۵۶ بیتی")
      button("ادامه") {
        if (field.text.toString().isBlank()) toast("کد لایسنس را وارد کنید")
        else toast("سرویس فعال‌سازی لایسنس هنوز در Backend پیاده‌سازی نشده است")
      }
    }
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
        Vault.save(this, "session", session!!)
        val codes = r.data.optJSONArray("recoveryCodes")
        if (codes == null) home() else {
          val list = "کد اول (۱): ${codes.getString(0)}\n\nکد دوم (۲): ${codes.getString(1)}"
          AlertDialog.Builder(this).setTitle("دو کد بازیابی — فقط همین یک‌بار")
            .setMessage("هر کد دقیقاً ۲۵۶ بیت است. هر دو کد را به همین ترتیب در جای امن نگهداری کنید؛ ترتیب آن‌ها مهم است. امکان اسکرین‌شات وجود دارد. هیچ‌کدام را برای دیگران ارسال نکنید.\n\n$list")
            .setCancelable(false).setPositiveButton("هر دو کد را ذخیره کردم") { _, _ -> home() }.show()
        }
      }
    }
    button("ورود") { send("auth/login") }
    button("ساخت حساب") { send("auth/register") }
    button("بازیابی حساب با کد بازیابی") { recoveryScreen() }
  }

  private fun recoveryScreen() {
    screen("بازیابی حساب Safe Fam")
    val server = input("آدرس سرور", prefs().getString("server", "")!!)
    val user = input("نام کاربری")
    val code1 = input("کد بازیابی اول (۶۴ رقم هگزادسیمال)")
    val code2 = input("کد بازیابی دوم (۶۴ رقم هگزادسیمال)")
    val password = input("رمز عبور جدید (حداقل ۸ نویسه)", secret = true)
    val confirm = input("تکرار رمز عبور جدید", secret = true)
    button("بازیابی حساب") {
      val name = user.text.toString().trim()
      if (!Regex("^[a-zA-Z][a-zA-Z0-9_.]{3,29}$").matches(name)) { toast("نام کاربری معتبر نیست"); return@button }
      val first = code1.text.toString().trim().lowercase()
      val second = code2.text.toString().trim().lowercase()
      if (!Regex("^[a-f0-9]{64}$").matches(first) || !Regex("^[a-f0-9]{64}$").matches(second)) {
        toast("هر دو کد باید دقیقاً ۶۴ رقم هگزادسیمال باشند"); return@button
      }
      if (password.text.length < 8 || password.text.toString() != confirm.text.toString()) { toast("رمز جدید باید حداقل ۸ نویسه باشد و با تکرار آن یکسان باشد"); return@button }
      prefs().edit().putString("server", server.text.toString().trim()).apply()
      val body = JSONObject().put("username", name).put("code1", first).put("code2", second).put("newPassword", password.text.toString())
      io({ api(this, "POST", "auth/recover", body) }) { r ->
        session = r.cookie
        Vault.save(this, "session", session!!)
        val next = r.data.optJSONArray("recoveryCodes")
        if (next == null) home() else {
          val list = "کد اول (۱): ${next.getString(0)}\n\nکد دوم (۲): ${next.getString(1)}"
          AlertDialog.Builder(this).setTitle("کدهای بازیابی جدید — کدهای قبلی باطل شدند")
            .setMessage("هر دو کد جدید را به ترتیب نگهداری کنید. امکان اسکرین‌شات وجود دارد.\n\n$list")
            .setCancelable(false).setPositiveButton("ذخیره کردم") { _, _ -> home() }.show()
        }
      }
    }
    button("بازگشت به ورود") { loginScreen() }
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
    button("خروج") {
      val old = session
      io({ api(this, "POST", "auth/logout", cookie = old) }) {
        session = null; prefs().edit().remove("session").apply(); activationScreen()
      }
    }
  }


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
