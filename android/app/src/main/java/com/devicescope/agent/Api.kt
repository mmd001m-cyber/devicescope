package com.devicescope.agent
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

object Api {
    fun request(path: String, method: String = "GET", token: String? = null, body: JSONObject? = null): JSONObject {
        val base = BuildConfig.API_BASE_URL.trimEnd('/')
        require(base.startsWith("https://")) { "API must use HTTPS" }
        val connection = (URL("$base/$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method; connectTimeout = 15000; readTimeout = 15000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("X-Requested-With", "devicescope")
            if (token != null) setRequestProperty("Authorization", "Bearer $token")
            if (body != null) { doOutput = true; setRequestProperty("Content-Type", "application/json; charset=utf-8") }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = if (raw.isBlank()) JSONObject() else JSONObject(raw)
            if (status !in 200..299) throw IllegalStateException(json.optString("message", "HTTP $status"))
            return json.optJSONObject("data") ?: json
        } finally { connection.disconnect() }
    }
    fun pair(code: String, name: String, model: String, version: String): JSONObject =
        request("pairing", "POST", body = JSONObject().put("code", code.trim().uppercase())
            .put("name", name).put("model", model).put("androidVersion", version))
}
