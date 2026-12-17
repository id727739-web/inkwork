package com.boardassist.universal

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.ValueCallback
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.io.File
import java.io.OutputStream
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Thin signed WebView shell connected directly to the Inkwork GitHub Pages website.
 * No AI/ONNX models run natively on the phone; Aurelia Self Engine runs through
 * the GitHub-hosted web runtime with flicker-free persistent SVG board arrows.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        private const val PREFS_NAME = "board_assist_prefs"
        private const val KEY_SITE_URL = "site_url"
        private const val KEY_CUSTOM_URL = "custom_url"
        private const val DEFAULT_ASSIST_URL = "https://id727739-web.github.io/inkwork/assist/"
        private const val DEFAULT_FREEFALL_URL = "https://id727739-web.github.io/inkwork/#freefall"
        private const val DEFAULT_INKWORK_URL = "https://id727739-web.github.io/inkwork/#chess"
    }

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var topBar: LinearLayout
    private lateinit var statusLabel: TextView
    private lateinit var toggleBarBtn: TextView
    private var barVisible = true
    private var currentUrl = DEFAULT_FREEFALL_URL
    private var isPoweringOff = false
    private var powerReceiverRegistered = false
    private val powerOffReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF, Intent.ACTION_SHUTDOWN -> performPowerOff("Phone turned off")
            }
        }
    }
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pendingWebPermission: PermissionRequest? = null
    private var screenshotCallback: ValueCallback<Array<Uri>>? = null
    private val liveSpeech by lazy { FreefallLiveSpeech(this, ::deliverLiveSpeech) }
    private var backupFile: File? = null
    private var backupStream: OutputStream? = null
    private var backupExpected = 0
    private var backupWritten = 0
    private var choosingBackup = false
    private val backupPicker = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/vnd.sqlite3")
    ) { uri ->
        choosingBackup = false
        val file = backupFile
        backupFile = null
        if (file != null && uri != null) {
            Thread {
                val saved = runCatching {
                    val destination = contentResolver.openOutputStream(uri) ?: error("No destination")
                    destination.use { out -> file.inputStream().use { input -> input.copyTo(out) } }
                }.isSuccess
                file.delete()
                runOnUiThread { Toast.makeText(this, if (saved) "Backup saved" else "Backup could not be saved", Toast.LENGTH_SHORT).show() }
            }.start()
        } else file?.delete()
    }
    private val liveAudioPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted && trustedPage(webView.url)) liveSpeech.start()
        else deliverLiveSpeech("stopped", "Microphone permission is required.")
    }
    private val trustedOrigins = setOf("https://inkwork.psacard.online", "https://id727739-web.github.io")
    private val screenshotPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        screenshotCallback?.onReceiveValue(uri?.let { arrayOf(it) })
        screenshotCallback = null
    }

    private fun trustedOrigin(uri: Uri): Boolean =
        uri.scheme == "https" && uri.port in listOf(-1, 443) && "https://${uri.host}" in trustedOrigins

    private fun trustedPage(url: String?): Boolean {
        val uri = url?.let(Uri::parse) ?: return false
        return trustedOrigin(uri) && (uri.host == "inkwork.psacard.online" ||
            uri.path?.startsWith("/inkwork/") == true)
    }

    private val speechLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val transcript = matches?.firstOrNull()?.trim().orEmpty()
            if (transcript.isNotEmpty()) {
                deliverSpeechToWeb(transcript)
            } else {
                Toast.makeText(this, "No speech detected", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private val audioPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val pending = pendingWebPermission
        pendingWebPermission = null
        if (pending != null) {
            if (granted && trustedPage(webView.url) && trustedOrigin(pending.origin)) {
                pending.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            } else {
                pending.deny()
            }
            return@registerForActivityResult
        }
        if (granted) {
            launchAndroidSpeechPrompt()
        } else {
            Toast.makeText(this, "Microphone permission is required for voice commands", Toast.LENGTH_SHORT).show()
        }
    }

    private fun dp(v: Float): Int = (v * resources.displayMetrics.density).roundToInt()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val savedUrl = prefs.getString(KEY_SITE_URL, null)
        val isCustom = prefs.getBoolean(KEY_CUSTOM_URL, false)
        currentUrl = if (isCustom && !savedUrl.isNullOrBlank()) {
            savedUrl
        } else if (savedUrl != null && savedUrl.startsWith("https://id727739-web.github.io/inkwork/")) {
            savedUrl
        } else {
            DEFAULT_FREEFALL_URL
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(7, 13, 26))
        }

        topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.rgb(15, 23, 42))
            setPadding(dp(10f), dp(8f), dp(10f), dp(8f))
        }

        statusLabel = TextView(this).apply {
            text = "♞ Skydive"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.rgb(248, 250, 252))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        fun makeChip(label: String, bg: Int, onClick: () -> Unit): TextView {
            return TextView(this).apply {
                text = label
                textSize = 11.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.rgb(248, 250, 252))
                background = GradientDrawable().apply {
                    setColor(bg)
                    cornerRadius = dp(8f).toFloat()
                }
                setPadding(dp(9f), dp(6f), dp(9f), dp(6f))
                val lp = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
                lp.leftMargin = dp(5f)
                layoutParams = lp
                setOnClickListener { onClick() }
            }
        }

        val freefallBtn = makeChip("Skydive", Color.rgb(16, 185, 129)) {
            loadSiteUrl(DEFAULT_FREEFALL_URL, save = true)
        }
        val assistBtn = makeChip("Assist", Color.rgb(34, 197, 94)) {
            loadSiteUrl(DEFAULT_ASSIST_URL, save = true)
        }
        val speakBtn = makeChip("Mic", Color.rgb(139, 92, 246)) {
            triggerVoiceInput()
        }
        val urlBtn = makeChip("URL", Color.rgb(51, 65, 85)) {
            promptForUrl()
        }
        val reloadBtn = makeChip("↻", Color.rgb(51, 65, 85)) {
            webView.reload()
        }
        toggleBarBtn = makeChip("Hide", Color.rgb(30, 41, 59)) {
            barVisible = false
            topBar.visibility = View.GONE
            Toast.makeText(this, "Press Back once to show bar", Toast.LENGTH_SHORT).show()
        }
        val powerOffBtn = makeChip("OFF", Color.rgb(220, 38, 38)) {
            performPowerOff("Emergency power off")
        }

        topBar.addView(statusLabel)
        topBar.addView(freefallBtn)
        topBar.addView(assistBtn)
        topBar.addView(speakBtn)
        topBar.addView(urlBtn)
        topBar.addView(reloadBtn)
        topBar.addView(toggleBarBtn)
        topBar.addView(powerOffBtn)
        root.addView(topBar)

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = false
            max = 100
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(3f)
            )
        }
        root.addView(progressBar)

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(7, 13, 26))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "InkworkNativeSpeech", trustedOrigins) { view, message, origin, main, _ ->
                if (!main || !trustedOrigin(origin) || !trustedPage(view.url)) return@addWebMessageListener
                val payload = try { JSONObject(message.data ?: "") } catch (_: Exception) { return@addWebMessageListener }
                when (payload.optString("action")) {
                    "listen" -> triggerVoiceInput()
                    "start-live" -> startLiveSpeech()
                    "stop-live" -> liveSpeech.stop()
                    "stop-speaking" -> tts?.stop()
                    "power-off" -> performPowerOff("Emergency power off")
                    "backup-begin", "backup-part", "backup-end" -> receiveBackup(payload)
                    "speak" -> {
                        val text = payload.optString("text").take(300)
                        if (ttsReady && text.isNotBlank()) tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "inkwork_ff")
                    }
                }
            }
        }

        tts = TextToSpeech(this) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
                ttsReady = true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onShowFileChooser(
                view: WebView?, callback: ValueCallback<Array<Uri>>?, params: FileChooserParams?
            ): Boolean {
                if (!trustedPage(view?.url) || callback == null ||
                    params?.acceptTypes?.none { it.startsWith("image/") } != false) return false
                screenshotCallback?.onReceiveValue(null)
                screenshotCallback = callback
                screenshotPicker.launch("image/*")
                return true
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                val req = request ?: return
                runOnUiThread {
                    if (!trustedPage(webView.url) || !trustedOrigin(req.origin) ||
                        !req.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                        req.deny()
                        return@runOnUiThread
                    }
                    val hasAudio = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (hasAudio) {
                        req.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        pendingWebPermission = req
                        audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                if (liveSpeech.active) liveSpeech.stop()
                statusLabel.text = "♞ Loading GitHub…"
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                val host = try { Uri.parse(url).host ?: "GitHub" } catch (_: Exception) { "GitHub" }
                statusLabel.text = "♞ $host"
                if (trustedPage(url)) view?.evaluateJavascript(
                    """if (window.InkworkNativeSpeech) window.InkworkAndroidBridge = {
                       startSpeech: () => InkworkNativeSpeech.postMessage(JSON.stringify({action:'listen'})),
                       startLiveSpeech: () => InkworkNativeSpeech.postMessage(JSON.stringify({action:'start-live'})),
                       stopLiveSpeech: () => InkworkNativeSpeech.postMessage(JSON.stringify({action:'stop-live'})),
                       stopSpeaking: () => InkworkNativeSpeech.postMessage(JSON.stringify({action:'stop-speaking'})),
                       powerOff: () => InkworkNativeSpeech.postMessage(JSON.stringify({action:'power-off'})),
                       speak: text => InkworkNativeSpeech.postMessage(JSON.stringify({action:'speak', text})),
                       saveBackup(name, bytes) {
                         if (bytes.length > 64 * 1024 * 1024) throw Error('Open Inkwork in your browser to save backups larger than 64 MB.');
                         const post = data => InkworkNativeSpeech.postMessage(JSON.stringify(data));
                         post({action:'backup-begin', size:bytes.length});
                         for (let i = 0; i < bytes.length; i += 24000) {
                           post({action:'backup-part', data:btoa(String.fromCharCode(...bytes.subarray(i, i + 24000)))});
                         }
                         post({action:'backup-end', name});
                       }
                       };""", null
                )
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url ?: return false
                val scheme = u.scheme?.lowercase() ?: ""
                if (scheme == "http" || scheme == "https") {
                    return false
                }
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, u))
                } catch (_: Exception) {}
                return true
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    val desc = error?.description?.toString() ?: "Offline or unreachable"
                    val html = """
                        <html><body style="background:#070d1a;color:#e2e8f0;font-family:sans-serif;padding:24px;">
                        <h2 style="color:#22c55e;">Universal Board Assist</h2>
                        <p>Could not reach <code>${currentUrl.replace("<", "&lt;")}</code></p>
                        <p style="color:#94a3b8;">$desc</p>
                        <p style="color:#94a3b8;">Make sure <strong>Desktop/inkwork</strong> is pushed to GitHub Pages and this phone is online, or tap <strong>URL</strong> above to enter a local Wi-Fi URL.</p>
                        </body></html>
                    """.trimIndent()
                    view?.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
                }
            }
        }

        webView.setDownloadListener { url, _, _, _, _ ->
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (_: Exception) {}
        }

        root.addView(webView)
        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!barVisible) {
                    barVisible = true
                    topBar.visibility = View.VISIBLE
                    return
                }
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        val powerFilter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SHUTDOWN)
        }
        ContextCompat.registerReceiver(this, powerOffReceiver, powerFilter, ContextCompat.RECEIVER_EXPORTED)
        powerReceiverRegistered = true

        loadSiteUrl(currentUrl, save = false)
    }

    private fun loadSiteUrl(url: String, save: Boolean, custom: Boolean = false) {
        currentUrl = url.trim().ifEmpty { DEFAULT_FREEFALL_URL }
        if (save) {
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                .putString(KEY_SITE_URL, currentUrl)
                .putBoolean(KEY_CUSTOM_URL, custom)
                .apply()
        }
        webView.loadUrl(currentUrl)
    }

    private fun promptForUrl() {
        val input = EditText(this).apply {
            setText(currentUrl)
            setSingleLine(true)
        }
        AlertDialog.Builder(this)
            .setTitle("GitHub Pages / Server URL")
            .setMessage("Enter the Inkwork Board Assist / Skydive URL:")
            .setView(input)
            .setPositiveButton("Open") { _, _ ->
                loadSiteUrl(input.text.toString(), save = true, custom = true)
            }
            .setNeutralButton("Reset Default") { _, _ ->
                loadSiteUrl(DEFAULT_FREEFALL_URL, save = true, custom = false)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun startLiveSpeech() {
        if (!trustedPage(webView.url)) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            liveSpeech.start()
        } else liveAudioPermission.launch(Manifest.permission.RECORD_AUDIO)
    }

    private fun deliverLiveSpeech(kind: String, text: String) {
        if (!::webView.isInitialized || !trustedPage(webView.url)) return
        val event = JSONObject.quote(kind)
        val message = JSONObject.quote(text)
        webView.evaluateJavascript("window.InkworkFreefall?.receiveNativeVoice($event,$message)", null)
    }

    private fun clearBackup() {
        runCatching { backupStream?.close() }
        backupStream = null
        backupFile?.delete()
        backupFile = null
    }

    private fun receiveBackup(payload: JSONObject) {
        if (choosingBackup) return
        try {
            when (payload.optString("action")) {
                "backup-begin" -> {
                    clearBackup()
                    backupExpected = payload.optInt("size")
                    require(backupExpected in 1..64 * 1024 * 1024)
                    backupWritten = 0
                    backupFile = File.createTempFile("inkwork-", ".sqlite", cacheDir)
                    backupStream = backupFile?.outputStream()?.buffered()
                }
                "backup-part" -> {
                    val stream = backupStream ?: return
                    val encoded = payload.optString("data")
                    require(encoded.length <= 32000)
                    val chunk = Base64.decode(encoded, Base64.NO_WRAP)
                    backupWritten += chunk.size
                    require(backupWritten <= backupExpected)
                    stream.write(chunk)
                }
                "backup-end" -> {
                    val stream = backupStream ?: return
                    require(backupWritten == backupExpected)
                    val name = payload.optString("name")
                    require(Regex("inkwork-backup-[0-9]{4}-[0-9]{2}-[0-9]{2}[.]sqlite").matches(name))
                    stream.close()
                    backupStream = null
                    choosingBackup = true
                    backupPicker.launch(name)
                }
            }
        } catch (_: Exception) {
            choosingBackup = false
            clearBackup()
            Toast.makeText(this, "Backup could not be prepared", Toast.LENGTH_SHORT).show()
        }
    }

    private fun triggerVoiceInput() {
        val hasAudio = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (hasAudio) {
            launchAndroidSpeechPrompt()
        } else {
            audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    private fun launchAndroidSpeechPrompt() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.US.toLanguageTag())
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak to Freefall (play, analyze, train, or studio)")
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        try {
            speechLauncher.launch(intent)
        } catch (_: Exception) {
            val input = EditText(this).apply {
                hint = "e.g. play best move, Nf3, train 10 games"
                setSingleLine(true)
            }
            AlertDialog.Builder(this)
                .setTitle("Freefall Voice / Text Command")
                .setMessage("No speech recognizer service found. Type a command for Freefall:")
                .setView(input)
                .setPositiveButton("Run") { _, _ ->
                    val text = input.text.toString().trim()
                    if (text.isNotEmpty()) deliverSpeechToWeb(text)
                }
                .setNegativeButton("Cancel", null)
                .show()
        }
    }

    private fun deliverSpeechToWeb(transcript: String) {
        if (!trustedPage(webView.url)) {
            loadSiteUrl(DEFAULT_FREEFALL_URL, save = true)
            Toast.makeText(this, "Open Freefall and try the mic again.", Toast.LENGTH_SHORT).show()
            return
        }
        val quoted = JSONObject.quote(transcript)
        val js = """
            (function(){
              var t = $quoted;
              if (window.InkworkFreefall && typeof window.InkworkFreefall.receiveSpeech === 'function') {
                if (location.hash !== '#freefall' && document.getElementById('freefall')) {
                  location.hash = '#freefall';
                }
                setTimeout(function(){ window.InkworkFreefall.receiveSpeech(t); }, 60);
                return 'inkwork';
              }
              if (window.BoardAssistFreefall && typeof window.BoardAssistFreefall.receiveSpeech === 'function') {
                window.BoardAssistFreefall.receiveSpeech(t);
                return 'assist';
              }
              return 'none';
            })();
        """.trimIndent()
        webView.evaluateJavascript(js) { res ->
            if (res == "\"none\"") {
                Toast.makeText(this, "Heard: $transcript", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun performPowerOff(reason: String) {
        runOnUiThread {
            if (isPoweringOff) return@runOnUiThread
            isPoweringOff = true
            liveSpeech.stop()
            tts?.stop()
            if (::webView.isInitialized) {
                runCatching {
                    webView.evaluateJavascript(
                        "try{window.InkworkFreefall?.emergencyStop?.();window.BoardAssistEmergencyOff?.();}catch(e){}",
                        null
                    )
                    webView.stopLoading()
                    webView.onPause()
                    webView.pauseTimers()
                }
            }
            Toast.makeText(this, reason, Toast.LENGTH_SHORT).show()
            finishAndRemoveTask()
        }
    }

    override fun onStop() {
        liveSpeech.stop()
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        if (pm != null && !pm.isInteractive) {
            performPowerOff("Phone turned off")
        }
        super.onStop()
    }

    override fun onDestroy() {
        if (powerReceiverRegistered) {
            powerReceiverRegistered = false
            runCatching { unregisterReceiver(powerOffReceiver) }
        }
        if (!choosingBackup) clearBackup()
        tts?.stop()
        tts?.shutdown()
        tts = null
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
