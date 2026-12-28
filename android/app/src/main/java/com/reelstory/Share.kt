package com.reelstory

import android.content.ClipData
import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import org.json.JSONArray
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** `window.ReelStoryShare`: hands a finished video to Instagram, YouTube or any other app, ready to post. */
class ShareBridge(private val activity: MainActivity) {
    private class Item(val file: File, val out: FileOutputStream)

    private val items = ConcurrentHashMap<String, Item>()
    private val folder = File(activity.cacheDir, "share")

    @JavascriptInterface
    fun start(name: String): String = try {
        // Only the last shared video is kept: the other app may still be reading it.
        folder.deleteRecursively()
        folder.mkdirs()
        val file = File(folder, name.replace(Regex("[^A-Za-z0-9._ -]"), "_").trim('.', ' ').ifBlank { "reel.mp4" })
        val id = UUID.randomUUID().toString()
        items[id] = Item(file, FileOutputStream(file))
        id
    } catch (e: Exception) {
        ""
    }

    @JavascriptInterface
    fun chunk(id: String, base64: String) {
        items[id]?.out?.write(Base64.decode(base64, Base64.DEFAULT))
    }

    @JavascriptInterface
    fun finish(id: String, app: String): String {
        val item = items.remove(id) ?: return "The video was not ready."
        return try {
            item.out.close()
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.files", item.file)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "video/mp4"
                putExtra(Intent.EXTRA_STREAM, uri)
                clipData = ClipData.newRawUri("", uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                if (app.isNotEmpty()) setPackage(app)
            }
            if (app.isNotEmpty() && send.resolveActivity(activity.packageManager) == null) return "This app can't take videos."
            activity.runOnUiThread { runCatching { activity.startActivity(if (app.isEmpty()) Intent.createChooser(send, null) else send) } }
            ""
        } catch (e: Exception) {
            e.message ?: "The video could not be shared."
        }
    }

    @JavascriptInterface
    fun installed(packages: String): String {
        val asked = JSONArray(packages)
        val out = JSONArray()
        for (i in 0 until asked.length()) {
            val p = asked.getString(i)
            if (runCatching { activity.packageManager.getPackageInfo(p, 0) }.isSuccess) out.put(p)
        }
        return out.toString()
    }
}
