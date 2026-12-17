(function (global) {
  'use strict';

  class FreefallVoiceSession {
    constructor({ final, interim, state, interrupt }) {
      this.onFinal = final;
      this.onInterim = interim;
      this.onState = state;
      this.onInterrupt = interrupt;
      this.active = false;
    }

    start() {
      if (this.active) return;
      this.active = true;
      this.retryMs = 180;
      this.native = global.InkworkAndroidBridge;
      if (this.native?.startLiveSpeech) {
        this.onState('Connecting microphone');
        this.native.startLiveSpeech();
        return;
      }
      this.Recognition = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!this.Recognition) {
        if (this.native?.startSpeech) {
          this.singleNative = true;
          this.onState('Listening for one request');
          this.native.startSpeech();
        } else {
          this.stop('Speech recognition is unavailable. You can still type a command.');
        }
        return;
      }
      this.connect();
    }

    connect() {
      if (!this.active) return;
      const rec = new this.Recognition();
      const committed = new Set();
      this.recognition = rec;
      rec.lang = navigator.language || 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      this.onState('Connecting microphone');
      rec.onstart = () => { if (this.isCurrent(rec)) this.onState('Listening'); };
      rec.onspeechstart = () => { if (this.isCurrent(rec)) this.onInterrupt(); };
      rec.onresult = event => {
        if (!this.isCurrent(rec)) return;
        const partial = [];
        for (let i = event.resultIndex ?? 0; i < event.results.length; i++) {
          const result = event.results[i];
          const words = result[0]?.transcript?.trim();
          if (!words) continue;
          if (!result.isFinal) { partial.push(words); continue; }
          if (committed.has(i)) continue;
          committed.add(i);
          this.retryMs = 180;
          this.onFinal(words);
          if (!this.isCurrent(rec)) return;
        }
        this.onInterim(partial.join(' '));
      };
      rec.onerror = event => {
        if (!this.isCurrent(rec)) return;
        if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(event.error)) {
          this.stop('Microphone unavailable: ' + event.error);
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          this.retryMs = Math.min(this.retryMs * 2, 5000);
          this.onState('Reconnecting microphone');
        }
      };
      rec.onend = () => {
        if (!this.isCurrent(rec)) return;
        this.recognition = null;
        this.onInterim('');
        this.onState('Reconnecting microphone');
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.connect(), this.retryMs);
      };
      try { rec.start(); }
      catch { this.stop('Could not start the microphone. Try again.'); }
    }

    isCurrent(rec) { return this.active && this.recognition === rec; }

    nativeEvent(kind, text) {
      if (!this.active || !this.native) return;
      if (kind === 'final') {
        this.onInterim('');
        this.onFinal(text);
        if (this.singleNative) this.stop();
      } else if (kind === 'interim') this.onInterim(text);
      else if (kind === 'speech') this.onInterrupt();
      else if (kind === 'stopped') this.stop(text);
      else if (kind === 'state') this.onState(text);
    }

    stop(reason = '') {
      this.active = false;
      this.singleNative = false;
      clearTimeout(this.timer);
      const rec = this.recognition;
      this.recognition = null;
      if (rec) { try { rec.abort(); } catch {} }
      this.native?.stopLiveSpeech?.();
      this.native = null;
      this.onInterim('');
      this.onState(reason);
    }
  }

  global.FreefallVoiceSession = FreefallVoiceSession;
})(window);
