/* Inkwork Freefall Web Agent — Voice & text controller for Chess Play, Live Training & Studio */
(function (global) {
  'use strict';

  const FILES = 'abcdefgh';
  const PIECE_WORDS = {
    pawn: 'p', knight: 'n', horse: 'n', horsey: 'n',
    bishop: 'b', rook: 'r', castle: 'r', tower: 'r',
    queen: 'q', king: 'k'
  };
  const UNICODE = {
    wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
    bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚'
  };

  class InkworkFreefallUI {
    constructor(root, deps) {
      this.root = root;
      this.deps = deps || {};
      this.mounted = false;
      this.selectedSq = null;
      this.legalTargets = [];
      this.arrow = null;
      this.trainingPinned = false;
      this.voiceQueue = [];
      this._pollTimer = null;
      this._sqNodes = null;
      this._arrowNodes = null;
      this._lastArrowSig = '';
      this._aureliaProfile = global.BOARD_ASSIST_DATA?.profile || null;
      this._aureliaWorker = null;
      this._aureliaSeq = 0;
      this._aureliaPending = new Map();
      this._aureliaAutoTimer = null;
      this._aureliaAutoOn = false;
      this.voice = new global.FreefallVoiceSession({
        final: text => this._queueSpeech(text),
        interim: text => { this.root.querySelector('#ff-live-transcript').textContent = text; },
        state: text => this._voiceState(text),
        interrupt: () => this._stopSpeaking()
      });
    }

    _lab() {
      return this.deps.getChessLab ? this.deps.getChessLab() : null;
    }

    async _ensureLabMounted() {
      const lab = this._lab();
      if (!lab) return null;
      if (!lab.mounted) {
        await lab.mount();
      } else if (lab.trainerReady) {
        await lab.trainerReady;
      }
      return lab;
    }

    mount() {
      if (this.mounted || !this.root) return;
      this.mounted = true;
      this.root.innerHTML = `
        <div class="ff-shell">
          <header class="ff-hero">
            <div class="ff-hero-id">
              <img src="assist/icons/emblem.png" alt="Skydive Freefall" class="ff-emblem">
              <div>
                <h1>Skydive · Freefall</h1>
                <p>Powered by GitHub Aurelia Self Engine — zero on-phone AI models, clean smooth mobile moves.</p>
              </div>
            </div>
            <div class="ff-hero-badges">
              <span class="ff-pill" id="ff-web-status">Ready</span>
              <span class="ff-pill green" id="ff-aurelia-pill">Aurelia Gen 1</span>
              <span class="ff-pill" id="ff-web-train-pill">Brain Gen 1</span>
              <button type="button" class="ff-emergency-off" id="ff-emergency-off" title="Emergency stop &amp; power off">⏻ Power Off</button>
            </div>
          </header>

          <div class="ff-grid">
            <div class="ff-panel ff-console-panel">
              <div class="ff-panel-head">
                <h2>Command &amp; Speech Console</h2>
                <span class="ff-muted">Voice or text</span>
              </div>

              <div class="ff-input-row">
                <input id="ff-web-input" type="text" placeholder="Tell Freefall anything: e.g. 'play best move', 'knight to f3', 'start training', 'train 10 games', 'play magnus'…" autocomplete="off">
                <button type="button" class="button primary" id="ff-web-run">Run</button>
                <button type="button" class="button secondary ff-mic-btn" id="ff-web-mic" aria-pressed="false" title="Start or stop live voice">Start live voice</button>
              </div>

              <p id="ff-live-transcript" class="ff-live-transcript" aria-label="Live transcript"></p>
              <div class="ff-chips" id="ff-web-chips">
                <button type="button" class="ff-chip" data-cmd="play best move">▶ Play best move</button>
                <button type="button" class="ff-chip" data-cmd="analyze">🔍 Analyze</button>
                <button type="button" class="ff-chip" data-cmd="Nf3">♞ Play Nf3</button>
                <button type="button" class="ff-chip" data-cmd="castle kingside">♜ Castle O-O</button>
                <button type="button" class="ff-chip" id="ff-auto-play" aria-pressed="false">Start Auto Play</button>
                <button type="button" class="ff-chip" data-cmd="start training">🧠 Start training</button>
                <button type="button" class="ff-chip" data-cmd="stop training">⏸ Stop training</button>
                <button type="button" class="ff-chip" data-cmd="train 10 games">🚀 Train 10 games</button>
                <button type="button" class="ff-chip" data-cmd="training status">📊 Brain stats</button>
                <button type="button" class="ff-chip" data-cmd="new game">↻ New game</button>
                <button type="button" class="ff-chip" data-cmd="play magnus">🏆 Play Magnus</button>
                <button type="button" class="ff-chip" data-cmd="open trading tower">📈 Trading Tower</button>
                <button type="button" class="ff-chip" data-cmd="trading status">💹 Trading status</button>
                <button type="button" class="ff-chip" data-cmd="make writing smaller">✍ Smaller writing</button>
              </div>

              <details class="ff-ai-box">
                <summary>AI model and screen context</summary>
                <div class="ff-ai-grid">
                  <label>Provider
                    <select id="ff-web-provider">
                      <option value="local" selected>Local Smart Agent (Instant Chess + Train + Studio)</option>
                      <option value="gemini">Google Gemini (needs API key)</option>
                      <option value="openai">OpenAI (needs API key)</option>
                      <option value="openrouter">OpenRouter (needs API key)</option>
                      <option value="claude">Claude (needs Anthropic API key)</option>
                    </select>
                  </label>
                  <label>API Key (session only)
                    <input id="ff-web-apikey" type="password" placeholder="Optional key for open chat" autocomplete="off">
                  </label>
                </div>
                <div class="ff-context-actions">
                  <button type="button" class="button secondary ff-sm" id="ff-screen-capture">Capture screen</button>
                  <button type="button" class="button secondary ff-sm" id="ff-screen-attach">Attach screenshot</button>
                  <input type="file" id="ff-screen-file" accept="image/png,image/jpeg,image/webp" hidden>
                  <button type="button" class="text-button" id="ff-screen-clear" hidden>Remove image</button>
                </div>
                <p id="ff-screen-note" class="ff-muted" role="status">One selected image goes to your chosen model with your next question.</p>
                <button type="button" class="button secondary ff-sm" id="ff-ai-apply" hidden></button>
                <label class="ff-voice-reply-row" style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.88rem;cursor:pointer;">
                  <input id="ff-web-tts" type="checkbox">
                  <span>Speak replies aloud (TTS)</span>
                </label>
              </details>

              <div id="ff-phone-fleet" class="ff-fleet"></div>

              <div class="ff-log-head">
                <strong>Activity Log</strong>
                <button type="button" class="text-button" id="ff-web-backup">Download all data</button>
                <button type="button" class="text-button" id="ff-web-clear-log">Clear history</button>
              </div>
              <div class="ff-log" id="ff-web-log" aria-live="polite"></div>
            </div>

            <div class="ff-side">
              <div class="ff-panel ff-board-panel">
                <div class="ff-panel-head">
                  <div>
                    <h2 id="ff-board-opp">Magnus Carlsen (2850)</h2>
                    <small id="ff-board-status" class="ff-muted">White to move</small>
                  </div>
                  <div class="ff-board-btns">
                    <button type="button" class="button secondary ff-sm" id="ff-btn-hint">Hint</button>
                    <button type="button" class="button secondary ff-sm" id="ff-btn-undo">Undo</button>
                    <button type="button" class="button secondary ff-sm" id="ff-btn-flip">Flip</button>
                    <button type="button" class="button secondary ff-sm" id="ff-btn-new">New</button>
                  </div>
                </div>

                <div class="ff-board-wrap">
                  <div class="ff-board" id="ff-web-board"></div>
                  <svg class="ff-arrows" id="ff-web-arrows" viewBox="0 0 800 800" aria-hidden="true"></svg>
                </div>

                <div class="ff-fen-row">
                  <span id="ff-web-opening" class="ff-opening">Starting Position</span>
                  <span id="ff-web-eval" class="ff-eval">Eval 0.00</span>
                </div>
              </div>

              <div class="ff-panel ff-train-panel">
                <div class="ff-panel-head">
                  <h2>Live Neural Training</h2>
                  <span class="ff-pill" id="ff-train-state-badge">Standby</span>
                </div>
                <div class="ff-stats-grid">
                  <div class="ff-stat"><span>Games Trained</span><strong id="ff-tr-games">0</strong></div>
                  <div class="ff-stat"><span>Brain Elo</span><strong id="ff-tr-elo">1280</strong></div>
                  <div class="ff-stat"><span>Neural Loss</span><strong id="ff-tr-loss">0.250</strong></div>
                  <div class="ff-stat"><span>Opening Book</span><strong id="ff-tr-book">0</strong></div>
                </div>
                <div class="ff-train-controls">
                  <select id="ff-tr-mix" aria-label="Training mix">
                    <option value="all" selected>All Coaches &amp; Bots</option>
                    <option value="pro">Pro Grandmasters</option>
                    <option value="coaches">Chess.com Coaches</option>
                    <option value="brain-self">Brain Self-Play</option>
                  </select>
                  <select id="ff-tr-speed" aria-label="Training speed">
                    <option value="normal">Normal</option>
                    <option value="fast" selected>Fast</option>
                    <option value="turbo">Turbo</option>
                  </select>
                  <button type="button" class="button primary ff-sm" id="ff-tr-toggle">Start Training</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      this._bindEvents();
      this._initAurelia();
      global.FreefallArchive.latest(40).then(entries => {
        for (const entry of entries.reverse()) this._renderLog(entry.kind, entry.text, entry.at, true);
      }).catch(() => this._setStatus('Saved conversation is unavailable', false));
      addEventListener('pagehide', () => this.stopVoice());
      document.addEventListener('visibilitychange', () => { if (document.hidden && this.voice.active) this.stopVoice(); });
      if (global.InkworkPhoneFleet) {
        this.fleet = new global.InkworkPhoneFleet(this.root.querySelector('#ff-phone-fleet'), {
          ownerSession: this.deps.ownerSession, signIn: this.deps.ownerSignIn,
          speech: callback => this.startVoice(callback),
          plan: (command, signal) => this._planPhone(command, signal)
        });
      }
      this._log('system', 'Freefall ready. Speak or type any chess, training, or studio command.');
      this._ensureLabMounted().then(() => this.refresh());
    }

    show() {
      if (!this.mounted) this.mount();
      this.fleet?.acceptLink();
      this.fleet?.refresh();
      this._ensureLabMounted().then(() => this.refresh());
      if (!this._pollTimer) {
        this._pollTimer = setInterval(() => {
          if (!this.root.hidden) this.refresh();
        }, 750);
      }
    }

    hide() {
      if (this._pollTimer) {
        clearInterval(this._pollTimer);
        this._pollTimer = null;
      }
    }

    _bindEvents() {
      const q = id => this.root.querySelector('#' + id);
      q('ff-emergency-off')?.addEventListener('click', () => this.emergencyStop());
      q('ff-web-run').addEventListener('click', () => this.runCommand(q('ff-web-input').value));
      q('ff-web-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.runCommand(q('ff-web-input').value);
        }
      });
      q('ff-web-mic').addEventListener('click', () => this.startVoice());
      q('ff-screen-capture').addEventListener('click', () => this._attachScreen(() => global.FreefallScreen.capture(), 'Screen capture'));
      q('ff-screen-attach').addEventListener('click', () => q('ff-screen-file').click());
      q('ff-screen-file').addEventListener('change', event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) this._attachScreen(() => global.FreefallScreen.fromFile(file), 'Screenshot');
      });
      q('ff-screen-clear').addEventListener('click', () => this._setAttachment(null));
      q('ff-ai-apply').addEventListener('click', () => {
        if (this.proposedView) location.hash = '#' + this.proposedView;
        this._showProposal(null);
      });
      q('ff-web-backup').addEventListener('click', async () => {
        const button = q('ff-web-backup');
        button.disabled = true;
        try { await this.deps.downloadBackup(); }
        finally { button.disabled = false; }
      });
      q('ff-web-clear-log').addEventListener('click', async () => {
        if (!confirm('Delete the saved Freefall conversation on this device?')) return;
        try {
          await global.FreefallArchive.clear();
          q('ff-web-log').replaceChildren();
        } catch { this._setStatus('Could not clear the conversation', false); }
      });
      for (const chip of this.root.querySelectorAll('#ff-web-chips [data-cmd]')) {
        chip.addEventListener('click', () => {
          const cmd = chip.getAttribute('data-cmd') || '';
          q('ff-web-input').value = cmd;
          this.runCommand(cmd);
        });
      }
      q('ff-auto-play').addEventListener('click', () => this.setPracticeAutoPlay());
      q('ff-btn-hint').addEventListener('click', () => this.runCommand('analyze'));
      q('ff-btn-undo').addEventListener('click', () => this.runCommand('undo'));
      q('ff-btn-flip').addEventListener('click', () => this.runCommand('flip board'));
      q('ff-btn-new').addEventListener('click', () => this.runCommand('new game'));

      q('ff-tr-toggle').addEventListener('click', async () => {
        const lab = await this._ensureLabMounted();
        if (!lab) return;
        const on = !(this.trainingPinned && lab.trainer.running);
        this._setTrainingActive(on, lab);
      });
      q('ff-tr-mix').addEventListener('change', async e => {
        const lab = await this._ensureLabMounted();
        if (lab) lab.trainer.setMix(e.target.value);
      });
      q('ff-tr-speed').addEventListener('change', async e => {
        const lab = await this._ensureLabMounted();
        if (lab) lab.trainer.setSpeed(e.target.value);
      });

      const keyInput = q('ff-web-apikey');
      try {
        keyInput.value = sessionStorage.getItem('inkwork.freefall.apikey') || '';
      } catch {}
      keyInput.addEventListener('input', () => {
        try { sessionStorage.setItem('inkwork.freefall.apikey', keyInput.value.trim()); } catch {}
      });
    }

    async setPracticeAutoPlay(enabled) {
      this.mount();
      const lab = await this._ensureLabMounted();
      if (!lab) return;
      const next = enabled ?? !(this._aureliaAutoOn || lab.autoPlay);
      this._stopAureliaAuto();
      if (next) {
        if (lab.playChess.isGameOver() || lab.playRecorded) lab._startNewPlayGame(true);
        if (global.AureliaEngine) {
          this._startAureliaAuto(lab);
        } else {
          lab._startAutoPlay();
        }
      } else {
        lab._stopAutoPlay();
      }
      this.refresh();
      return this._reply(next ? 'Auto Play started with Aurelia Self Engine.' : 'Practice Auto Play stopped.',
        next ? 'Auto Play on' : 'Auto Play off');
    }

    _initAurelia() {
      const applyProfile = (prof) => {
        if (!prof || typeof prof !== 'object') return;
        this._aureliaProfile = prof;
        const pill = this.root?.querySelector('#ff-aurelia-pill');
        if (pill) pill.textContent = `Aurelia Gen ${prof.generation || 1} · GitHub`;
        if (this._aureliaWorker) {
          try { this._aureliaWorker.postMessage({ cmd: 'profile', profile: prof }); } catch {}
        }
      };
      if (this._aureliaProfile) applyProfile(this._aureliaProfile);
      const urls = [
        'assist/data/engine_profile.json',
        'https://raw.githubusercontent.com/id727739-web/inkwork/main/assist/data/engine_profile.json'
      ];
      (async () => {
        for (const u of urls) {
          try {
            const r = await fetch(u + '?_t=' + Date.now(), { cache: 'no-store' });
            if (r.ok) { applyProfile(await r.json()); break; }
          } catch {}
        }
      })();
      if (typeof Worker !== 'undefined' && location.protocol !== 'file:' && !this._aureliaWorker) {
        try {
          const w = new Worker('assist/js/engine-worker.js');
          w.onmessage = (ev) => {
            const d = ev.data || {};
            if (d.type === 'ready' || d.type === 'profile-ack' || d.type === 'progress') return;
            const p = this._aureliaPending.get(d.jobId);
            if (!p) return;
            this._aureliaPending.delete(d.jobId);
            if (d.type === 'error') p.reject(new Error(d.error || 'Aurelia worker error'));
            else p.resolve(d.result);
          };
          w.onerror = () => {
            for (const [, p] of this._aureliaPending) p.reject(new Error('worker error'));
            this._aureliaPending.clear();
            this._aureliaWorker = null;
          };
          this._aureliaWorker = w;
          if (this._aureliaProfile) w.postMessage({ cmd: 'profile', profile: this._aureliaProfile });
        } catch {}
      }
    }

    _callAurelia(fen, choose = false, opts = {}) {
      const profile = this._aureliaProfile || global.AureliaEngine?.DEFAULT_PROFILE;
      const payload = {
        cmd: 'analyze',
        choose: !!choose,
        fen,
        style: opts.style || 'Human',
        profile,
        maxDepth: opts.maxDepth || 3,
        movetimeMs: opts.movetimeMs || 280,
        multiPv: opts.multiPv || 3,
        useBook: opts.useBook !== false
      };
      if (this._aureliaWorker) {
        const jobId = ++this._aureliaSeq;
        return new Promise((resolve, reject) => {
          this._aureliaPending.set(jobId, { resolve, reject });
          try { this._aureliaWorker.postMessage({ ...payload, jobId }); }
          catch (err) { this._aureliaPending.delete(jobId); reject(err); }
        });
      }
      if (global.AureliaEngine) {
        return Promise.resolve(
          choose ? global.AureliaEngine.chooseMove(fen, payload) : global.AureliaEngine.analyze(fen, payload)
        );
      }
      return Promise.resolve(null);
    }

    _startAureliaAuto(lab) {
      this._aureliaAutoOn = true;
      const step = async () => {
        if (!this._aureliaAutoOn || !lab || lab.playChess.isGameOver()) {
          this._aureliaAutoOn = false;
          this.refresh();
          return;
        }
        const fen = lab.playChess.fen();
        const res = await this._callAurelia(fen, true, { style: 'Human', maxDepth: 3, movetimeMs: 220, multiPv: 3 }).catch(() => null);
        if (!this._aureliaAutoOn || lab.playChess.fen() !== fen) return;
        const uci = res?.move;
        if (uci) {
          const mvObj = { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) };
          const legal = lab.playChess.moves({ verbose: true }).find(m => m.from === mvObj.from && m.to === mvObj.to && (!mvObj.promotion || m.promotion === mvObj.promotion));
          if (legal) {
            this.arrow = { from: legal.from, to: legal.to };
            lab.playChess.move(legal);
            lab.lastPlayMove = legal;
            lab._renderPlayBoard?.();
            this.refresh();
          }
        }
        if (this._aureliaAutoOn && !lab.playChess.isGameOver()) {
          this._aureliaAutoTimer = setTimeout(step, 520);
        } else {
          this._aureliaAutoOn = false;
          this.refresh();
        }
      };
      this._aureliaAutoTimer = setTimeout(step, 180);
    }

    _stopAureliaAuto() {
      this._aureliaAutoOn = false;
      if (this._aureliaAutoTimer) {
        clearTimeout(this._aureliaAutoTimer);
        this._aureliaAutoTimer = null;
      }
    }

    emergencyStop() {
      this._stopAureliaAuto();
      this.stopVoice();
      this._stopSpeaking();
      this.hide();
      const lab = this._lab();
      if (lab) {
        lab._stopAutoPlay?.();
        this._setTrainingActive(false, lab);
      }
      if (this._aureliaWorker) {
        try { this._aureliaWorker.terminate(); } catch {}
        this._aureliaWorker = null;
      }
      this.fleet?.goOffline?.();
      this._setStatus('Power Off', false);
      this._log('system', 'Emergency power off activated.');
      try { global.InkworkAndroidBridge?.powerOff?.(); } catch {}
      return 'Powered off.';
    }

    _setTrainingActive(on, lab) {
      this.trainingPinned = !!on;
      lab.trainer.setRunning(!!on);
      lab.trainer.setSuspended(!on && (lab.root.hidden || lab.subtab !== 'arena'));
      this.refresh();
    }

    _log(kind, text) {
      const entry = { kind, text: String(text), at: Date.now() };
      this._renderLog(entry.kind, entry.text, entry.at);
      if (kind === 'user' || kind === 'agent') {
        global.FreefallArchive.add(entry).catch(() => this._setStatus('Could not save this conversation entry', false));
      }
    }

    _renderLog(kind, text, at, historical = false) {
      const box = this.root?.querySelector('#ff-web-log');
      if (!box || historical && box.children.length >= 40) return;
      const item = document.createElement('div');
      item.className = 'ff-log-item ff-log-' + kind;
      const stamp = new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      item.innerHTML = `<span class="ff-log-time">${stamp}</span><span class="ff-log-text"></span>`;
      item.querySelector('.ff-log-text').textContent = text;
      if (historical) box.append(item);
      else box.prepend(item);
      while (box.children.length > 40) box.lastElementChild.remove();
    }

    _setStatus(text, ok = true) {
      const el = this.root?.querySelector('#ff-web-status');
      if (!el) return;
      el.textContent = text;
      el.className = 'ff-pill ' + (ok ? 'green' : 'warn');
    }

    _normalizeSpeech(text) {
      const files = { alpha: 'a', alfa: 'a', bravo: 'b', beta: 'b', charlie: 'c', delta: 'd', echo: 'e', foxtrot: 'f', golf: 'g', hotel: 'h' };
      const ranks = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8' };
      const toks = String(text || '').trim().split(/\s+/);
      const out = [];
      for (let i = 0; i < toks.length; i++) {
        const a = toks[i].replace(/[,!?]+$/, '').toLowerCase();
        const f = files[a] || (a.length === 1 && FILES.includes(a) ? a : null);
        if (f && i + 1 < toks.length) {
          const b = toks[i + 1].replace(/[,.!?]+$/, '').toLowerCase();
          const r = ranks[b] || b;
          if (/^[1-8]$/.test(r)) {
            out.push(f + r);
            i++;
            continue;
          }
        }
        out.push(toks[i]);
      }
      return out.join(' ');
    }

    _resolveChessMove(text, chess) {
      const norm = this._normalizeSpeech(text);
      const low = norm.toLowerCase().trim();
      const legal = chess.moves({ verbose: true });
      if (!legal.length) return null;

      if (/\bcastle\s+(?:queen\s*side|long)\b/i.test(low) || /\b(?:O-O-O|0-0-0)\b/.test(norm)) {
        return legal.find(m => m.flags.includes('q')) || null;
      }
      if (/\bcastle(?:\s+(?:king\s*side|short))?\b/i.test(low) || /\b(?:O-O|0-0)\b/.test(norm)) {
        return legal.find(m => m.flags.includes('k')) || legal.find(m => m.flags.includes('q')) || null;
      }

      const uciMatch = low.match(/\b([a-h][1-8])\s*(?:to|->|-|\s)?\s*([a-h][1-8])\s*([qrbn])?\b/);
      if (uciMatch) {
        const promo = uciMatch[3] || '';
        const found = legal.find(m => m.from === uciMatch[1] && m.to === uciMatch[2] && (!promo || m.promotion === promo));
        if (found) return found;
      }

      const cleanedSan = norm.replace(/^(?:play|move|chess)\s+/i, '').replace(/[.!?]+$/, '').trim();
      const hasPieceWord = Object.keys(PIECE_WORDS).some(w => new RegExp('\\b' + w + '\\b', 'i').test(low));
      if (!hasPieceWord) {
        const exact = legal.find(m => m.san.replace(/[+#]/g, '').toLowerCase() === cleanedSan.toLowerCase());
        if (exact) return exact;
      }

      const sqMatch = low.match(/\b([a-h][1-8])\b/);
      if (sqMatch) {
        let pieceFilter = null;
        for (const [word, code] of Object.entries(PIECE_WORDS)) {
          if (new RegExp('\\b' + word + '\\b', 'i').test(low)) {
            pieceFilter = code;
            break;
          }
        }
        const wantCap = /\b(?:take|takes|capture|captures)\b/i.test(low);
        const matches = legal.filter(m =>
          m.to === sqMatch[1] &&
          (!pieceFilter || m.piece === pieceFilter) &&
          (!wantCap || m.captured)
        );
        if (matches.length) return matches.find(m => !m.promotion || m.promotion === 'q') || matches[0];
      }
      return null;
    }

    _speakReply(text) {
      const ttsOn = !!this.root?.querySelector('#ff-web-tts')?.checked;
      if (!ttsOn || !text) return;
      const clean = String(text).replace(/[·→]/g, ' ').slice(0, 220);
      this.lastSpoken = { text: clean.toLowerCase(), until: Date.now() + 12000 };
      if (global.InkworkAndroidBridge && typeof global.InkworkAndroidBridge.speak === 'function') {
        try { global.InkworkAndroidBridge.speak(clean); return; } catch {}
      }
      if (global.speechSynthesis && typeof global.SpeechSynthesisUtterance === 'function') {
        try {
          global.speechSynthesis.cancel();
          const u = new global.SpeechSynthesisUtterance(clean);
          u.lang = 'en-US';
          global.speechSynthesis.speak(u);
        } catch {}
      }
    }

    _reply(text, statusText = null, ok = true) {
      if (statusText !== null) this._setStatus(statusText, ok);
      this._log('agent', text);
      this._speakReply(text);
      return text;
    }

    async _runQuickTrainingBatch(lab, count, signal) {
      const n = Math.max(1, Math.min(100, count));
      let played = 0;
      const startGames = lab.trainer.brain.gamesTrained;
      for (let i = 0; i < n && !signal?.aborted; i++) {
        const g = lab.trainer._createGameSlot();
        let plies = 0;
        while (!g.chess.isGameOver() && plies < 90) {
          const bot = g.chess.turn() === 'w' ? g.white : g.black;
          const mv = lab.trainer.brain.chooseBotMove(g.chess, bot, 'arena', 45);
          if (!mv) break;
          const info = lab.trainer.brain.extractFeatures(g.chess);
          g.trajectory.push({ turn: g.chess.turn(), feats: info.feats, posVec: info.posVec });
          g.chess.move(mv);
          plies++;
        }
        let resW = 0;
        if (g.chess.isCheckmate()) resW = g.chess.turn() === 'w' ? -1 : 1;
        lab.trainer.brain.learnFromGame(g.trajectory, resW, g.white.id, g.black.id, g.chess.history().slice(0, 10));
        played++;
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      await lab.trainer.saveToStorage();
      lab._refreshStats?.();
      this.refresh();
      const delta = lab.trainer.brain.gamesTrained - startGames;
      return `Trained ${played} games (+${delta} total · Brain Elo ${Math.round(lab.trainer.brain.elo)}).`;
    }

    _setAttachment(image, label = '') {
      this.screenAttachment = image;
      this.root.querySelector('#ff-screen-clear').hidden = !image;
      this.root.querySelector('#ff-screen-note').textContent = image
        ? label + ' attached. Ask what you want to find or understand.'
        : 'One selected image goes to your chosen model with your next question.';
    }

    async _attachScreen(take, label) {
      try { this._setAttachment(await take(), label); }
      catch (error) {
        this.root.querySelector('#ff-screen-note').textContent = error.name === 'NotAllowedError'
          ? 'Screen sharing was canceled.' : error.message;
      }
    }

    _showProposal(view) {
      const button = this.root.querySelector('#ff-ai-apply');
      const labels = { workspace: 'Handwriting', samples: 'My handwriting', chess: 'Chess Lab',
        freefall: 'Freefall', assist: 'Board Assist' };
      this.proposedView = view;
      button.hidden = !view;
      button.textContent = view ? 'Open ' + labels[view] : '';
      if (view) button.closest('details').open = true;
    }

    async _planPhone(command, signal) {
      const provider = this.root.querySelector('#ff-web-provider').value;
      const key = this.root.querySelector('#ff-web-apikey').value.trim();
      if (provider === 'local' || !key || signal?.aborted) return null;
      const result = await global.FreefallScreen.ask({ provider, key, command: command.slice(0, 1200),
        context: 'One paired Inkwork phone selected by its owner.', signal, phoneMode: true });
      return result.phoneAction;
    }

    async _answerModel(command, signal) {
      if (this.modelBusy) return this._reply('Freefall is already answering a question.', 'Working');
      const provider = this.root.querySelector('#ff-web-provider').value;
      const key = this.root.querySelector('#ff-web-apikey').value.trim();
      if (provider === 'local' || !key) {
        this.root.querySelector('.ff-ai-box').open = true;
        return this._reply('Choose a model and enter its session API key for open questions or screen analysis. Local Inkwork commands are ready.', 'Choose model', false);
      }
      this.modelBusy = true;
      const image = this.screenAttachment;
      this._setStatus(image ? 'Reading selected image' : 'Thinking');
      this._showProposal(null);
      try {
        const labels = Array.from(document.querySelectorAll('.tabs a')).filter(link => link.getClientRects().length)
          .map(link => link.textContent.trim()).join(', ');
        const answer = await global.FreefallScreen.ask({ provider, key, command: command.slice(0, 2000),
          context: 'Inkwork tabs available here: ' + labels, image, signal });
        if (signal?.aborted) return;
        if (image && image === this.screenAttachment) this._setAttachment(null);
        this._showProposal(answer.navigate);
        return this._reply(answer.message, answer.navigate ? 'Action ready to review' : 'Ready');
      } catch (error) {
        if (signal?.aborted) return;
        return this._reply(error.name === 'TimeoutError' ? 'The model timed out. Try again.' : error.message, 'Model unavailable', false);
      } finally { this.modelBusy = false; }
    }

    async runCommand(raw, { spoken = false, signal } = {}) {
      const cmd = String(raw || '').trim();
      if (!cmd) return;
      this._log('user', cmd);
      const inputEl = this.root?.querySelector('#ff-web-input');
      if (inputEl && inputEl.value.trim() === cmd) inputEl.value = '';

      const low = cmd.toLowerCase().replace(/[.!?]+$/, '').trim()
        .replace(/^(?:please\s+|hey\s+freefall[,\s]+|freefall[,\s]+|can\s+you\s+)+/, '').trim();
      if (this.screenAttachment || /^(?:what|where|why|how|which|who|when|describe|explain|tell me|can i)\b/u.test(low) &&
          !/^(?:what can you do|what'?s the best move|who is winning)\b/u.test(low)) {
        return this._answerModel(cmd, signal);
      }
      const lab = await this._ensureLabMounted();
      if (signal?.aborted) return;
      if (spoken && lab?.botThinking &&
          /^(?:(?:play|move|capture|take|castle)\b|[a-h][1-8]|[kqrbn][a-h][1-8]|pawn\b|knight\b|bishop\b|rook\b|queen\b|king\b)/iu.test(low)) {
        this._setStatus('Waiting for the coach');
        const deadline = Date.now() + 8000;
        while (lab.botThinking && !signal?.aborted && Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 75));
        }
        if (signal?.aborted) return;
        if (lab.botThinking) return this._reply('The coach is still thinking. Repeat the move when it is your turn.', 'Coach thinking');
      }


      if (low === 'help' || low === 'commands' || low.includes('what can you do')) {
        return this._reply(
          'Commands: play best move, Nf3, knight to f3, castle kingside, analyze, auto play on/off, new game, undo, flip, resign, play magnus, play brain, play as black, start training, stop training, train 10 games, turbo training, training status, open assist/chess/handwriting, write <text>.',
          'Ready'
        );
      }

      // 1. Training commands
      const trainBatchMatch = low.match(/\btrain\s+(\d{1,3})\s+games?\b/);
      if (trainBatchMatch && lab) {
        const count = Number(trainBatchMatch[1]);
        this._setStatus(`Training ${count} games…`);
        const msg = await this._runQuickTrainingBatch(lab, count, signal);
        if (signal?.aborted) return;
        return this._reply(msg, 'Training complete');
      }

      if (lab && (/\b(?:turbo|fast|normal)\s+train(?:ing)?\b/.test(low) || /\b(?:training\s+speed|speed)\s+(turbo|fast|normal)\b/.test(low))) {
        const m = low.match(/\b(turbo|fast|normal)\b/);
        const spd = m ? m[1] : 'fast';
        lab.trainer.setSpeed(spd);
        this._setTrainingActive(true, lab);
        return this._reply(`Training speed set to ${spd} and running (${lab.trainer.mix}).`, `Training (${spd})`);
      }

      const concMatch = low.match(/\b(?:concurrency|threads|slots|parallel)\s+(\d{1,3})\b/);
      if (concMatch && lab) {
        const count = Number(concMatch[1]);
        lab.trainer.setConcurrency(count);
        this.refresh();
        return this._reply(`Training concurrency set to ${lab.trainer.targetCount} parallel games.`, 'Updated');
      }

      if (lab && /^(?:reset|wipe|clear)\s+(?:the\s+)?brain$/u.test(low)) {
        if (!confirm('Reset the neural brain saved on this device?')) return this._reply('Brain reset canceled.');
        await lab.trainer.resetBrain();
        this.refresh();
        return this._reply('Neural Brain reset to Generation 1.', 'Brain reset');
      }

      if (lab && /\b(?:training\s+status|brain\s+status|brain\s+stats|stats|elo|status)\b/.test(low)) {
        const b = lab.trainer.brain;
        const st = (this.trainingPinned && lab.trainer.running) ? 'Live' : 'Paused';
        return this._reply(
          `Brain Gen ${b.generation} · Elo ${Math.round(b.elo)} · Games ${b.gamesTrained.toLocaleString()} · Loss ${b.lossEma.toFixed(3)} · Book ${Object.keys(b.openingBook).length} · Training: ${st} (${lab.trainer.mix}, ${lab.trainer.speed}).`,
          `Brain Elo ${Math.round(b.elo)}`
        );
      }

      if (/\b(?:start|resume|enable|begin|keep)\s+train(?:ing)?\b/.test(low) || low === 'train') {
        if (lab) {
          if (low.includes('pro') || low.includes('grandmaster')) lab.trainer.setMix('pro');
          else if (low.includes('coach')) lab.trainer.setMix('coaches');
          else if (low.includes('self')) lab.trainer.setMix('brain-self');
          this._setTrainingActive(true, lab);
          return this._reply(`Live neural training started (${lab.trainer.mix}, ${lab.trainer.speed}).`, 'Training Live');
        }
      }

      if (/\b(?:stop|pause|halt|disable)\s+train(?:ing)?\b/.test(low)) {
        if (lab) {
          this._setTrainingActive(false, lab);
          return this._reply(
            `Training paused at ${lab.trainer.brain.gamesTrained} games (Elo ${Math.round(lab.trainer.brain.elo)}).`,
            'Training Paused'
          );
        }
      }

      if (/\btrain\s+(pro|grandmasters?|coaches|all|self|brain)\b/.test(low) && lab) {
        const m = low.match(/\btrain\s+(pro|grandmasters?|coaches|all|self|brain)\b/);
        const mix = m[1].startsWith('pro') || m[1].startsWith('grand') ? 'pro' : m[1] === 'coaches' ? 'coaches' : (m[1] === 'self' || m[1] === 'brain') ? 'brain-self' : 'all';
        lab.trainer.setMix(mix);
        this._setTrainingActive(true, lab);
        return this._reply(`Switched training mix to ${mix} and started live training.`, 'Training Live');
      }

      // 2. Chess Bot selection & Game controls
      if (lab && /\b(?:play\s+(?:against|vs)?|challenge|switch\s+bot\s+to)\s+([a-z0-9 .-]{3,})$/.test(low)) {
        const target = low.match(/\b(?:play\s+(?:against|vs)?|challenge|switch\s+bot\s+to)\s+([a-z0-9 .-]{3,})$/)[1].trim();
        if (!['chess', 'best move', 'a move', 'move', 'as white', 'as black', 'a full game', 'full game', 'yourself', 'self'].includes(target)) {
          const bots = global.ChessBots?.BOTS || [];
          const hit = bots.find(b => b.name.toLowerCase().includes(target) || b.id.toLowerCase() === target);
          if (hit) {
            lab.playBot = hit;
            lab._startNewPlayGame(true);
            this.arrow = null;
            this.refresh();
            return this._reply(`Started a new game vs ${hit.name} (${hit.elo}).`, `Playing ${hit.name}`);
          }
        }
      }

      if (lab && /\b(?:new\s+game|reset\s+game|restart\s+game|restart|start\s+over)\b/.test(low)) {
        lab._startNewPlayGame();
        this.arrow = null;
        this.refresh();
        return this._reply(`New game started vs ${lab.playBot.name}.`, 'New Game');
      }
      if (lab && /\b(?:resign|forfeit|give\s+up)\b/.test(low)) {
        lab._resignGame();
        this.refresh();
        return this._reply('Resigned current game.', 'Resigned');
      }
      if (lab && /\b(?:undo|take\s+back)\b/.test(low)) {
        lab._undoPlayMove();
        this.arrow = null;
        this.refresh();
        return this._reply('Undid last move.');
      }
      if (lab && /\b(?:flip\s+board|flip)\b/.test(low)) {
        lab.boardFlipped = !lab.boardFlipped;
        lab._renderPlayBoard();
        this.refresh();
        return this._reply('Flipped board.');
      }
      if (lab && /\b(?:play\s+as|switch\s+to|side)\s+(white|black)\b/.test(low)) {
        const side = low.match(/\b(?:play\s+as|switch\s+to|side)\s+(white|black)\b/)[1];
        lab.playerColor = side === 'black' ? 'b' : 'w';
        lab.root.querySelector('#play-side').value = lab.playerColor;
        lab._startNewPlayGame(true);
        this.arrow = null;
        this.refresh();
        return this._reply(`Playing as ${side}.`, `Side: ${side}`);
      }
      if (lab && /\b(?:auto\s*play\s*on|enable\s+auto|auto\s+on|play\s+full\s+game|play\s+yourself|watch\s+game|auto\s*play)\b/.test(low) && !low.includes('off') && !low.includes('stop')) {
        return this.setPracticeAutoPlay(true);
      }
      if (lab && /\b(?:auto\s*play\s*off|disable\s+auto|auto\s+off|stop\s+auto)\b/.test(low)) {
        return this.setPracticeAutoPlay(false);
      }

      // 2b. Prioritize Trading Tower commands before generic chess analysis
      if (this.deps.onStudioCommand && /\b(?:buy\s+\$?\d|sell\s+\$?\d|close\s+(?:all|position|[a-z]{1,6})|backtest|trading\s+status|auto\s*trad|analyze\s+[A-Za-z]{2,6}(?:\/usd)?\b|trading\s+tower)\b/i.test(low)) {
        const tradeMsg = await this.deps.onStudioCommand(cmd);
        if (tradeMsg) {
          return this._reply(tradeMsg, tradeMsg);
        }
      }

      // 3. Chess Analysis & Moves (Aurelia Self Engine)
      if (low === 'power off' || low === 'emergency off' || low === 'emergency stop') {
        return this.emergencyStop();
      }
      if (lab && /\b(?:analyze|analyse|hint|best\s+move\?|what'?s\s+the\s+best\s+move|eval|evaluation|who\s+is\s+winning)\b/.test(low) && !low.includes('play best')) {
        if (lab.playChess.isGameOver()) {
          return this._reply('Game is already over. Say "new game" to start again.');
        }
        const aur = await this._callAurelia(lab.playChess.fen(), false, { style: 'Strong', maxDepth: 3, movetimeMs: 260, multiPv: 3 }).catch(() => null);
        if (aur?.bestMove) {
          const from = aur.bestMove.slice(0, 2);
          const to = aur.bestMove.slice(2, 4);
          const mvObj = lab.playChess.moves({ verbose: true }).find(m => m.from === from && m.to === to) || { from, to, san: aur.bestMove };
          this.arrow = { from, to };
          this._lastAureliaEval = aur.evaluation || '0.00';
          this.refresh();
          return this._reply(`Aurelia Gen ${this._aureliaProfile?.generation || 1}: Best ${mvObj.san} (${from}→${to}) · Eval ${this._lastAureliaEval}`, `Best ${mvObj.san} (${this._lastAureliaEval})`);
        }
        const best = lab.trainer.brain.chooseBotMove(lab.playChess, global.ChessBots.BOT_MAP.magnus, 'play', 220);
        const cp = lab.trainer.brain.evaluateFast(lab.playChess, true);
        const whiteCp = lab.playChess.turn() === 'w' ? cp : -cp;
        const evalStr = (whiteCp >= 0 ? '+' : '') + (whiteCp / 100).toFixed(2);
        if (best) {
          this.arrow = { from: best.from, to: best.to };
          this.refresh();
          return this._reply(`Best move: ${best.san} (${best.from}→${best.to}) · Eval ${evalStr}`, `Best ${best.san} (${evalStr})`);
        }
      }

      if (lab && /\b(?:play\s+best|best\s+move|play\s+chess|make\s+a?\s*move|your\s+move|play\s+for\s+me)\b/.test(low)) {
        if (lab.playChess.isGameOver()) {
          lab._startNewPlayGame(true);
        }
        if (lab.playChess.turn() !== lab.playerColor) {
          await lab._triggerBotMove();
        }
        const aur = await this._callAurelia(lab.playChess.fen(), true, { style: 'Human', maxDepth: 3, movetimeMs: 260, multiPv: 3 }).catch(() => null);
        let chosen = null;
        if (aur?.move) {
          const from = aur.move.slice(0, 2);
          const to = aur.move.slice(2, 4);
          const promo = aur.move[4] || '';
          chosen = lab.playChess.moves({ verbose: true }).find(m => m.from === from && m.to === to && (!promo || m.promotion === promo)) || null;
          if (aur.bestEvaluation || aur.evaluation) this._lastAureliaEval = aur.bestEvaluation || aur.evaluation;
        }
        if (!chosen) chosen = lab.trainer.brain.chooseBotMove(lab.playChess, global.ChessBots.BOT_MAP.magnus, 'play', 220);
        if (chosen) {
          this.arrow = { from: chosen.from, to: chosen.to };
          lab._executeHumanMove(chosen);
          this.refresh();
          return this._reply(`Aurelia played ${chosen.san} (${chosen.from}→${chosen.to}).`, `Played ${chosen.san}`);
        }
      }

      if (lab) {
        const moveObj = this._resolveChessMove(cmd, lab.playChess);
        if (moveObj) {
          if (lab.playChess.turn() !== lab.playerColor) {
            return this._reply('Wait a moment — bot is finishing its move.', 'Bot thinking', false);
          }
          this.arrow = { from: moveObj.from, to: moveObj.to };
          lab._executeHumanMove(moveObj);
          this.refresh();
          return this._reply(`Played ${moveObj.san} (${moveObj.from}→${moveObj.to}).`, `Played ${moveObj.san}`);
        }
      }

      // 4. Studio, Trading Tower & Navigation commands
      if (this.deps.onStudioCommand) {
        const studioMsg = await this.deps.onStudioCommand(cmd);
        if (studioMsg) {
          return this._reply(studioMsg, studioMsg);
        }
      }

      return this._answerModel(cmd, signal);
    }

    _voiceState(message) {
      const active = this.voice.active;
      const mic = this.root.querySelector('#ff-web-mic');
      mic.textContent = active ? 'Stop listening' : 'Start live voice';
      mic.setAttribute('aria-pressed', String(active));
      this.deps.voiceActive?.(active);
      this._setStatus(message || 'Ready', active || !message);
    }

    receiveSpeech(transcript) {
      if (this.voice.active) return this.voice.nativeEvent('final', transcript);
      return this._queueSpeech(transcript);
    }

    receiveNativeVoice(kind, text) { this.voice.nativeEvent(kind, text); }

    startVoice(receiver) {
      if (this.voice.active) {
        this.stopVoice();
        return;
      }
      this.speechReceiver = receiver;
      this._stopSpeaking();
      this.voice.start();
    }

    stopVoice() {
      this.voiceQueue.length = 0;
      this.runningVoice?.abort();
      this.voice.stop();
      this.speechReceiver = null;
    }

    _stopSpeaking() {
      global.speechSynthesis?.cancel();
      global.InkworkAndroidBridge?.stopSpeaking?.();
    }

    _queueSpeech(raw) {
      const text = String(raw || '').trim();
      if (!text) return;
      const control = text.toLowerCase().replace(/[.!?]+$/u, '').trim();
      if (/^(?:please )?(?:stop|cancel|stop listening|stop voice)$/u.test(control)) {
        this.voiceQueue.length = 0;
        this.runningVoice?.abort();
        this._stopSpeaking();
        this._lab()?._stopAutoPlay();
        if (control.endsWith('listening') || control.endsWith('voice')) this.stopVoice();
        this._setStatus(this.voice.active ? 'Listening' : 'Voice stopped');
        return;
      }
      const echo = this.lastSpoken;
      if (echo && Date.now() < echo.until && control.length >= 8 && echo.text.includes(control)) return;
      const receiver = this.speechReceiver;
      const parts = text.split(/\s*[,;]?\s*\b(?:and then|then)\b\s*/iu);
      const boardSequence = !receiver && parts.length > 1 && parts.every(part =>
        /^(?:play\b|move\b|castle\b|undo\b|flip\b|pawn\b|knight\b|bishop\b|rook\b|queen\b|king\b|[kqrbn]?[a-h][1-8])/iu.test(part));
      for (const phrase of boardSequence ? parts : [text]) this.voiceQueue.push({ text: phrase, receiver });
      this._drainVoice();
    }

    async _drainVoice() {
      if (this.runningVoice) return;
      while (this.voiceQueue.length) {
        const { text, receiver } = this.voiceQueue.shift();
        const controller = new AbortController();
        this.runningVoice = controller;
        try {
          if (receiver) {
            this._log('user', text);
            await receiver(text, controller.signal);
          } else {
            await this.runCommand(text, { spoken: true, signal: controller.signal });
          }
        } catch (error) {
          if (!controller.signal.aborted) this._reply(error.message, 'Command could not finish', false);
        } finally { this.runningVoice = null; }
      }
    }

    _handleBoardClick(sq) {
      const lab = this._lab();
      if (!lab || lab.botThinking || lab.playRecorded || lab.playChess.isGameOver()) return;
      if (lab.playChess.turn() !== lab.playerColor) return;
      const hit = this.legalTargets.find(m => m.to === sq);
      if (hit) {
        const promoHit = this.legalTargets.find(m => m.to === sq && (!m.promotion || m.promotion === 'q')) || hit;
        this.selectedSq = null;
        this.legalTargets = [];
        this.arrow = { from: promoHit.from, to: promoHit.to };
        lab._executeHumanMove(promoHit);
        this.refresh();
        return;
      }
      const pc = lab.playChess.get(sq);
      if (pc && pc.color === lab.playerColor) {
        this.selectedSq = sq;
        this.legalTargets = lab.playChess.moves({ square: sq, verbose: true });
      } else {
        this.selectedSq = null;
        this.legalTargets = [];
      }
      this.refresh();
    }

    refresh() {
      const lab = this._lab();
      const autoButton = this.root.querySelector('#ff-auto-play');
      const autoActive = !!(this._aureliaAutoOn || lab?.autoPlay);
      if (autoButton && lab) {
        autoButton.textContent = autoActive ? 'Stop Auto Play' : 'Start Auto Play';
        autoButton.setAttribute('aria-pressed', String(autoActive));
      }
      if (!lab || !this.mounted) return;
      const q = id => this.root.querySelector('#' + id);

      const brain = lab.trainer.brain;
      const trOn = !!lab.trainer.running;
      q('ff-web-train-pill').textContent = `Brain Gen ${brain.generation} · Elo ${Math.round(brain.elo)}`;
      q('ff-tr-games').textContent = brain.gamesTrained.toLocaleString();
      q('ff-tr-elo').textContent = String(Math.round(brain.elo));
      q('ff-tr-loss').textContent = brain.lossEma.toFixed(3);
      q('ff-tr-book').textContent = Object.keys(brain.openingBook).length.toLocaleString();
      q('ff-tr-mix').value = lab.trainer.mix;
      q('ff-tr-speed').value = lab.trainer.speed;

      const trBadge = q('ff-train-state-badge');
      const activeNow = trOn && (this.trainingPinned || !lab.trainer.suspended);
      trBadge.textContent = activeNow ? 'Training Live' : (trOn ? 'Ready' : 'Paused');
      trBadge.className = 'ff-pill ' + (activeNow ? 'green' : '');
      q('ff-tr-toggle').textContent = (this.trainingPinned && trOn) ? 'Pause Training' : 'Start Training';

      q('ff-board-opp').textContent = `Aurelia Self Engine (Gen ${this._aureliaProfile?.generation || 1})`;
      let st = lab.playChess.turn() === lab.playerColor ? 'Your turn' : `${lab.playBot.name} thinking…`;
      if (this._aureliaAutoOn) st = 'Aurelia Auto Play active';
      if (lab.playChess.isCheckmate()) st = `Checkmate · ${lab.playChess.turn() === 'w' ? 'Black' : 'White'} wins!`;
      else if (lab.playChess.isDraw()) st = 'Draw';
      else if (lab.playChess.isCheck()) st += ' · Check!';
      q('ff-board-status').textContent = st;

      const evalSide = brain.evaluateFast(lab.playChess, true);
      const whiteCp = lab.playChess.turn() === 'w' ? evalSide : -evalSide;
      q('ff-web-eval').textContent = 'Eval ' + (this._lastAureliaEval || ((whiteCp >= 0 ? '+' : '') + (whiteCp / 100).toFixed(2)));
      q('ff-web-opening').textContent = global.ChessTrainer.detectOpening(lab.playChess.history());

      const boardEl = q('ff-web-board');
      if (!this._sqNodes || this._sqNodes.length !== 64 || !boardEl.contains(this._sqNodes[0].cell)) {
        boardEl.replaceChildren();
        this._sqNodes = [];
        for (let idx = 0; idx < 64; idx++) {
          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'ff-sq light';
          const span = document.createElement('span');
          span.className = 'ff-piece';
          cell.append(span);
          const item = { cell, span, sq: '', cls: '', glyph: '', pieceCls: '' };
          cell.addEventListener('click', () => {
            if (item.sq) this._handleBoardClick(item.sq);
          });
          this._sqNodes.push(item);
          boardEl.append(cell);
        }
      }

      const pos = lab.playChess.board();
      const targetSet = new Set(this.legalTargets.map(m => m.to));
      let idx = 0;
      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const r = lab.boardFlipped ? 7 - vr : vr;
          const c = lab.boardFlipped ? 7 - vc : vc;
          const sq = FILES[c] + (8 - r);
          const pc = pos[r][c];
          const item = this._sqNodes[idx++];
          item.sq = sq;
          let cls = 'ff-sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
          if (this.selectedSq === sq) cls += ' selected';
          if (lab.lastPlayMove && (lab.lastPlayMove.from === sq || lab.lastPlayMove.to === sq)) cls += ' last';
          if (targetSet.has(sq)) cls += pc ? ' cap' : ' dot';
          if (item.cls !== cls) {
            item.cls = cls;
            item.cell.className = cls;
          }
          const glyph = pc ? UNICODE[pc.color + pc.type] : '';
          const pieceCls = pc ? ('ff-piece ' + pc.color) : 'ff-piece';
          if (item.glyph !== glyph) {
            item.glyph = glyph;
            item.span.textContent = glyph;
          }
          if (item.pieceCls !== pieceCls) {
            item.pieceCls = pieceCls;
            item.span.className = pieceCls;
          }
        }
      }

      const svg = q('ff-web-arrows');
      const ns = 'http://www.w3.org/2000/svg';
      if (!this._arrowNodes || !svg.contains(this._arrowNodes.line)) {
        svg.replaceChildren();
        const defs = document.createElementNS(ns, 'defs');
        const marker = document.createElementNS(ns, 'marker');
        marker.setAttribute('id', 'ff-arrow-head');
        marker.setAttribute('viewBox', '0 0 10 10');
        marker.setAttribute('refX', '6');
        marker.setAttribute('refY', '5');
        marker.setAttribute('markerWidth', '4.2');
        marker.setAttribute('markerHeight', '4.2');
        marker.setAttribute('orient', 'auto-start-reverse');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M 0 1 L 10 5 L 0 9 z');
        path.setAttribute('fill', '#34d399');
        marker.append(path);
        defs.append(marker);
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('stroke', '#34d399');
        line.setAttribute('stroke-width', '15');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('stroke-opacity', '0.86');
        line.setAttribute('marker-end', 'url(#ff-arrow-head)');
        svg.append(defs, line);
        this._arrowNodes = { line };
        this._lastArrowSig = '';
      }
      const sig = this.arrow ? `${this.arrow.from}-${this.arrow.to}-${lab.boardFlipped ? 1 : 0}` : 'none';
      if (sig !== this._lastArrowSig) {
        this._lastArrowSig = sig;
        const line = this._arrowNodes.line;
        if (!this.arrow) {
          line.style.display = 'none';
        } else {
          const coords = sqName => {
            const f = FILES.indexOf(sqName[0]);
            const r = 8 - Number(sqName[1]);
            const vc = lab.boardFlipped ? 7 - f : f;
            const vr = lab.boardFlipped ? 7 - r : r;
            return { x: vc * 100 + 50, y: vr * 100 + 50 };
          };
          const a = coords(this.arrow.from);
          const b = coords(this.arrow.to);
          const dx = b.x - a.x, dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const ux = dx / dist, uy = dy / dist;
          line.setAttribute('x1', String(a.x + ux * 14));
          line.setAttribute('y1', String(a.y + uy * 14));
          line.setAttribute('x2', String(b.x - ux * 16));
          line.setAttribute('y2', String(b.y - uy * 16));
          line.style.display = '';
        }
      }
    }
  }

  global.InkworkFreefallUI = InkworkFreefallUI;
})(window);
