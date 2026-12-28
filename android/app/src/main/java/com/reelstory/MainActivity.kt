package com.reelstory

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

/**
 * The whole app is the ReelStory web app (built with `npm run build:mobile`, packed into
 * assets/web), shown full screen. Everything runs on the phone: there is no server. The internet
 * is used only to look for a newer version, and for Google's voices if the user turns them on. Kotlin adds what a web page can't do alone: picking
 * files, saving videos to the gallery and keeping the screen on during an export.
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var speech: SpeechBridge
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var microphone: PermissionRequest? = null

    private val askMicrophone = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        val r = microphone
        microphone = null
        if (ok) r?.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r?.deny()
    }

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val cb = fileCallback
        fileCallback = null
        val data = result.data
        val uris: Array<Uri>? = when {
            result.resultCode != RESULT_OK || data == null -> null
            data.clipData != null -> Array(data.clipData!!.itemCount) { data.clipData!!.getItemAt(it).uri }
            data.data != null -> arrayOf(data.data!!)
            else -> null
        }
        cb?.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        val loader = WebViewAssetLoader.Builder()
            .setDomain(AppAssets.HOST)
            .addPathHandler("/", AppAssets(this))
            .build()

        speech = SpeechBridge(this)
        web = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0a0a0d"))
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.setSupportZoom(false)
            addJavascriptInterface(Bridge(this@MainActivity), "ReelStoryAndroid")
            addJavascriptInterface(speech, "ReelStoryVoice")
            addJavascriptInterface(ShareBridge(this@MainActivity), "ReelStoryShare")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    loader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.host == AppAssets.HOST) return false
                    // Any outside link opens in the phone's browser; the Update button's APK link too.
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    } catch (ignored: ActivityNotFoundException) {
                    }
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                /** The app's own page may use the microphone, once the user allows it. Nothing else is granted. */
                override fun onPermissionRequest(request: PermissionRequest) = runOnUiThread {
                    val ours = request.origin.host == AppAssets.HOST && request.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    when {
                        !ours -> request.deny()
                        checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED -> request.grant(request.resources)
                        else -> {
                            microphone?.deny()
                            microphone = request
                            askMicrophone.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                }

                override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = callback
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes(params.acceptTypes))
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                    }
                    return try {
                        pickFiles.launch(intent)
                        true
                    } catch (ignored: ActivityNotFoundException) {
                        fileCallback = null
                        false
                    }
                }
            }
        }
        setContentView(web)

        // Android 15 draws apps edge to edge: keep the app clear of the status bar, the
        // navigation bar and the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(web) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        if (web.url == null) web.loadUrl("https://${AppAssets.HOST}/")
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        web.destroy()
        speech.close()
        super.onDestroy()
    }

    /** Called from the page while an export runs, so the phone doesn't sleep and pause it. */
    fun keepScreenOn(on: Boolean) = runOnUiThread {
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    companion object {
        /** File-input accept list (such as ".mp3,.mp4,video/any") to MIME types for the system picker. */
        fun mimeTypes(accept: Array<String>?): Array<String> {
            val out = linkedSetOf<String>()
            for (raw in accept.orEmpty().flatMap { it.split(',') }) {
                val a = raw.trim().lowercase()
                when {
                    a.isEmpty() -> {}
                    a.contains('/') -> out.add(a)
                    else -> {
                        val ext = a.removePrefix(".")
                        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: EXTRA_MIME[ext]
                        if (mime != null) out.add(mime)
                        // Gallery apps label files loosely; offer the whole family.
                        when {
                            mime?.startsWith("video/") == true -> out.add("video/*")
                            mime?.startsWith("audio/") == true -> out.add("audio/*")
                            mime?.startsWith("image/") == true -> out.add("image/*")
                        }
                    }
                }
            }
            return if (out.isEmpty()) arrayOf("*/*") else out.toTypedArray()
        }

        private val EXTRA_MIME = mapOf(
            "m4a" to "audio/mp4", "aac" to "audio/aac", "flac" to "audio/flac", "mkv" to "video/x-matroska",
            "mov" to "video/quicktime", "webp" to "image/webp",
        )
    }
}
