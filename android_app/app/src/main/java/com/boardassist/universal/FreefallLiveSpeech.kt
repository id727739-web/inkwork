package com.boardassist.universal

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.Locale

internal class FreefallLiveSpeech(
    private val context: Context,
    private val emit: (String, String) -> Unit
) : RecognitionListener {
    private val handler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var retry = 300L
    var active = false
        private set

    fun start() {
        if (active) return
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            emit("stopped", "No Android speech service is available. You can still type.")
            return
        }
        try {
            recognizer = SpeechRecognizer.createSpeechRecognizer(context).also { it.setRecognitionListener(this) }
            retry = 300L
            active = true
            listen()
        } catch (_: RuntimeException) {
            stop("Android could not start speech recognition.")
        }
    }

    private fun listen() {
        if (!active) return
        emit("state", "Connecting microphone")
        val request = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        try { recognizer?.startListening(request) }
        catch (_: RuntimeException) { stop("Android could not reopen the microphone.") }
    }

    fun stop(message: String = "") {
        val wasActive = active || recognizer != null
        active = false
        handler.removeCallbacksAndMessages(null)
        recognizer?.apply {
            cancel()
            destroy()
        }
        recognizer = null
        if (wasActive || message.isNotEmpty()) emit("stopped", message)
    }

    private fun repeat(delay: Long) {
        if (!active) return
        emit("state", "Reconnecting microphone")
        handler.removeCallbacksAndMessages(null)
        handler.postDelayed(::listen, delay)
    }

    override fun onReadyForSpeech(params: Bundle?) { if (active) emit("state", "Listening") }
    override fun onBeginningOfSpeech() { if (active) emit("speech", "") }
    override fun onEndOfSpeech() = Unit
    override fun onRmsChanged(rmsdB: Float) = Unit
    override fun onBufferReceived(buffer: ByteArray?) = Unit
    override fun onEvent(eventType: Int, params: Bundle?) = Unit

    private fun transcript(results: Bundle?) = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
        ?.firstOrNull()?.trim().orEmpty()

    override fun onPartialResults(partialResults: Bundle?) {
        if (active) emit("interim", transcript(partialResults))
    }

    override fun onResults(results: Bundle?) {
        if (!active) return
        val words = transcript(results)
        if (words.isNotEmpty()) emit("final", words)
        retry = 300L
        repeat(retry)
    }

    override fun onError(error: Int) {
        if (!active) return
        when (error) {
            SpeechRecognizer.ERROR_AUDIO, SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS,
            SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
                stop("Android could not use this microphone or speech language.")
            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> repeat(350L)
            else -> {
                retry = (retry * 2).coerceAtMost(6000L)
                repeat(retry)
            }
        }
    }
}
