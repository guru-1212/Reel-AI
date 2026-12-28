package com.reelstory

import android.content.Intent
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * `window.ReelStoryVoice`: the phone's own speech, written to a WAV file for each line.
 * Only voices that are installed and work without internet are offered.
 */
class SpeechBridge(private val activity: MainActivity) {
    @Volatile private var ready = false
    private val status = ConcurrentHashMap<String, String>()
    private val folder = File(activity.cacheDir, "voice").apply { deleteRecursively(); mkdirs() }

    private val tts: TextToSpeech = TextToSpeech(activity.applicationContext) { ready = it == TextToSpeech.SUCCESS }

    init {
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) {}
            override fun onDone(id: String) { status[id] = "done" }
            @Deprecated("Deprecated in Java")
            override fun onError(id: String) { status[id] = "error: The phone's voice failed" }
            override fun onError(id: String, code: Int) { status[id] = "error: The phone's voice failed ($code)" }
        })
    }

    private fun offline(v: Voice) = !v.isNetworkConnectionRequired && v.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) != true

    @JavascriptInterface
    fun voices(): String {
        val list = JSONArray()
        if (ready) runCatching {
            for (v in tts.voices.orEmpty().filter(::offline)) {
                list.put(JSONObject().put("name", v.name).put("locale", v.locale.toLanguageTag()).put("quality", v.quality))
            }
        }
        return JSONObject().put("ready", ready).put("voices", list).toString()
    }

    @JavascriptInterface
    fun speak(json: String): String {
        val id = UUID.randomUUID().toString()
        status[id] = "busy"
        try {
            if (!ready) throw IllegalStateException("The phone's voices aren't ready yet. Try again in a moment.")
            val o = JSONObject(json)
            val locale = Locale.forLanguageTag(o.getString("locale"))
            // One line at a time: the settings below belong to the engine, not to the line.
            synchronized(tts) {
                val all = tts.voices.orEmpty().filter(::offline)
                val voice = all.find { it.name == o.optString("voice") }
                    ?: all.filter { it.locale.language == locale.language }.maxByOrNull { (if (it.locale.country == locale.country) 1000 else 0) + it.quality }
                    ?: throw IllegalStateException("No offline ${locale.displayLanguage} voice on this phone. Install it in the speech settings.")
                tts.voice = voice
                tts.setPitch(o.optDouble("pitch", 1.0).toFloat().coerceIn(0.4f, 2f))
                tts.setSpeechRate(o.optDouble("speed", 1.0).toFloat().coerceIn(0.4f, 2f))
                if (tts.synthesizeToFile(o.getString("text"), Bundle(), File(folder, "$id.wav"), id) != TextToSpeech.SUCCESS) {
                    throw IllegalStateException("The phone's voice could not start")
                }
            }
        } catch (e: Exception) {
            status[id] = "error: ${e.message ?: "The phone's voice failed"}"
        }
        return id
    }

    @JavascriptInterface
    fun status(id: String): String = status[id] ?: "error: Unknown line"

    @JavascriptInterface
    fun take(id: String): String {
        status.remove(id)
        // Ids are made above; anything else must never become a file name.
        val file = File(folder, "${UUID.fromString(id)}.wav")
        return try {
            Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
        } finally {
            file.delete()
        }
    }

    @JavascriptInterface
    fun openSettings() = activity.runOnUiThread {
        val tries = listOf(Intent("com.android.settings.TTS_SETTINGS"), Intent(android.provider.Settings.ACTION_SETTINGS))
        for (i in tries) if (runCatching { activity.startActivity(i) }.isSuccess) break
    }

    fun close() = tts.shutdown()
}
