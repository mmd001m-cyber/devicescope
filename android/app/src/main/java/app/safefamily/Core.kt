package app.safefamily

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class Reply(val data: JSONObject, val cookie: String?)

fun Context.prefs() = getSharedPreferences("sf", Context.MODE_PRIVATE)

fun api(c: Context, method: String, path: String, body: JSONObject? = null, cookie: String? = null, bearer: String? = null): Reply {
  val h = URL(c.prefs().getString("server", "")!!.trimEnd('/') + "/api/v1/" + path).openConnection() as HttpURLConnection
  h.requestMethod = method
  h.connectTimeout = 10_000
  h.readTimeout = 15_000
  h.setRequestProperty("content-type", "application/json")
  h.setRequestProperty("x-requested-with", "devicescope")
  cookie?.let { h.setRequestProperty("cookie", it) }
  bearer?.let { h.setRequestProperty("authorization", "Bearer $it") }
  if (body != null) { h.doOutput = true; h.outputStream.use { it.write(body.toString().toByteArray()) } }
  val ok = h.responseCode < 400
  val json = JSONObject((if (ok) h.inputStream else h.errorStream).bufferedReader().readText())
  if (!ok) error(json.optString("message", "HTTP ${h.responseCode}"))
  return Reply(json.optJSONObject("data") ?: JSONObject(), h.getHeaderField("set-cookie")?.substringBefore(';'))
}

// Secrets are encrypted with Android Keystore keys. The password is never stored.
object Vault {
  private fun key(alias: String, biometric: Boolean): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(alias, null) as SecretKey?)?.let { return it }
    val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setUserAuthenticationRequired(biometric).build()
    return KeyGenerator.getInstance("AES", "AndroidKeyStore").run { init(spec); generateKey() }
  }
  private fun cipher() = Cipher.getInstance("AES/GCM/NoPadding")
  fun encryptor(biometric: Boolean) = cipher().apply { init(Cipher.ENCRYPT_MODE, key(if (biometric) "bio" else "plain", biometric)) }
  fun decryptor(c: Context, name: String, biometric: Boolean) = cipher().apply {
    val iv = Base64.decode(c.prefs().getString(name, "")!!.substringBefore(':'), Base64.NO_WRAP)
    init(Cipher.DECRYPT_MODE, key(if (biometric) "bio" else "plain", biometric), GCMParameterSpec(128, iv))
  }
  fun save(c: Context, name: String, value: String, cipher: Cipher = encryptor(false)) {
    val enc = { b: ByteArray -> Base64.encodeToString(b, Base64.NO_WRAP) }
    c.prefs().edit().putString(name, enc(cipher.iv) + ":" + enc(cipher.doFinal(value.toByteArray()))).apply()
  }
  fun open(c: Context, name: String, cipher: Cipher): String =
    String(cipher.doFinal(Base64.decode(c.prefs().getString(name, "")!!.substringAfter(':'), Base64.NO_WRAP)))
  fun read(c: Context, name: String): String? = runCatching { open(c, name, decryptor(c, name, false)) }.getOrNull()
}
