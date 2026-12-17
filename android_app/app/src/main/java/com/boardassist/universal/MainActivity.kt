package com.boardassist.universal

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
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
import org.json.JSONObject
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
    private var currentUrl = DEFAULT_ASSIST_URL
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pendingWebPermission: PermissionRequest? = null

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
            if (granted) {
                pending.grant(pending.resources)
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

    inner class AndroidSpeechBridge {
        @JavascriptInterface
        fun startSpeech() {
            runOnUiThread { triggerVoiceInput() }
        }

        @JavascriptInterface
        fun isSpeechAvailable(): Boolean = true

        @JavascriptInterface
        fun speak(text: String?) {
            val msg = text?.trim().orEmpty()
            if (msg.isNotEmpty() && ttsReady) {
                runOnUiThread {
                    tts?.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "inkwork_ff")
                }
            }
        }
    }

    private fun dp(v: Float): Int = (v * resources.displayMetrics.density).roundToInt()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        currentUrl = prefs.getString(KEY_SITE_URL, DEFAULT_ASSIST_URL) ?: DEFAULT_ASSIST_URL

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(7, 13, 26))
        }

        topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.rgb(15, 23, 42))
            setPadding(dp(12f), dp(8f), dp(12f), dp(8f))
        }

        statusLabel = TextView(this).apply {
            text = "♞ Inkwork GitHub"
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.rgb(248, 250, 252))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        fun makeChip(label: String, bg: Int, onClick: () -> Unit): TextView {
            return TextView(this).apply {
                text = label
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.rgb(248, 250, 252))
                setBackgroundColor(bg)
                setPadding(dp(10f), dp(6f), dp(10f), dp(6f))
                val lp = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
                lp.leftMargin = dp(6f)
                layoutParams = lp
                setOnClickListener { onClick() }
            }
        }

        val assistBtn = makeChip("Assist", Color.rgb(34, 197, 94)) {
            loadSiteUrl(DEFAULT_ASSIST_URL, save = true)
        }
        val freefallBtn = makeChip("Freefall", Color.rgb(16, 185, 129)) {
            loadSiteUrl(DEFAULT_FREEFALL_URL, save = true)
        }
        val inkBtn = makeChip("Inkwork", Color.rgb(59, 130, 246)) {
            loadSiteUrl(DEFAULT_INKWORK_URL, save = true)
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

        topBar.addView(statusLabel)
        topBar.addView(assistBtn)
        topBar.addView(freefallBtn)
        topBar.addView(inkBtn)
        topBar.addView(speakBtn)
        topBar.addView(urlBtn)
        topBar.addView(reloadBtn)
        topBar.addView(toggleBarBtn)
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
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        }

        webView.addJavascriptInterface(AndroidSpeechBridge(), "InkworkAndroidBridge")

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

            override fun onPermissionRequest(request: PermissionRequest?) {
                val req = request ?: return
                runOnUiThread {
                    val wantsAudio = req.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (!wantsAudio) {
                        req.grant(req.resources)
                        return@runOnUiThread
                    }
                    val hasAudio = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (hasAudio) {
                        req.grant(req.resources)
                    } else {
                        pendingWebPermission = req
                        audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                statusLabel.text = "♞ Loading GitHub…"
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                val host = try { Uri.parse(url).host ?: "GitHub" } catch (_: Exception) { "GitHub" }
                statusLabel.text = "♞ $host"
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

        loadSiteUrl(currentUrl, save = false)
    }

    private fun loadSiteUrl(url: String, save: Boolean) {
        currentUrl = url.trim().ifEmpty { DEFAULT_ASSIST_URL }
        if (save) {
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                .putString(KEY_SITE_URL, currentUrl)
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
            .setMessage("Enter the Inkwork Board Assist URL:")
            .setView(input)
            .setPositiveButton("Open") { _, _ ->
                loadSiteUrl(input.text.toString(), save = true)
            }
            .setNeutralButton("Reset Default") { _, _ ->
                loadSiteUrl(DEFAULT_ASSIST_URL, save = true)
            }
            .setNegativeButton("Cancel", null)
            .show()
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

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        tts = null
        webView.destroy()
        super.onDestroy()
    }
}
