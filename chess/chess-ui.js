(function (global) {
  'use strict';

  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const UNICODE_PIECES = {
    wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
    bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚'
  };

  function pieceSvg(color, type) {
    const fill = color === 'w' ? '#ffffff' : '#1d1c1a';
    const stroke = color === 'w' ? '#1d1c1a' : '#090908';
    const detail = color === 'w' ? '#1d1c1a' : '#e4e3df';
    const sw = '1.7';

    switch (type) {
      case 'p':
        return `<svg class="cs-piece" viewBox="0 0 45 45"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/></svg>`;
      case 'r':
        return `<svg class="cs-piece" viewBox="0 0 45 45"><g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/><path d="M11 14h23" fill="none"/></g><path d="M14 17h17M14 29.5h17" stroke="${detail}" stroke-width="1.1" fill="none"/></svg>`;
      case 'n':
        return `<svg class="cs-piece" viewBox="0 0 45 45"><g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/></g><circle cx="15.5" cy="15.5" r="1.2" fill="${detail}"/></svg>`;
      case 'b':
        return `<svg class="cs-piece" viewBox="0 0 45 45"><g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="${detail}" stroke-width="1.3" stroke-linecap="round" fill="none"/></svg>`;
      case 'q':
        return `<svg class="cs-piece" viewBox="0 0 45 45"><g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/><circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/></g><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" stroke="${detail}" stroke-width="1.2" fill="none"/></svg>`;
      case 'k':
        return `<svg class="cs-piece" viewBox="0 0 45 45"><g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" fill="none"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/></g><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" stroke="${detail}" stroke-width="1.1" fill="none"/></svg>`;
      default:
        return '';
    }
  }

  function drawCanvasBoard(canvas, chess, lastMove, sizePx, theme = 'green') {
    const palette = theme === 'blue'
      ? ['#eae9d2', '#4b7399', '#e5e88c', '#8fb46b']
      : theme === 'wood'
        ? ['#f0d9b5', '#b58863', '#cdd26a', '#aaa23a']
        : ['#ebecd0', '#739552', '#f5f682', '#b9ca43'];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const target = Math.round(sizePx * dpr);
    if (canvas.width !== target || canvas.height !== target) {
      canvas.width = target;
      canvas.height = target;
    }
    const ctx = canvas.getContext('2d');
    const sq = target / 8;
    const board = chess.board();

    let lf = -1, lt = -1;
    if (lastMove) {
      lf = (8 - Number(lastMove.from[1])) * 8 + (lastMove.from.charCodeAt(0) - 97);
      lt = (8 - Number(lastMove.to[1])) * 8 + (lastMove.to.charCodeAt(0) - 97);
    }

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const idx = r * 8 + c;
        const light = (r + c) % 2 === 0;
        const bg = (idx === lf || idx === lt)
          ? (light ? palette[2] : palette[3])
          : (light ? palette[0] : palette[1]);
        ctx.fillStyle = bg;
        ctx.fillRect(c * sq, r * sq, sq, sq);

        const piece = board[r][c];
        if (piece) {
          const ch = UNICODE_PIECES[piece.color + piece.type];
          ctx.font = `${Math.round(sq * 0.78)}px "Segoe UI Symbol", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const cx = c * sq + sq / 2;
          const cy = r * sq + sq * 0.54;
          if (piece.color === 'w') {
            ctx.lineWidth = Math.max(1.2, sq * 0.06);
            ctx.strokeStyle = '#1b1a17';
            ctx.strokeText(ch, cx, cy);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(ch, cx, cy);
          } else {
            ctx.fillStyle = '#181714';
            ctx.fillText(ch, cx, cy);
          }
        }
      }
    }
  }

  function formatClock(ms) {
    if (ms == null || ms === Infinity) return '∞';
    const s = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${String(sec).padStart(2, '0')}`;
  }

  function downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  class ChessLabUI {
    constructor(root, options) {
      this.root = root;
      this.notify = options.notify || (() => {});
      this.loadSQLite = options.loadSQLite || null;
      this.siteBackup = options.siteBackup;
      this.arenaSession = options.arenaSession;
      this.arenaSignIn = options.arenaSignIn;
      this.playerSession = options.playerSession;
      this.playerSignIn = options.playerSignIn;
      this.trainer = new global.ChessTrainer.ArenaTrainer();
      this.hostedProgress = this.trainer.cachedHostedProgress();
      this.vision = global.ChessVisionAI ? new global.ChessVisionAI() : null;
      this.sfx = new global.ChessFeatures.SoundFX();
      this.profiles = new global.ChessFeatures.ProfileManager();

      this.subtab = 'online';
      this.boardTheme = 'green';
      this.selectedArenaGameId = null;
      this.miniCards = new Map();
      this.botSearchQuery = '';
      this.visionGrid = null;
      this.visionSelectedPiece = 'wp';
      this.visionFlipped = false;
      this.visionTurn = 'w';
      this.visionSourceCanvas = null;

      // Play vs Bots + Clock + Auto-Play + Coach Radar state
      this.playChess = new global.__CC_Chess();
      this.playGeneration = 0;
      this.playBot = global.ChessBots.BOT_MAP.magnus;
      this.botCategory = 'all';
      this.playerColor = 'w';
      this.boardFlipped = false;
      this.selectedSquare = null;
      this.legalTargets = [];
      this.hintMove = null;
      this.radarEnabled = true;
      this.liveArrows = true;
      this.lastRadarResult = null;
      this.autoPlay = false;
      this.autoPlayDelayMs = 1600;
      this.autoPlayJitter = true;
      this.autoLoopGames = false;
      this._autoPlayTimer = null;
      this.humanImperfectionScale = 1.0;
      this.playTrajectory = [];
      this.playRecorded = false;
      this.botThinking = false;
      this.botChat = this.playBot.quotes[0];
      this.lastPlayMove = null;
      this.timeControl = 'blitz'; // 'bullet' | 'blitz' | 'rapid' | 'unlimited'
      this.clocks = { w: 180000, b: 180000, inc: 2000, lastTick: 0 };
      this._clockTimer = null;

      // Mobile / Online LAN sync state
      this.syncRoomId = this._loadOrCreateRoomId();
      this.mobileAutoSync = false;
      this._mobileSyncTimer = null;
      this._lanInfo = null;
      this._lastRemoteTimestamp = 0;

      // Puzzle state
      this.puzzleIdx = 0;
      this.puzzleChess = new global.__CC_Chess(global.ChessFeatures.PUZZLES[0].fen);
      this.puzzleStep = 0;
      this.puzzleSelected = null;
      this.puzzleLegal = [];
      this.puzzleStatus = 'Find the best move!';

      // Review state
      this.reviewReport = null;
      this.reviewIdx = 0;

      this.mounted = false;
    }

    _loadOrCreateRoomId() {
      try {
        const existing = localStorage.getItem('inkwork.chess.room');
        if (existing) return existing;
        const fresh = 'ink-' + Math.random().toString(36).slice(2, 7);
        localStorage.setItem('inkwork.chess.room', fresh);
        return fresh;
      } catch {
        return 'ink-local';
      }
    }

    async mount() {
      if (this.mounted) return;
      this.mounted = true;
      this.root.dataset.boardTheme = this.boardTheme;
      this._renderShell();
      this.online = new global.InkworkOnlineArena(this.root.querySelector('#cs-view-online'), {
        pieceSvg, session: this.arenaSession, signIn: this.arenaSignIn
      });
      this.players = new global.InkworkOnlinePlayers(this.root.querySelector('#cs-view-players'), {
        pieceSvg, session: this.playerSession, signIn: this.playerSignIn,
        learn: (match, me) => this.learnOnlineGame(match, me),
        badge: count => {
          const el = this.root.querySelector('#cs-player-badge');
          el.textContent = count ? String(count) : '';
          el.hidden = !count;
        },
        onMatch: playing => {
          this.playerMatchLive = playing;
          this._syncLocalTraining();
        }
      });
      this._bindEvents();
      document.addEventListener('visibilitychange', () => this.show());
      this.trainer.setSuspended(true);
      this.trainerReady ||= this.trainer.init();
      await this.trainerReady;
      this.trainer.onUpdate(dirtyIds => this._onTrainerUpdate(dirtyIds));
      this.show();
      this._renderBotList();
      this._renderPlayBoard();
      this._renderPuzzleBoard();
      this._refreshStats();
      this._refreshProfileUI();
      this._refreshBrainView();
      this._loadLanInfo();
      this._syncRoomFromHash();
    }

    show() {
      if (!this.online) return;
      this.online.setActive(!this.root.hidden && this.subtab === 'online');
      this.players?.setVisible(!this.root.hidden, this.subtab === 'players');
      this._syncLocalTraining();
      this._watchHostedTraining();
      this._refreshStats();
    }

    _syncLocalTraining() {
      const pinned = !!(global.InkworkFreefall && global.InkworkFreefall.trainingPinned);
      this.trainer.setSuspended(!pinned && (this.root.hidden || document.hidden || this.subtab !== 'arena' || this.playerMatchLive));
    }

    _watchHostedTraining() {
      const active = !this.root.hidden && !document.hidden && this.subtab === 'online';
      if (!active) {
        clearTimeout(this.hostedTimer);
        this.hostedTimer = null;
        return;
      }
      if (this.hostedTimer || this.hostedFetching) return;
      this.hostedFetching = true;
      this.trainer.refreshHostedProgress(this.hostedProgress).then(progress => {
        this.hostedProgress = progress;
        this.hostedError = false;
      }).catch(() => {
        this.hostedError = true;
      }).finally(() => {
        this.hostedFetching = false;
        this._refreshStats();
        if (!this.root.hidden && !document.hidden && this.subtab === 'online') {
          this.hostedTimer = setTimeout(() => {
            this.hostedTimer = null;
            this._watchHostedTraining();
          }, 60000);
        }
      });
    }

    hide() { this.show(); }

    _renderShell() {
      this.root.innerHTML = `
        <div class="cs-app">
          <aside class="cs-sidebar">
            <div class="cs-logo">
              <img src="chess/assets/chess-emblem.jpg" alt="Inkwork Chess Lab" class="cs-logo-img">
              <span>Inkwork Chess</span>
            </div>

            <nav class="cs-nav" role="tablist" aria-label="Chess Lab sections">
              <button type="button" class="cs-nav-btn" data-subtab="online" aria-selected="true"><span class="cs-nav-icon">⚡</span>Live Arena</button>
              <button type="button" class="cs-nav-btn" data-subtab="players" aria-selected="false">Online Players <span id="cs-player-badge" class="cs-player-badge" hidden></span></button>
              <button type="button" class="cs-nav-btn" data-subtab="play" aria-selected="false"><span class="cs-nav-icon">♟</span>Play Coaches</button>
              <button type="button" class="cs-nav-btn" data-subtab="arena" aria-selected="false">Local Training</button>
              <button type="button" class="cs-nav-btn" data-subtab="vision" aria-selected="false"><span class="cs-nav-icon">📷</span>Vision AI</button>
              <button type="button" class="cs-nav-btn" data-subtab="puzzles" aria-selected="false"><span class="cs-nav-icon">🧩</span>Puzzles</button>
              <button type="button" class="cs-nav-btn" data-subtab="review" aria-selected="false"><span class="cs-nav-icon">🔍</span>Game Review</button>
              <button type="button" class="cs-nav-btn" data-subtab="brain" aria-selected="false"><span class="cs-nav-icon">🧠</span>Brain &amp; Backup</button>
              <button type="button" class="cs-nav-btn" data-subtab="mobile" aria-selected="false"><span class="cs-nav-icon">📱</span>Mobile &amp; Online</button>
              <button type="button" class="cs-nav-btn" data-subtab="profile" aria-selected="false"><span class="cs-nav-icon">👤</span>Account &amp; Archive</button>
            </nav>

            <div class="cs-sidebar-stats">
              <div class="cs-sidebar-stat-row"><span>Engine Status</span><strong id="sb-status" style="color:var(--cs-green);">Training Live</strong></div>
              <div class="cs-sidebar-stat-row"><span>Games Learned</span><strong id="sb-games">0</strong></div>
              <div class="cs-sidebar-stat-row"><span>Brain Elo</span><strong id="sb-elo">1280</strong></div>
            </div>

            <div class="cs-sidebar-train-box">
              <label>Train Style Preset
                <select id="sb-train-mix">
                  <option value="pro">Pro Grandmasters (Magnus/Garry/Hikaru)</option>
                  <option value="coaches">Chess.com Coaches (200+)</option>
                  <option value="all" selected>All Coaches &amp; Bots</option>
                  <option value="icons">Icons &amp; Bosses</option>
                  <option value="brain-self">Brain Self-Play</option>
                  <option value="ladder">Chess.com Ladder</option>
                </select>
              </label>
              <button type="button" class="cs-btn danger" id="sb-train-toggle">⏸ Stop Training</button>
            </div>

            <div class="cs-profile-box">
              <div class="cs-profile-head">
                <div class="cs-avatar" id="sb-avatar">P</div>
                <div class="cs-profile-meta">
                  <strong id="sb-username">PlayerOne</strong>
                  <small id="sb-ratings">Blitz 1200 · Puzzle 1100</small>
                </div>
              </div>
              <button type="button" class="cs-btn" data-goto="profile">Manage Account</button>
            </div>
          </aside>

          <main class="cs-main">
            <div class="cs-stats-strip">
              <div class="cs-stat"><span>Games Trained</span><strong id="cs-games">0</strong><small id="cs-gps">0.0 games/s</small></div>
              <div class="cs-stat"><span>Moves Learned</span><strong id="cs-plies">0</strong><small id="cs-mps">0 moves/s</small></div>
              <div class="cs-stat"><span>Brain Est. Elo</span><strong id="cs-elo">1280</strong><small id="cs-gen">Gen 1</small></div>
              <div class="cs-stat"><span>Neural Loss</span><strong id="cs-loss">0.250</strong><small id="cs-book">0 book nodes</small></div>
              <div class="cs-stat"><span>Teacher Mode</span><strong id="cs-sf">JS + Neural</strong><small id="cs-sf-sub">Active</small></div>
            </div>

            <!-- PLAY VS BOTS -->
            <section id="cs-view-online"></section>
            <section id="cs-view-players" hidden></section>
            <section id="cs-view-play" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Play Bots</h1>
                  <p>Challenge Magnus, GothamChess, Chess.com bots, or your live-trained Brain with real clocks &amp; sounds.</p>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                  <label class="cs-pill"><span>Board</span>
                    <select id="cs-board-theme">
                      <option value="green" selected>Tournament Green</option>
                      <option value="blue">Classic Blue</option>
                      <option value="wood">Walnut Wood</option>
                    </select>
                  </label>
                  <button type="button" class="cs-btn" id="cs-sound-toggle">🔊 Sound On</button>
                </div>
              </div>

              <div class="cs-play-grid">
                <div class="cs-board-column">
                  <div class="cs-player-bar">
                    <div class="cs-player-left">
                      <div class="cs-bot-badge" id="play-top-avatar">MC</div>
                      <div>
                        <strong id="play-top-name">Magnus Carlsen (2850)</strong>
                        <div style="font-size:11.5px;color:var(--cs-muted);" id="play-top-title">WORLD CHAMP STYLE</div>
                      </div>
                    </div>
                    <div class="cs-clock" id="clock-top">3:00</div>
                  </div>

                  <div class="cs-board-eval-wrap">
                    <div class="cs-eval-bar"><div class="cs-eval-fill" id="play-eval-fill" style="height:50%"></div></div>
                    <div class="cs-board-box">
                      <div class="cs-board" id="play-board"></div>
                      <svg class="cs-board-arrows" id="play-arrows" viewBox="0 0 800 800" aria-hidden="true">
                        <defs>
                          <marker id="cs-arrow-mate" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="#84cc16"></path>
                          </marker>
                          <marker id="cs-arrow-reply" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"></path>
                          </marker>
                          <marker id="cs-arrow-coach" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8"></path>
                          </marker>
                        </defs>
                        <g id="play-arrows-layer"></g>
                      </svg>
                      <div class="cs-promo-overlay" id="promo-overlay" hidden>
                        <div class="cs-promo-box" id="promo-box"></div>
                      </div>
                    </div>
                  </div>

                  <div class="cs-player-bar">
                    <div class="cs-player-left">
                      <div class="cs-bot-badge" id="play-bot-avatar" style="background:var(--cs-green);">P</div>
                      <div>
                        <strong id="play-bottom-name">PlayerOne (1200)</strong>
                        <div style="font-size:11.5px;color:var(--cs-muted);" id="play-game-status">Your turn</div>
                      </div>
                    </div>
                    <div class="cs-clock active" id="clock-bottom">3:00</div>
                  </div>

                  <div style="display:flex;flex-wrap:wrap;gap:7px;justify-content:space-between;">
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                      <button type="button" class="cs-btn" id="btn-undo-move">↩ Undo</button>
                      <button type="button" class="cs-btn" id="btn-hint-move">💡 Hint</button>
                      <button type="button" class="cs-btn" id="btn-flip-board">⇅ Flip</button>
                      <button type="button" class="cs-btn" id="btn-review-current">🔍 Review</button>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="cs-btn" id="btn-copy-pgn">Copy PGN</button>
                      <button type="button" class="cs-btn" id="btn-reset-game">Reset game</button>
                      <button type="button" class="cs-btn danger" id="btn-resign">Resign</button>
                    </div>
                  </div>

                  <div class="cs-coach-card" id="coach-radar-card">
                    <div class="cs-coach-head">
                      <div class="cs-coach-id">
                        <img src="chess/assets/coach-avatar.jpg" alt="Pro Coach" class="cs-coach-avatar">
                        <div>
                          <strong style="display:block;font-size:13px;">Pro Coach &amp; Mate Radar</strong>
                          <small style="font-size:11px;color:var(--cs-muted);">Detects Checkmate in 1 / 2 &amp; GM ideas</small>
                        </div>
                      </div>
                      <span class="cs-mate-badge idle" id="coach-mate-badge">Scanning</span>
                    </div>
                    <div class="cs-coach-line" id="coach-radar-line">Ready — make a move or start Auto-Play.</div>
                    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;">
                      <label class="cs-check-row"><input type="checkbox" id="coach-radar-toggle" checked>Show Mate-in-2 &amp; Coach Radar</label>
                      <label class="cs-check-row"><input type="checkbox" id="coach-live-arrows" checked>Draw Board Arrows</label>
                    </div>
                  </div>
                </div>

                <aside class="cs-card cs-play-side">
                  <div class="cs-chat-bubble">
                    <strong id="chat-bot-name">Magnus Carlsen</strong>
                    <span id="chat-bot-msg">A tiny structural edge is all we need in the endgame.</span>
                  </div>

                  <div class="cs-bot-tabs" id="bot-cat-tabs">
                    <button type="button" data-cat="all" aria-pressed="true">All</button>
                    <button type="button" data-cat="coaches" aria-pressed="false">Coaches</button>
                    <button type="button" data-cat="icons" aria-pressed="false">Icons</button>
                    <button type="button" data-cat="brain" aria-pressed="false">Brain</button>
                    <button type="button" data-cat="beginner" aria-pressed="false">Beginner</button>
                    <button type="button" data-cat="intermediate" aria-pressed="false">Interm.</button>
                    <button type="button" data-cat="advanced" aria-pressed="false">Adv.</button>
                    <button type="button" data-cat="master" aria-pressed="false">Master+</button>
                  </div>

                  <div class="cs-search-row">
                    <input id="bot-search" type="search" placeholder="Search 220+ coaches (e.g. Danny, Mate-in-2, Magnus)…">
                    <span class="cs-count-pill" id="bot-count-pill">228</span>
                  </div>

                  <div class="cs-bot-list" id="bot-list"></div>

                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
                    <label class="cs-pill" style="justify-content:space-between;"><span>Side</span>
                      <select id="play-side">
                        <option value="w" selected>White</option>
                        <option value="b">Black</option>
                        <option value="r">Random</option>
                      </select>
                    </label>
                    <label class="cs-pill" style="justify-content:space-between;"><span>Clock</span>
                      <select id="play-time">
                        <option value="bullet">1+0 Bullet</option>
                        <option value="blitz" selected>3+2 Blitz</option>
                        <option value="rapid">10+0 Rapid</option>
                        <option value="unlimited">Unlimited</option>
                      </select>
                    </label>
                  </div>

                  <label class="cs-pill" style="justify-content:space-between;"><span>Bot Humanity</span>
                    <select id="play-imperfection">
                      <option value="0.65">Sharper</option>
                      <option value="1" selected>Natural (Good, Not Perfect)</option>
                      <option value="1.5">More Human Slips</option>
                    </select>
                  </label>

                  <div class="cs-autoplay-card">
                    <div class="cs-autoplay-head">
                      <strong>Offline Auto-Play &amp; Wait Time</strong>
                      <span class="cs-autoplay-status" id="autoplay-status">Stopped</span>
                    </div>
                    <button type="button" class="cs-btn green" id="btn-autoplay-toggle">▶ Start Auto-Play (Pro / Brain)</button>
                    <div class="cs-range-row">
                      <div><span>Wait time before move</span><strong id="autoplay-delay-out">1.6s</strong></div>
                      <input type="range" id="autoplay-delay" min="400" max="8000" step="200" value="1600">
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:10px;">
                      <label class="cs-check-row"><input type="checkbox" id="autoplay-jitter" checked>Natural pacing (±30%)</label>
                      <label class="cs-check-row"><input type="checkbox" id="autoplay-loop">Loop new games</label>
                    </div>
                  </div>

                  <button type="button" class="cs-btn green" id="btn-new-game">Play New Game</button>

                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px;">
                      <strong id="play-opening-name" style="color:var(--cs-green);">Starting Position</strong>
                      <span style="color:var(--cs-muted);" id="play-train-note">Trains Brain live</span>
                    </div>
                    <div class="cs-moves-box" id="play-move-list"></div>
                  </div>
                </aside>
              </div>
            </section>

            <!-- LIVE ARENA (100+ GAMES) -->
            <section id="cs-view-arena" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Local Training Arena</h1>
                  <p>Watch hundreds of concurrent games train the Brain continuously in real time.</p>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                  <button type="button" class="cs-btn green" id="arena-toggle"><span class="cs-live-dot" id="arena-dot"></span><span id="arena-toggle-text">Pause</span></button>
                  <label class="cs-pill"><span>Speed</span>
                    <select id="arena-speed">
                      <option value="normal">Normal</option>
                      <option value="fast" selected>Fast</option>
                      <option value="turbo">Turbo</option>
                    </select>
                  </label>
                  <label class="cs-pill"><span>Boards</span>
                    <select id="arena-count">
                      <option value="24">24</option>
                      <option value="64">64</option>
                      <option value="100" selected>100</option>
                      <option value="160">160</option>
                      <option value="200">200</option>
                    </select>
                  </label>
                  <label class="cs-pill"><span>Mix</span>
                    <select id="arena-mix">
                      <option value="pro">Pro Grandmasters (Magnus/Garry/Hikaru)</option>
                      <option value="coaches">Chess.com Coaches (200+)</option>
                      <option value="all" selected>All Coaches &amp; Bots</option>
                      <option value="icons">Magnus / Gotham / Hikaru</option>
                      <option value="ladder">Chess.com Ladder</option>
                      <option value="brain-self">Brain Self-Play</option>
                    </select>
                  </label>
                </div>
              </div>

              <div class="cs-arena-layout">
                <div class="cs-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <h3>Live Games (<span id="arena-visible-count">100</span>)</h3>
                    <span style="font-size:12px;color:var(--cs-muted);">Click any mini-board to inspect or take over</span>
                  </div>
                  <div class="cs-arena-grid" id="arena-grid"></div>
                </div>

                <aside class="cs-card" style="display:grid;gap:10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <h3>Featured Game</h3>
                    <span id="insp-opening" style="font-size:11.5px;color:var(--cs-green);font-weight:700;">Opening</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;">
                    <span id="insp-black">Black</span>
                    <span style="color:var(--cs-muted);">vs</span>
                    <span id="insp-white">White</span>
                  </div>
                  <div class="cs-board-eval-wrap">
                    <div class="cs-eval-bar"><div class="cs-eval-fill" id="insp-eval-fill" style="height:50%"></div></div>
                    <canvas id="insp-canvas" class="cs-inspector-canvas"></canvas>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--cs-muted);">
                    <span id="insp-status">In play</span>
                    <strong id="insp-eval-text" style="color:var(--cs-text);">0.00</strong>
                  </div>
                  <div id="insp-moves" style="background:var(--cs-surface-2);border:1px solid var(--cs-border);border-radius:7px;padding:8px;max-height:115px;overflow:auto;font-size:11.5px;font-family:monospace;"></div>
                  <button type="button" class="cs-btn green" id="insp-takeover">Take Over &amp; Play From Here</button>
                </aside>
              </div>
            </section>

            <!-- BOARD VISION AI -->
            <section id="cs-view-vision" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div style="display:flex;align-items:center;gap:12px;">
                  <img src="chess/assets/vision-ai.jpg" alt="Board Vision AI" class="cs-logo-img" style="width:44px;height:44px;">
                  <div>
                    <h1>Board Vision AI</h1>
                    <p>Upload, drop, or paste (Ctrl+V) any chess board image — auto-detects the 8×8 grid, reads every piece to FEN, and checks Mate in 2.</p>
                  </div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  <button type="button" class="cs-btn green" id="btn-vision-train">🧠 Train Vision AI</button>
                  <button type="button" class="cs-btn" id="btn-vision-sample">Test Sample Board</button>
                </div>
              </div>

              <div class="cs-brain-grid">
                <div class="cs-card" style="display:grid;gap:11px;align-content:start;">
                  <div class="cs-vision-drop" id="vision-dropzone">
                    <strong>Drop a chessboard screenshot, click to browse, or press Ctrl+V</strong>
                    <small style="color:var(--cs-muted);" id="vision-model-status">Pure-JS Vision AI ready (100% offline &amp; GitHub-independent)</small>
                    <input type="file" id="vision-file-input" accept="image/*" hidden>
                  </div>
                  <canvas id="vision-preview-canvas" class="cs-vision-canvas" hidden></canvas>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                    <label class="cs-pill"><span>Grid Mode</span>
                      <select id="vision-crop-mode">
                        <option value="auto" selected>Auto-Detect Board</option>
                        <option value="full">Full Square Crop</option>
                      </select>
                    </label>
                    <label class="cs-pill"><span>Turn</span>
                      <select id="vision-turn">
                        <option value="w" selected>White</option>
                        <option value="b">Black</option>
                      </select>
                    </label>
                    <label class="cs-check-row"><input type="checkbox" id="vision-flipped">Flipped (Black bottom)</label>
                    <button type="button" class="cs-btn" id="btn-vision-rescan">Rescan</button>
                  </div>
                </div>

                <div class="cs-card" style="display:grid;gap:11px;align-content:start;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <h3>Recognized Position</h3>
                    <span class="cs-mate-badge idle" id="vision-conf-badge">No scan yet</span>
                  </div>
                  <div class="cs-board-box" style="max-width:340px;">
                    <div class="cs-board" id="vision-result-board"></div>
                  </div>
                  <div style="font-size:11.5px;color:var(--cs-muted);">Tap a piece below, then click any square to adjust:</div>
                  <div class="cs-vision-palette" id="vision-palette"></div>
                  <input id="vision-fen" class="cs-input" style="font-family:monospace;font-size:11.5px;" placeholder="Detected FEN appears here…">
                  <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    <button type="button" class="cs-btn green" id="btn-vision-play">▶ Play vs Coach From Here</button>
                    <button type="button" class="cs-btn" id="btn-vision-analyze">⚡ Mate-in-2 &amp; Eval Check</button>
                    <button type="button" class="cs-btn" id="btn-vision-copy-fen">Copy FEN</button>
                  </div>
                  <div class="cs-coach-line" id="vision-analysis-out">Scan a board or click “Test Sample Board” to start.</div>
                </div>
              </div>
            </section>

            <!-- PUZZLES -->
            <section id="cs-view-puzzles" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Tactical Puzzles</h1>
                  <p>Sharpen pattern recognition—solves update your Inkwork Puzzle Rating.</p>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                  <span class="cs-pill">Puzzle Rating: <strong id="pz-rating" style="color:var(--cs-green);">1100</strong></span>
                  <button type="button" class="cs-btn green" id="pz-next">Next Puzzle →</button>
                </div>
              </div>
              <div class="cs-play-grid">
                <div class="cs-card">
                  <div class="cs-board-box">
                    <div class="cs-board" id="puzzle-board"></div>
                  </div>
                </div>
                <aside class="cs-card" style="display:grid;gap:12px;align-content:start;">
                  <div>
                    <span id="pz-theme" style="font-size:11px;text-transform:uppercase;color:var(--cs-green);font-weight:800;">Mate in 1</span>
                    <h2 id="pz-title" style="margin-top:3px;">Back Rank Knockout</h2>
                    <p id="pz-info" style="color:var(--cs-muted);font-size:13px;margin:4px 0 0;">Rating 850 · White to move</p>
                  </div>
                  <div class="cs-chat-bubble">
                    <strong>Coach Feedback</strong>
                    <span id="pz-status">Find the best move!</span>
                  </div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="cs-btn" id="pz-retry">Retry</button>
                    <button type="button" class="cs-btn" id="pz-hint">Show Solution</button>
                  </div>
                </aside>
              </div>
            </section>

            <!-- GAME REVIEW -->
            <section id="cs-view-review" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Game Review &amp; Accuracy</h1>
                  <p>Analyze your last game or paste any PGN to inspect accuracy, blunders, and best moves.</p>
                </div>
                <button type="button" class="cs-btn green" id="rev-run-last">Analyze Current / Last Game</button>
              </div>
              <div class="cs-brain-grid">
                <div class="cs-card" style="display:grid;gap:10px;">
                  <h3>PGN Input</h3>
                  <textarea id="rev-pgn" class="cs-input" rows="5" placeholder="Paste PGN here or click 'Analyze Current / Last Game'…"></textarea>
                  <button type="button" class="cs-btn" id="rev-run-pgn">Run Brain Analysis</button>
                  <div style="display:flex;gap:12px;" id="rev-summary"></div>
                </div>
                <div class="cs-card" style="display:grid;gap:10px;">
                  <h3>Move-by-Move Breakdown</h3>
                  <div style="max-height:320px;overflow:auto;">
                    <table class="cs-table" id="rev-table">
                      <thead><tr><th>Move</th><th>Played</th><th>Best</th><th>Eval</th><th>Quality</th></tr></thead>
                      <tbody><tr><td colspan="5" style="color:var(--cs-muted);">Run an analysis to see move ratings.</td></tr></tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>

            <!-- BRAIN & EXPORT -->
            <section id="cs-view-brain" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Neural Brain &amp; Full Backup</h1>
                  <p>Download one SQLite file with this device’s handwriting and chess learning, plus your available online records.</p>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  <button type="button" class="cs-btn green" id="btn-dl-full-backup">💾 Download Full Backup (.sqlite)</button>
                  <button type="button" class="cs-btn" id="btn-load-full-backup">📂 Restore Full Backup</button>
                  <input type="file" id="full-backup-input" accept=".sqlite,.json" hidden>
                  <button type="button" class="cs-btn" id="btn-dl-brain-json">Brain Only (.json)</button>
                  <button type="button" class="cs-btn" id="btn-dl-brain-sql">Download SQLite (.sqlite)</button>
                  <button type="button" class="cs-btn" id="btn-load-brain">Load Brain (.json)</button>
                  <input type="file" id="brain-file-input" accept=".json,application/json" hidden>
                  <button type="button" class="cs-btn danger" id="btn-reset-brain">Reset Brain</button>
                </div>
              </div>
              <div class="cs-chat-bubble" style="margin-bottom:12px;">
                <strong>Auto-Backup &amp; GitHub-Independent Storage</strong>
                <span id="brain-backup-summary">All neural weights, Vision AI prototypes, opening book, and profiles are saved locally in IndexedDB + backup mirror.</span>
              </div>
              <div class="cs-brain-grid">
                <div class="cs-card" style="display:grid;gap:10px;">
                  <h3>Elo Progression</h3>
                  <canvas id="brain-elo-chart" class="cs-chart"></canvas>
                </div>
                <div class="cs-card" style="display:grid;gap:10px;">
                  <h3>Learned Feature Weights</h3>
                  <div style="max-height:220px;overflow:auto;"><table class="cs-table" id="brain-features-table"></table></div>
                </div>
                <div class="cs-card" style="display:grid;gap:10px;">
                  <h3>Learned Opening Book</h3>
                  <div style="max-height:220px;overflow:auto;"><table class="cs-table" id="brain-openings-table"></table></div>
                </div>
                <div class="cs-card" style="display:grid;gap:10px;">
                  <h3>Arena Bot Leaderboard</h3>
                  <div style="max-height:220px;overflow:auto;"><table class="cs-table" id="brain-bots-table"></table></div>
                </div>
              </div>
            </section>

            <!-- MOBILE & ONLINE COMPANION -->
            <section id="cs-view-mobile" hidden>
              <div class="cs-mobile-hero">
                <img src="chess/assets/chess-banner.jpg" alt="Inkwork Mobile & Online Chess Companion">
                <div class="cs-mobile-hero-copy">
                  <h2>Mobile App &amp; Online Companion</h2>
                  <p>Use a cloud room to watch the same match from anywhere.</p>
                  <button type="button" class="cs-btn green" id="open-cloud-room">Open online chess rooms</button>
                </div>
              </div>

              <div class="cs-brain-grid" style="margin-top:14px;">
                <div class="cs-card" style="display:grid;gap:12px;align-content:start;">
                  <h3>Connect Your Phone</h3>
                  <p style="margin:0;color:var(--cs-muted);font-size:12.5px;" id="mobile-conn-note">Scan this QR code on your phone to open Chess Lab &amp; live sync.</p>
                  <div class="cs-qr-box"><img id="mobile-qr-img" alt="QR code to open Inkwork Chess Lab on mobile"></div>
                  <div style="display:flex;gap:8px;">
                    <input id="mobile-url-input" class="cs-input" readonly>
                    <button type="button" class="cs-btn green" id="btn-copy-mobile-url">Copy</button>
                  </div>
                </div>

                <div class="cs-card" style="display:grid;gap:12px;align-content:start;">
                  <h3>Local Wi-Fi board &amp; brain sync</h3>
                  <p style="margin:0;color:var(--cs-muted);font-size:12.5px;">Share a Room ID between this PC and your phone to sync your current board, Mate-in-2 coach, and trained Brain weights.</p>
                  <label style="font-size:12px;color:var(--cs-muted);">Sync Room ID
                    <input id="mobile-room-id" class="cs-input" maxlength="24" placeholder="ink-room">
                  </label>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    <button type="button" class="cs-btn green" id="btn-sync-push">Push Board &amp; Brain</button>
                    <button type="button" class="cs-btn" id="btn-sync-pull">Pull from Mobile</button>
                  </div>
                  <label class="cs-check-row"><input type="checkbox" id="mobile-auto-sync">Auto-sync live every 2s</label>
                  <div class="cs-chat-bubble">
                    <strong>Sync Status</strong>
                    <span id="mobile-sync-status">Ready (start via start.bat for LAN &amp; Stockfish WASM)</span>
                  </div>
                </div>
              </div>
            </section>

            <!-- PROFILE & ARCHIVE -->
            <section id="cs-view-profile" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Inkwork Chess Account</h1>
                  <p>Sign in for online services. Local player profiles keep the ratings and game archive on this device.</p>
                </div>
                <button type="button" class="cs-btn green" id="open-inkwork-account">Sign in or create an account</button>
              </div>
              <div class="cs-brain-grid">
                <div class="cs-card" style="display:grid;gap:11px;align-content:start;">
                  <h3>Create or Switch Profile</h3>
                  <form id="prof-form" style="display:grid;gap:9px;">
                    <label style="font-size:12px;color:var(--cs-muted);">Username
                      <input id="prof-username" class="cs-input" maxlength="24" placeholder="e.g. GrandmasterAlex" required>
                    </label>
                    <label style="font-size:12px;color:var(--cs-muted);">Avatar Color
                      <select id="prof-color" class="cs-input">
                        <option value="#81b64c">Tournament Green</option>
                        <option value="#2563eb">Royal Blue</option>
                        <option value="#dc2626">Crimson</option>
                        <option value="#7c3aed">Violet</option>
                        <option value="#d97706">Amber</option>
                      </select>
                    </label>
                    <button type="submit" class="cs-btn green">Create / Sign In Profile</button>
                  </form>
                  <div>
                    <h4 style="margin:6px 0;font-size:12px;color:var(--cs-muted);">Saved Profiles on This Device</h4>
                    <div id="prof-list" style="display:grid;gap:6px;"></div>
                  </div>
                </div>

                <div class="cs-card" style="display:grid;gap:10px;align-content:start;">
                  <h3>Recent Game Archive</h3>
                  <div style="max-height:340px;overflow:auto;">
                    <table class="cs-table" id="prof-archive-table">
                      <thead><tr><th>Matchup</th><th>Result</th><th>Opening</th><th>Review</th></tr></thead>
                      <tbody></tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          </main>
        </div>
      `;
    }

    _bindEvents() {
      const q = id => this.root.querySelector('#' + id);

      const switchTab = tab => {
        this.subtab = tab;
        for (const b of this.root.querySelectorAll('.cs-nav-btn')) {
          b.setAttribute('aria-selected', b.dataset.subtab === tab ? 'true' : 'false');
        }
        for (const view of ['online', 'players', 'play', 'arena', 'vision', 'puzzles', 'review', 'brain', 'mobile', 'profile']) {
          q('cs-view-' + view).hidden = view !== tab;
        }
        if (tab === 'brain') this._refreshBrainView();
        if (tab === 'arena') this._rebuildArenaWall();
        if (tab === 'vision') this._refreshVisionView();
        if (tab === 'mobile') this._refreshMobileView();
        if (tab === 'profile') this._refreshProfileUI();
        this.show();
      };
      this.switchTab = switchTab;

      const syncTrainingButtons = () => {
        const on = this.trainer.running;
        q('arena-toggle-text').textContent = on ? 'Pause' : 'Resume';
        q('arena-dot').classList.toggle('paused', !on);
        q('sb-status').textContent = on ? 'Local training on' : 'Local training paused';
        q('sb-status').style.color = on ? 'var(--cs-green)' : '#fbbf24';
        const sbBtn = q('sb-train-toggle');
        if (sbBtn) {
          sbBtn.textContent = on ? 'Pause local training' : 'Resume local training';
          sbBtn.className = on ? 'cs-btn danger' : 'cs-btn green';
        }
        this._refreshStats();
      };

      for (const btn of this.root.querySelectorAll('.cs-nav-btn')) {
        btn.addEventListener('click', () => switchTab(btn.dataset.subtab));
      }
      this.root.querySelector('[data-goto="profile"]').addEventListener('click', () => switchTab('profile'));
      q('open-cloud-room').addEventListener('click', () => switchTab('online'));
      q('open-inkwork-account').addEventListener('click', this.arenaSignIn);
      syncTrainingButtons();

      q('cs-board-theme').addEventListener('change', e => {
        this.boardTheme = e.target.value;
        this.root.dataset.boardTheme = this.boardTheme;
        this._rebuildArenaWall();
      });

      q('cs-sound-toggle').addEventListener('click', () => {
        this.sfx.enabled = !this.sfx.enabled;
        q('cs-sound-toggle').textContent = this.sfx.enabled ? '🔊 Sound On' : '🔇 Muted';
      });

      // Arena & Sidebar training controls
      q('arena-toggle').addEventListener('click', () => {
        this.trainer.setRunning(!this.trainer.running);
        syncTrainingButtons();
      });
      q('sb-train-toggle').addEventListener('click', () => {
        this.trainer.setRunning(!this.trainer.running);
        syncTrainingButtons();
      });
      q('arena-speed').addEventListener('change', e => this.trainer.setSpeed(e.target.value));
      q('arena-mix').addEventListener('change', e => {
        this.trainer.setMix(e.target.value);
        q('sb-train-mix').value = e.target.value;
      });
      q('sb-train-mix').addEventListener('change', e => {
        this.trainer.setMix(e.target.value);
        q('arena-mix').value = e.target.value;
      });
      q('arena-count').addEventListener('change', e => {
        this.trainer.setConcurrency(Number(e.target.value));
        this._rebuildArenaWall();
      });

      q('btn-dl-full-backup').addEventListener('click', () => this._downloadFullBackup());
      q('btn-load-full-backup').addEventListener('click', () => q('full-backup-input').click());
      q('full-backup-input').addEventListener('change', async e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) await this._restoreFullBackup(file);
      });
      q('btn-dl-brain-json').addEventListener('click', () => this._downloadBrainJSON());
      q('btn-dl-brain-sql').addEventListener('click', () => this._downloadBrainSQLite());
      q('btn-load-brain').addEventListener('click', () => q('brain-file-input').click());
      q('brain-file-input').addEventListener('change', async e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          if (!this.trainer.brain.loadJSON(parsed)) throw new Error('Invalid');
          await this.trainer.saveToStorage();
          this._refreshStats();
          this._refreshBrainView();
          this.notify('Chess brain loaded (' + this.trainer.brain.gamesTrained + ' games).');
        } catch {
          this.notify('Could not load brain file.');
        }
      });
      q('btn-reset-brain').addEventListener('click', async () => {
        if (!confirm('Reset the chess brain back to Gen 1?')) return;
        await this.trainer.resetBrain();
        this._refreshStats();
        this._refreshBrainView();
        this.notify('Chess brain reset.');
      });

      q('insp-takeover').addEventListener('click', () => {
        const g = this._getFeaturedGame();
        if (!g) return;
        this.playChess = new global.__CC_Chess(g.chess.fen());
        this.playBot = g.chess.turn() === 'w' ? g.black : g.white;
        this.playerColor = g.chess.turn();
        this.boardFlipped = this.playerColor === 'b';
        this.playTrajectory = [];
        this.playRecorded = false;
        this.selectedSquare = null;
        this.legalTargets = [];
        this.lastPlayMove = g.lastMove;
        switchTab('play');
        this._renderBotList();
        this._renderPlayBoard();
        this.notify('Took over game vs ' + this.playBot.name + '!');
      });

      // Play vs Bots controls
      for (const btn of this.root.querySelectorAll('#bot-cat-tabs button')) {
        btn.addEventListener('click', () => {
          this.botCategory = btn.dataset.cat;
          for (const b of this.root.querySelectorAll('#bot-cat-tabs button')) {
            b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          }
          this._renderBotList();
        });
      }
      q('bot-search').addEventListener('input', e => {
        this.botSearchQuery = e.target.value.trim().toLowerCase();
        this._renderBotList();
      });

      // Board Vision AI controls
      const dropzone = q('vision-dropzone');
      const vInput = q('vision-file-input');
      dropzone.addEventListener('click', () => vInput.click());
      dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', e => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const file = e.dataTransfer?.files?.[0];
        if (file) this._handleVisionFile(file);
      });
      vInput.addEventListener('change', e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) this._handleVisionFile(file);
      });
      document.addEventListener('paste', e => {
        if (this.subtab !== 'vision') return;
        const items = e.clipboardData?.items || [];
        for (const it of items) {
          if (it.type.startsWith('image/')) {
            const file = it.getAsFile();
            if (file) this._handleVisionFile(file);
            break;
          }
        }
      });
      q('btn-vision-train').addEventListener('click', () => {
        if (!this.vision) return;
        const res = this.vision.trainOnThemes();
        this._refreshVisionView();
        this.notify(`Vision AI trained on ${res.samples} samples across ${res.themes.length} themes!`);
      });
      q('btn-vision-sample').addEventListener('click', () => this._testVisionSample());
      q('btn-vision-rescan').addEventListener('click', () => this._runVisionScan());
      q('vision-crop-mode').addEventListener('change', () => this._runVisionScan());
      q('vision-flipped').addEventListener('change', e => {
        this.visionFlipped = e.target.checked;
        this._runVisionScan();
      });
      q('vision-turn').addEventListener('change', e => {
        this.visionTurn = e.target.value;
        if (this.visionGrid && this.vision) {
          q('vision-fen').value = this.vision.gridToFen(this.visionGrid, this.visionTurn);
        }
      });
      q('btn-vision-copy-fen').addEventListener('click', () => {
        const fen = q('vision-fen').value.trim();
        if (fen) {
          navigator.clipboard?.writeText(fen);
          this.notify('Detected FEN copied!');
        }
      });
      q('btn-vision-analyze').addEventListener('click', () => this._analyzeVisionPosition());
      q('btn-vision-play').addEventListener('click', () => {
        const fen = q('vision-fen').value.trim();
        if (!fen) return;
        try {
          const test = new global.__CC_Chess(fen);
          this.playChess = test;
          this.playerColor = test.turn();
          this.boardFlipped = this.playerColor === 'b';
          this.playTrajectory = [];
          this.playRecorded = false;
          this.selectedSquare = null;
          this.legalTargets = [];
          this.lastPlayMove = null;
          switchTab('play');
          this._renderPlayBoard();
          this.notify('Loaded Vision position into Play Coaches!');
        } catch {
          this.notify('Invalid FEN — adjust kings or pieces first.');
        }
      });
      q('play-imperfection').addEventListener('change', e => {
        this.humanImperfectionScale = Number(e.target.value);
      });
      q('play-time').addEventListener('change', e => {
        this.timeControl = e.target.value;
        this._resetClocks();
      });
      q('btn-new-game').addEventListener('click', () => this._startNewPlayGame());
      q('btn-reset-game').addEventListener('click', () => {
        if (this.playChess.history().length && !this.playRecorded && !confirm('Reset this coach game from the starting position?')) return;
        this._stopAutoPlay();
        this._startNewPlayGame(true);
      });
      q('btn-undo-move').addEventListener('click', () => this._undoPlayMove());
      q('btn-hint-move').addEventListener('click', () => this._showHint());
      q('btn-flip-board').addEventListener('click', () => {
        this.boardFlipped = !this.boardFlipped;
        this._renderPlayBoard();
      });
      q('btn-resign').addEventListener('click', () => this._resignGame());
      q('btn-copy-pgn').addEventListener('click', () => {
        navigator.clipboard?.writeText(this.playChess.pgn());
        this.notify('PGN copied.');
      });
      q('btn-review-current').addEventListener('click', () => {
        q('rev-pgn').value = this.playChess.pgn();
        switchTab('review');
        this._runReview(this.playChess.pgn());
      });

      // Coach Radar & Auto-Play Menu
      q('coach-radar-toggle').addEventListener('change', e => {
        this.radarEnabled = e.target.checked;
        this._updateCoachRadar();
      });
      q('coach-live-arrows').addEventListener('change', e => {
        this.liveArrows = e.target.checked;
        this._renderPlayArrows();
      });
      q('btn-autoplay-toggle').addEventListener('click', () => {
        if (this.autoPlay) this._stopAutoPlay();
        else this._startAutoPlay();
      });
      q('autoplay-delay').addEventListener('input', e => {
        this.autoPlayDelayMs = Number(e.target.value);
        q('autoplay-delay-out').textContent = (this.autoPlayDelayMs / 1000).toFixed(1) + 's';
      });
      q('autoplay-jitter').addEventListener('change', e => {
        this.autoPlayJitter = e.target.checked;
      });
      q('autoplay-loop').addEventListener('change', e => {
        this.autoLoopGames = e.target.checked;
      });

      // Mobile & Online Companion Sync
      q('btn-copy-mobile-url').addEventListener('click', () => {
        const val = q('mobile-url-input').value;
        if (!val) return;
        navigator.clipboard?.writeText(val);
        this.notify('Mobile link copied!');
      });
      q('mobile-room-id').value = this.syncRoomId;
      q('mobile-room-id').addEventListener('change', e => {
        const clean = e.target.value.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'ink-local';
        this.syncRoomId = clean;
        e.target.value = clean;
        try { localStorage.setItem('inkwork.chess.room', clean); } catch {}
        this._refreshMobileView();
      });
      q('btn-sync-push').addEventListener('click', () => this._pushMobileSync(true));
      q('btn-sync-pull').addEventListener('click', () => this._pullMobileSync(true));
      q('mobile-auto-sync').addEventListener('change', e => {
        this.mobileAutoSync = e.target.checked;
        clearInterval(this._mobileSyncTimer);
        this._mobileSyncTimer = null;
        if (this.mobileAutoSync) {
          this._mobileSyncTimer = setInterval(() => this._tickMobileSync(), 2000);
          this._pushMobileSync(false);
        }
      });

      // Puzzles
      q('pz-next').addEventListener('click', () => {
        this.puzzleIdx = (this.puzzleIdx + 1) % global.ChessFeatures.PUZZLES.length;
        this._loadPuzzle(this.puzzleIdx);
      });
      q('pz-retry').addEventListener('click', () => this._loadPuzzle(this.puzzleIdx));
      q('pz-hint').addEventListener('click', () => {
        const pz = global.ChessFeatures.PUZZLES[this.puzzleIdx];
        this.puzzleStatus = 'Solution: ' + pz.solution.join(' → ');
        this._renderPuzzleBoard();
      });

      // Review
      q('rev-run-last').addEventListener('click', () => {
        const pgn = this.playChess.history().length
          ? this.playChess.pgn()
          : (this.profiles.current().games[0]?.pgn || '');
        if (!pgn) {
          this.notify('Play a game or paste a PGN first.');
          return;
        }
        q('rev-pgn').value = pgn;
        this._runReview(pgn);
      });
      q('rev-run-pgn').addEventListener('click', () => this._runReview(q('rev-pgn').value));

      // Profile form
      q('prof-form').addEventListener('submit', e => {
        e.preventDefault();
        try {
          const acc = this.profiles.createAccount(q('prof-username').value, q('prof-color').value);
          q('prof-username').value = '';
          this._refreshProfileUI();
          this._updatePlayMeta();
          this.notify('Signed in as ' + acc.username);
        } catch (err) {
          this.notify(err.message);
        }
      });
    }

    // --- CLOCKS ---
    _resetClocks() {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
      if (this.timeControl === 'bullet') this.clocks = { w: 60000, b: 60000, inc: 0, lastTick: 0 };
      else if (this.timeControl === 'blitz') this.clocks = { w: 180000, b: 180000, inc: 2000, lastTick: 0 };
      else if (this.timeControl === 'rapid') this.clocks = { w: 600000, b: 600000, inc: 0, lastTick: 0 };
      else this.clocks = { w: Infinity, b: Infinity, inc: 0, lastTick: 0 };
      this._paintClocks();
    }

    _startClockLoop() {
      if (this._clockTimer || this.timeControl === 'unlimited') return;
      this.clocks.lastTick = Date.now();
      this._clockTimer = setInterval(() => {
        if (this.playChess.isGameOver() || this.playRecorded) {
          clearInterval(this._clockTimer);
          this._clockTimer = null;
          return;
        }
        const now = Date.now();
        const dt = now - this.clocks.lastTick;
        this.clocks.lastTick = now;
        const turn = this.playChess.turn();
        this.clocks[turn] = Math.max(0, this.clocks[turn] - dt);
        this._paintClocks();
        if (this.clocks[turn] <= 0) {
          clearInterval(this._clockTimer);
          this._clockTimer = null;
          this._finishByFlag(turn === 'w' ? 'b' : 'w');
        }
      }, 250);
    }

    _paintClocks() {
      const topEl = this.root.querySelector('#clock-top');
      const botEl = this.root.querySelector('#clock-bottom');
      if (!topEl || !botEl) return;
      const topColor = this.boardFlipped ? 'w' : 'b';
      const botColor = this.boardFlipped ? 'b' : 'w';
      const turn = this.playChess.turn();
      topEl.textContent = formatClock(this.clocks[topColor]);
      botEl.textContent = formatClock(this.clocks[botColor]);
      topEl.className = 'cs-clock' + (turn === topColor ? ' active' : '') + (this.clocks[topColor] < 20000 ? ' low' : '');
      botEl.className = 'cs-clock' + (turn === botColor ? ' active' : '') + (this.clocks[botColor] < 20000 ? ' low' : '');
    }

    _finishByFlag(winnerColor) {
      if (this.playRecorded) return;
      this.playRecorded = true;
      this.sfx.play('gameover');
      const resultWhite = winnerColor === 'w' ? 1 : -1;
      const resultStr = winnerColor === 'w' ? '1-0' : '0-1';
      this.root.querySelector('#play-game-status').textContent = `Time out · ${winnerColor === 'w' ? 'White' : 'Black'} wins!`;
      this._saveFinishedGame(resultWhite, resultStr);
      this._scheduleAutoPlay();
    }

    _resignGame() {
      if (this.playRecorded || this.playChess.isGameOver()) return;
      this._stopAutoPlay();
      this.playRecorded = true;
      clearInterval(this._clockTimer);
      this._clockTimer = null;
      this.sfx.play('gameover');
      const winner = this.playerColor === 'w' ? 'b' : 'w';
      this.root.querySelector('#play-game-status').textContent = `You resigned · ${this.playBot.name} wins`;
      this._saveFinishedGame(winner === 'w' ? 1 : -1, winner === 'w' ? '1-0' : '0-1');
    }

    _saveFinishedGame(resultWhite, resultStr) {
      const acc = this.profiles.current();
      const humanBot = { id: 'human', name: acc.username, elo: acc.ratings.blitz };
      const wBot = this.playerColor === 'w' ? humanBot : this.playBot;
      const bBot = this.playerColor === 'b' ? humanBot : this.playBot;
      this.trainer.recordHumanGame(this.playTrajectory, resultWhite, wBot, bBot);

      const score = resultWhite === 0 ? 0.5 : ((resultWhite === 1 && this.playerColor === 'w') || (resultWhite === -1 && this.playerColor === 'b')) ? 1 : 0;
      const oppElo = this.playBot.id === 'brain' ? Math.round(this.trainer.brain.elo) : this.playBot.elo;
      this.profiles.recordGame({
        timeControl: this.timeControl,
        opponentElo: oppElo,
        score,
        pgn: this.playChess.pgn(),
        opening: global.ChessTrainer.detectOpening(this.playChess.history()),
        whiteName: wBot.name,
        blackName: bBot.name,
        result: resultStr
      });
      this._refreshStats();
      this._refreshProfileUI();
    }

    // --- PLAY VS BOTS ---
    _renderBotList() {
      const list = this.root.querySelector('#bot-list');
      if (!list) return;
      list.replaceChildren();
      const brainElo = Math.round(this.trainer.brain.elo);

      const q = this.botSearchQuery;
      const filtered = global.ChessBots.BOTS.filter(b => {
        const catOk = this.botCategory === 'all'
          ? true
          : this.botCategory === 'master'
            ? (b.category === 'master' || b.category === 'special')
            : b.category === this.botCategory;
        if (!catOk) return false;
        if (!q) return true;
        return (
          b.name.toLowerCase().includes(q) ||
          b.title.toLowerCase().includes(q) ||
          b.tagline.toLowerCase().includes(q) ||
          String(b.elo).includes(q)
        );
      });

      const pill = this.root.querySelector('#bot-count-pill');
      if (pill) pill.textContent = `${filtered.length}/${global.ChessBots.BOTS.length}`;

      const toRender = filtered.slice(0, 120);
      for (const bot of toRender) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cs-bot-item';
        btn.setAttribute('aria-pressed', bot.id === this.playBot.id ? 'true' : 'false');
        const elo = bot.id === 'brain' ? brainElo : bot.elo;
        const avatarHtml = bot.avatarArt
          ? `<img src="${bot.avatarArt}" alt="${bot.name}" class="cs-bot-avatar-img">`
          : `<div class="cs-bot-badge" style="background:${bot.color};">${bot.initials}</div>`;
        btn.innerHTML = `
          ${avatarHtml}
          <div style="min-width:0;">
            <strong style="display:block;font-size:12.5px;">${bot.name}</strong>
            <small>${bot.title}</small>
          </div>
          <span class="cs-elo-tag">${elo}</span>
        `;
        btn.addEventListener('click', () => {
          this.playBot = bot;
          this.botChat = bot.quotes[Math.floor(Math.random() * bot.quotes.length)];
          this._renderBotList();
          this._updatePlayMeta();
        });
        list.append(btn);
      }
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:var(--cs-muted);font-size:12px;padding:10px;text-align:center;';
        empty.textContent = 'No coaches matched your search.';
        list.append(empty);
      } else if (filtered.length > toRender.length) {
        const note = document.createElement('div');
        note.style.cssText = 'color:var(--cs-muted);font-size:11px;padding:6px;text-align:center;';
        note.textContent = `Showing top ${toRender.length} of ${filtered.length} coaches — use search to filter.`;
        list.append(note);
      }
      this._updatePlayMeta();
    }

    _startNewPlayGame(keepSide = false) {
      this.playGeneration++;
      this.botThinking = false;
      this.root.querySelector('#promo-overlay').hidden = true;
      clearTimeout(this._autoPlayTimer);
      this._autoPlayTimer = null;
      const side = this.root.querySelector('#play-side').value;
      if (!keepSide) this.playerColor = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
      this.boardFlipped = this.playerColor === 'b';
      this.playChess.reset();
      this.playTrajectory = [];
      this.playRecorded = false;
      this.selectedSquare = null;
      this.legalTargets = [];
      this.hintMove = null;
      this.lastPlayMove = null;
      this._resetClocks();
      this.botChat = this.playBot.quotes[Math.floor(Math.random() * this.playBot.quotes.length)];
      this._renderPlayBoard();
      if (this.playChess.turn() !== this.playerColor) this._triggerBotMove();
      else this._scheduleAutoPlay();
    }

    _undoPlayMove() {
      if (this.botThinking || !this.playChess.history().length) return;
      this._stopAutoPlay();
      this.playChess.undo();
      if (this.playTrajectory.length) this.playTrajectory.pop();
      if (this.playChess.turn() !== this.playerColor && this.playChess.history().length) {
        this.playChess.undo();
        if (this.playTrajectory.length) this.playTrajectory.pop();
      }
      this.selectedSquare = null;
      this.legalTargets = [];
      this.hintMove = null;
      this._renderPlayBoard();
    }

    _showHint() {
      if (this.playChess.isGameOver() || this.playChess.turn() !== this.playerColor) return;
      const hint = this.trainer.brain.chooseBotMove(this.playChess, global.ChessBots.BOT_MAP.magnus, 'play', 200);
      if (hint) {
        this.hintMove = { from: hint.from, to: hint.to };
        this.botChat = `Coach hint: ${hint.san} (${hint.from} → ${hint.to}).`;
        this._renderPlayBoard();
      }
    }

    _recordStep(moveObj) {
      const info = this.trainer.brain.extractFeatures(this.playChess);
      const fen4 = this.playChess.fen().split(' ').slice(0, 4).join(' ');
      this.playTrajectory.push({
        fen: this.playChess.fen(),
        fen4,
        turn: this.playChess.turn(),
        moveSan: moveObj.san,
        feats: info.feats,
        posVec: info.posVec
      });
    }

    _handleSquareClick(sq) {
      if (this.botThinking || this.playRecorded || this.playChess.isGameOver()) return;
      if (this.playChess.turn() !== this.playerColor) return;

      const targetMoves = this.legalTargets.filter(m => m.to === sq);
      if (targetMoves.length) {
        if (targetMoves.some(m => m.promotion)) {
          this._openPromotion(targetMoves);
          return;
        }
        this._executeHumanMove(targetMoves[0]);
        return;
      }

      const piece = this.playChess.get(sq);
      if (piece && piece.color === this.playerColor) {
        this.selectedSquare = sq;
        this.legalTargets = this.playChess.moves({ square: sq, verbose: true });
      } else {
        this.selectedSquare = null;
        this.legalTargets = [];
      }
      this._renderPlayBoard();
    }

    _openPromotion(promoMoves) {
      const overlay = this.root.querySelector('#promo-overlay');
      const box = this.root.querySelector('#promo-box');
      box.replaceChildren();
      for (const type of ['q', 'r', 'b', 'n']) {
        const m = promoMoves.find(x => x.promotion === type);
        if (!m) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = pieceSvg(this.playerColor, type);
        btn.addEventListener('click', () => {
          overlay.hidden = true;
          this._executeHumanMove(m);
        });
        box.append(btn);
      }
      overlay.hidden = false;
    }

    _playMoveSound(moveObj) {
      if (this.playChess.isGameOver()) this.sfx.play('gameover');
      else if (this.playChess.isCheck()) this.sfx.play('check');
      else if (moveObj.captured) this.sfx.play('capture');
      else this.sfx.play('move');
    }

    _executeHumanMove(moveObj) {
      this._startClockLoop();
      this._recordStep(moveObj);
      this.playChess.move(moveObj);
      if (this.timeControl !== 'unlimited') this.clocks[this.playerColor] += this.clocks.inc;
      this.lastPlayMove = { from: moveObj.from, to: moveObj.to };
      this.selectedSquare = null;
      this.legalTargets = [];
      this.hintMove = null;
      this._playMoveSound(moveObj);
      this._renderPlayBoard();
      this._checkPlayGameOver();
      if (!this.playChess.isGameOver()) this._triggerBotMove();
    }

    async _triggerBotMove() {
      const generation = this.playGeneration;
      this.botThinking = true;
      this._updatePlayMeta();
      await new Promise(r => setTimeout(r, 200));
      if (generation !== this.playGeneration) return;
      if (this.playChess.isGameOver() || this.playRecorded) {
        this.botThinking = false;
        return;
      }

      let chosen = null;
      if (this.playBot.style.useStockfish && this.trainer.stockfish.supported) {
        const sfRes = await this.trainer.stockfish.analyze(this.playChess.fen(), { skill: 17, depth: 11, movetime: 240 });
        if (generation !== this.playGeneration) return;
        if (this.playRecorded || this.playChess.isGameOver()) {
          this.botThinking = false;
          this._updatePlayMeta();
          return;
        }
        if (sfRes?.bestmove?.length >= 4) {
          const from = sfRes.bestmove.slice(0, 2);
          const to = sfRes.bestmove.slice(2, 4);
          const promo = sfRes.bestmove[4];
          chosen = this.playChess.moves({ verbose: true }).find(m => m.from === from && m.to === to && (!promo || m.promotion === promo));
        }
      }

      if (!chosen) {
        const scaledBot = {
          ...this.playBot,
          style: {
            ...this.playBot.style,
            temperature: this.playBot.style.temperature * this.humanImperfectionScale,
            blunderRate: Math.min(0.5, this.playBot.style.blunderRate * this.humanImperfectionScale)
          }
        };
        chosen = this.trainer.brain.chooseBotMove(this.playChess, scaledBot, 'play', 250);
      }

      if (chosen) {
        const botColor = this.playChess.turn();
        this._recordStep(chosen);
        this.playChess.move(chosen);
        if (this.timeControl !== 'unlimited') this.clocks[botColor] += this.clocks.inc;
        this.lastPlayMove = { from: chosen.from, to: chosen.to };
        this._playMoveSound(chosen);
        if (chosen.san.includes('+') || chosen.captured || Math.random() < 0.25) {
          this.botChat = this.playBot.quotes[Math.floor(Math.random() * this.playBot.quotes.length)];
        }
      }
      this.botThinking = false;
      this._renderPlayBoard();
      this._checkPlayGameOver();
      if (!this.playChess.isGameOver()) this._scheduleAutoPlay();
    }

    _checkPlayGameOver() {
      if (!this.playChess.isGameOver() || this.playRecorded) return;
      clearInterval(this._clockTimer);
      this._clockTimer = null;
      let resultWhite = 0;
      let resultStr = '1/2-1/2';
      if (this.playChess.isCheckmate()) {
        const winner = this.playChess.turn() === 'w' ? 'b' : 'w';
        resultWhite = winner === 'w' ? 1 : -1;
        resultStr = winner === 'w' ? '1-0' : '0-1';
      }
      this._saveFinishedGame(resultWhite, resultStr);
      this.root.querySelector('#play-train-note').textContent = `Learned! (${this.trainer.brain.gamesTrained} games)`;
      this._scheduleAutoPlay();
    }

    _renderPlayBoard() {
      const boardEl = this.root.querySelector('#play-board');
      if (!boardEl) return;
      boardEl.replaceChildren();

      const legalSet = new Map();
      for (const m of this.legalTargets) legalSet.set(m.to, m);
      const board = this.playChess.board();
      const inCheck = this.playChess.isCheck();
      const turn = this.playChess.turn();
      const sliding = this.lastPlayMove !== this.animatedPlayMove && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.animatedPlayMove = this.lastPlayMove;

      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const r = this.boardFlipped ? 7 - vr : vr;
          const c = this.boardFlipped ? 7 - vc : vc;
          const sqName = FILES[c] + (8 - r);
          const piece = board[r][c];

          const sqEl = document.createElement('div');
          sqEl.className = 'cs-sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
          if (this.selectedSquare === sqName) sqEl.classList.add('selected');
          if (this.lastPlayMove && (this.lastPlayMove.from === sqName || this.lastPlayMove.to === sqName)) sqEl.classList.add('last');
          if (this.hintMove && (this.hintMove.from === sqName || this.hintMove.to === sqName)) sqEl.classList.add('hint');
          if (inCheck && piece && piece.type === 'k' && piece.color === turn) sqEl.classList.add('check');

          if (vc === 0) sqEl.insertAdjacentHTML('beforeend', `<span class="cs-coord-r">${8 - r}</span>`);
          if (vr === 7) sqEl.insertAdjacentHTML('beforeend', `<span class="cs-coord-f">${FILES[c]}</span>`);
          if (legalSet.has(sqName)) sqEl.insertAdjacentHTML('beforeend', `<div class="${piece ? 'cs-ring' : 'cs-dot'}"></div>`);
          if (piece) sqEl.insertAdjacentHTML('beforeend', pieceSvg(piece.color, piece.type));

          sqEl.addEventListener('click', () => this._handleSquareClick(sqName));
          boardEl.append(sqEl);
          if (sliding && piece && this.lastPlayMove?.to === sqName) {
            const from = this.lastPlayMove.from;
            const orientation = this.boardFlipped ? -1 : 1;
            const dx = (FILES.indexOf(from[0]) - c) * orientation;
            const dy = (8 - Number(from[1]) - r) * orientation;
            const size = boardEl.clientWidth / 8;
            sqEl.querySelector('.cs-piece')?.animate([
              { transform: 'translate(' + dx * size + 'px,' + dy * size + 'px)' },
              { transform: 'translate(0,0)' }
            ], { duration: 260, easing: 'cubic-bezier(.22,.72,.24,1)' });
          }
        }
      }
      this._updatePlayMeta();
      this._paintClocks();
      this._updateCoachRadar();
    }

    _updatePlayMeta() {
      const q = id => this.root.querySelector('#' + id);
      const bot = this.playBot;
      const acc = this.profiles.current();
      const brainElo = Math.round(this.trainer.brain.elo);
      const botElo = bot.id === 'brain' ? brainElo : bot.elo;

      const topAv = q('play-top-avatar');
      if (bot.avatarArt) {
        topAv.innerHTML = `<img src="${bot.avatarArt}" alt="${bot.name}" class="cs-bot-avatar-img">`;
        topAv.style.background = 'transparent';
      } else {
        topAv.textContent = bot.initials;
        topAv.style.background = bot.color;
      }
      q('play-top-name').textContent = `${bot.name} (${botElo})`;
      q('play-top-title').textContent = bot.title;

      q('play-bot-avatar').textContent = acc.username.slice(0, 2).toUpperCase();
      q('play-bot-avatar').style.background = acc.color;
      const bucket = this.timeControl === 'bullet' ? 'bullet' : this.timeControl === 'rapid' ? 'rapid' : 'blitz';
      q('play-bottom-name').textContent = `${acc.username} (${acc.ratings[bucket]})`;

      q('chat-bot-name').textContent = bot.name;
      q('chat-bot-msg').textContent = this.botChat;

      if (!this.playRecorded) {
        let status = this.playChess.turn() === this.playerColor ? 'Your turn' : `${bot.name} thinking…`;
        if (this.playChess.isCheckmate()) status = `Checkmate · ${this.playChess.turn() === 'w' ? 'Black' : 'White'} wins!`;
        else if (this.playChess.isDraw()) status = 'Draw';
        else if (this.playChess.isCheck()) status += ' · Check!';
        q('play-game-status').textContent = status;
      }

      const evalSide = this.trainer.brain.evaluateFast(this.playChess, true);
      const whiteCp = this.playChess.turn() === 'w' ? evalSide : -evalSide;
      const pct = Math.max(5, Math.min(95, 50 + 50 * Math.tanh(whiteCp / 450)));
      q('play-eval-fill').style.height = (this.boardFlipped ? 100 - pct : pct) + '%';

      const hist = this.playChess.history();
      q('play-opening-name').textContent = global.ChessTrainer.detectOpening(hist);
      const movesEl = q('play-move-list');
      movesEl.replaceChildren();
      for (let i = 0; i < hist.length; i += 2) {
        movesEl.insertAdjacentHTML('beforeend',
          `<span class="cs-move-n">${Math.floor(i / 2) + 1}.</span>` +
          `<span class="cs-move-s ${i === hist.length - 1 ? 'latest' : ''}">${hist[i]}</span>` +
          `<span class="cs-move-s ${i + 1 === hist.length - 1 ? 'latest' : ''}">${hist[i + 1] || ''}</span>`
        );
      }
      movesEl.scrollTop = movesEl.scrollHeight;
    }

    // --- PUZZLES ---
    _loadPuzzle(idx) {
      const pz = global.ChessFeatures.PUZZLES[idx];
      this.puzzleChess = new global.__CC_Chess(pz.fen);
      this.puzzleStep = 0;
      this.puzzleSelected = null;
      this.puzzleLegal = [];
      this.puzzleStatus = 'Find the best move!';
      this._renderPuzzleBoard();
    }

    _renderPuzzleBoard() {
      const pz = global.ChessFeatures.PUZZLES[this.puzzleIdx];
      const q = id => this.root.querySelector('#' + id);
      q('pz-theme').textContent = pz.theme;
      q('pz-title').textContent = pz.title;
      q('pz-info').textContent = `Rating ${pz.rating} · ${this.puzzleChess.turn() === 'w' ? 'White' : 'Black'} to move`;
      q('pz-status').textContent = this.puzzleStatus;
      q('pz-rating').textContent = String(this.profiles.current().ratings.puzzle);

      const boardEl = q('puzzle-board');
      boardEl.replaceChildren();
      const legalSet = new Set(this.puzzleLegal.map(m => m.to));
      const board = this.puzzleChess.board();

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const sq = FILES[c] + (8 - r);
          const piece = board[r][c];
          const el = document.createElement('div');
          el.className = 'cs-sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
          if (this.puzzleSelected === sq) el.classList.add('selected');
          if (legalSet.has(sq)) el.insertAdjacentHTML('beforeend', `<div class="${piece ? 'cs-ring' : 'cs-dot'}"></div>`);
          if (piece) el.insertAdjacentHTML('beforeend', pieceSvg(piece.color, piece.type));
          el.addEventListener('click', () => this._handlePuzzleClick(sq));
          boardEl.append(el);
        }
      }
    }

    _handlePuzzleClick(sq) {
      const pz = global.ChessFeatures.PUZZLES[this.puzzleIdx];
      if (this.puzzleStep >= pz.solution.length) return;
      const hit = this.puzzleLegal.find(m => m.to === sq);
      if (hit) {
        const expected = pz.solution[this.puzzleStep];
        if (hit.san.replace(/[+#]/g, '') === expected.replace(/[+#]/g, '')) {
          this.puzzleChess.move(hit);
          this.puzzleStep++;
          this.puzzleSelected = null;
          this.puzzleLegal = [];
          this.sfx.play(hit.captured ? 'capture' : 'move');
          if (this.puzzleStep >= pz.solution.length) {
            this.puzzleStatus = 'Solved! +16 Puzzle Rating';
            this.sfx.play('gameover');
            this.profiles.recordPuzzle(true);
            this._refreshProfileUI();
          } else {
            this.puzzleStatus = 'Correct! Opponent replies…';
            setTimeout(() => {
              this.puzzleChess.move(pz.solution[this.puzzleStep]);
              this.puzzleStep++;
              this.puzzleStatus = 'Keep going!';
              this._renderPuzzleBoard();
            }, 300);
          }
        } else {
          this.puzzleStatus = 'Not the best move — try again! (-10 rating)';
          this.profiles.recordPuzzle(false);
          this._refreshProfileUI();
          this.puzzleSelected = null;
          this.puzzleLegal = [];
        }
        this._renderPuzzleBoard();
        return;
      }

      const p = this.puzzleChess.get(sq);
      if (p && p.color === this.puzzleChess.turn()) {
        this.puzzleSelected = sq;
        this.puzzleLegal = this.puzzleChess.moves({ square: sq, verbose: true });
      } else {
        this.puzzleSelected = null;
        this.puzzleLegal = [];
      }
      this._renderPuzzleBoard();
    }

    // --- REVIEW ---
    _runReview(pgnText) {
      const res = global.ChessFeatures.analyzeGameHistory(pgnText, this.trainer.brain);
      const tbl = this.root.querySelector('#rev-table tbody');
      const sum = this.root.querySelector('#rev-summary');
      if (!res || !res.moves.length) {
        this.notify('Could not parse moves from PGN.');
        return;
      }
      sum.innerHTML = `
        <span class="cs-pill">White Accuracy: <strong style="color:var(--cs-green);">${res.whiteAcc}%</strong></span>
        <span class="cs-pill">Black Accuracy: <strong style="color:var(--cs-green);">${res.blackAcc}%</strong></span>
      `;
      tbl.innerHTML = res.moves.map(m => {
        const cls = m.quality === 'Best' ? 'cs-q-best' : m.quality === 'Good' ? 'cs-q-good' : m.quality === 'Inaccuracy' ? 'cs-q-inacc' : 'cs-q-blunder';
        return `<tr>
          <td>${Math.ceil(m.ply / 2)}${m.turn === 'w' ? '.' : '...'}</td>
          <td><strong>${m.san}</strong></td>
          <td>${m.bestSan}</td>
          <td>${(m.evalCp / 100).toFixed(2)}</td>
          <td><span class="cs-quality-pill ${cls}">${m.quality}</span></td>
        </tr>`;
      }).join('');
    }

    // --- PROFILE ---
    _refreshProfileUI() {
      const acc = this.profiles.current();
      const q = id => this.root.querySelector('#' + id);
      q('sb-avatar').textContent = acc.username.slice(0, 2).toUpperCase();
      q('sb-avatar').style.background = acc.color;
      q('sb-username').textContent = acc.username;
      q('sb-ratings').textContent = `Blitz ${acc.ratings.blitz} · Puzzle ${acc.ratings.puzzle}`;

      const list = q('prof-list');
      if (list) {
        list.replaceChildren();
        for (const a of this.profiles.accounts) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cs-bot-item';
          btn.setAttribute('aria-pressed', a.id === acc.id ? 'true' : 'false');
          btn.innerHTML = `
            <div class="cs-bot-badge" style="background:${a.color};">${a.username.slice(0, 2).toUpperCase()}</div>
            <div><strong style="font-size:12.5px;">${a.username}</strong><small>Blitz ${a.ratings.blitz} · Rapid ${a.ratings.rapid}</small></div>
            <span class="cs-elo-tag">${a.games.length} games</span>
          `;
          btn.addEventListener('click', () => {
            this.profiles.switchAccount(a.id);
            this._refreshProfileUI();
            this._updatePlayMeta();
          });
          list.append(btn);
        }
      }

      const arch = q('prof-archive-table')?.querySelector('tbody');
      if (arch) {
        arch.innerHTML = acc.games.length ? acc.games.map((g, i) => `
          <tr>
            <td><strong>${g.white}</strong> vs ${g.black}</td>
            <td>${g.result}</td>
            <td>${g.opening}</td>
            <td><button type="button" class="cs-btn" data-rev-idx="${i}">Review</button></td>
          </tr>
        `).join('') : `<tr><td colspan="4" style="color:var(--cs-muted);">No finished games yet. Play a match against any bot!</td></tr>`;

        for (const btn of arch.querySelectorAll('[data-rev-idx]')) {
          btn.addEventListener('click', () => {
            const game = acc.games[Number(btn.dataset.revIdx)];
            if (!game?.pgn) return;
            q('rev-pgn').value = game.pgn;
            this.root.querySelector('[data-subtab="review"]').click();
            this._runReview(game.pgn);
          });
        }
      }
    }

    // --- ARENA & BRAIN EXPORT ---
    _downloadBrainJSON() {
      const data = this.trainer.brain.toJSON();
      downloadFile(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `inkwork-chess-brain-gen${data.generation}.json`);
      this.notify('Chess brain JSON downloaded.');
    }

    async _downloadBrainSQLite() {
      if (!this.loadSQLite) return;
      let db;
      try {
        const SQL = await this.loadSQLite();
        const data = this.trainer.brain.toJSON();
        db = new SQL.Database();
        db.run(`CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
          CREATE TABLE feature_weights (idx INTEGER PRIMARY KEY, name TEXT NOT NULL, weight REAL NOT NULL);
          CREATE TABLE neural_weights (layer TEXT PRIMARY KEY, shape TEXT NOT NULL, weights_json TEXT NOT NULL);
          CREATE TABLE opening_book (fen4 TEXT NOT NULL, move_san TEXT NOT NULL, games INTEGER, wins INTEGER, draws INTEGER, losses INTEGER, PRIMARY KEY(fen4, move_san));
          CREATE TABLE bot_leaderboard (bot_id TEXT PRIMARY KEY, name TEXT, elo INTEGER, games INTEGER, wins INTEGER, draws INTEGER, losses INTEGER);
          CREATE TABLE elo_history (game INTEGER PRIMARY KEY, elo INTEGER, loss REAL);`);
        db.run('BEGIN');
        for (const [k, v] of [['format', 'inkwork-chess-brain'], ['generation', String(data.generation)], ['gamesTrained', String(data.gamesTrained)], ['elo', String(data.elo)], ['exportedAt', data.exportedAt]]) {
          db.run('INSERT INTO metadata VALUES (?, ?)', [k, v]);
        }
        data.featureWeights.forEach((w, idx) => db.run('INSERT INTO feature_weights VALUES (?, ?, ?)', [idx, global.CHESS_FEATURE_NAMES[idx] || ('F' + idx), w]));
        db.run('INSERT INTO neural_weights VALUES (?, ?, ?)', ['w1', '24x32', JSON.stringify(data.w1)]);
        db.run('INSERT INTO neural_weights VALUES (?, ?, ?)', ['b1', '24', JSON.stringify(data.b1)]);
        db.run('INSERT INTO neural_weights VALUES (?, ?, ?)', ['w2', '24', JSON.stringify(data.w2)]);
        db.run('INSERT INTO neural_weights VALUES (?, ?, ?)', ['b2', '1', JSON.stringify([data.b2])]);
        for (const [fen4, entry] of Object.entries(data.openingBook)) {
          for (const [san, s] of Object.entries(entry.moves)) db.run('INSERT INTO opening_book VALUES (?, ?, ?, ?, ?, ?)', [fen4, san, s.n, s.w, s.d, s.l]);
        }
        for (const [id, s] of Object.entries(data.botStats)) db.run('INSERT INTO bot_leaderboard VALUES (?, ?, ?, ?, ?, ?, ?)', [id, s.name, s.elo, s.g, s.w, s.d, s.l]);
        for (const h of data.eloHistory) db.run('INSERT OR REPLACE INTO elo_history VALUES (?, ?, ?)', [h.game, h.elo, h.loss]);
        db.run('COMMIT');
        downloadFile(new Blob([db.export()], { type: 'application/vnd.sqlite3' }), `inkwork-chess-brain-gen${data.generation}.sqlite`);
        this.notify('Chess brain SQLite database downloaded.');
      } catch {
        this.notify('SQLite export failed.');
      } finally {
        db?.close();
      }
    }

    _rebuildArenaWall() {
      const grid = this.root.querySelector('#arena-grid');
      if (!grid) return;
      grid.replaceChildren();
      this.miniCards.clear();

      const countEl = this.root.querySelector('#arena-visible-count');
      if (countEl) countEl.textContent = String(this.trainer.games.length);

      for (const g of this.trainer.games) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'cs-mini-card';
        card.innerHTML = `
          <div class="cs-mini-row"><span data-role="b-name"></span><span data-role="b-elo"></span></div>
          <div class="cs-mini-board"><canvas></canvas><span class="cs-mini-badge" hidden></span></div>
          <div class="cs-mini-row"><span data-role="w-name"></span><span data-role="w-elo"></span></div>
        `;
        card.addEventListener('click', () => {
          this.selectedArenaGameId = g.id;
          for (const c of this.miniCards.values()) c.card.removeAttribute('data-selected');
          card.setAttribute('data-selected', 'true');
          this._renderFeaturedInspector();
        });
        grid.append(card);
        const refs = {
          card,
          canvas: card.querySelector('canvas'),
          bName: card.querySelector('[data-role="b-name"]'),
          bElo: card.querySelector('[data-role="b-elo"]'),
          wName: card.querySelector('[data-role="w-name"]'),
          wElo: card.querySelector('[data-role="w-elo"]'),
          badge: card.querySelector('.cs-mini-badge')
        };
        this.miniCards.set(g.id, refs);
        this._paintMiniCard(g, refs);
      }
      if (!this.selectedArenaGameId && this.trainer.games.length) this.selectedArenaGameId = this.trainer.games[0].id;
      this._renderFeaturedInspector();
    }

    _paintMiniCard(g, refs) {
      const brainElo = Math.round(this.trainer.brain.elo);
      refs.bName.textContent = g.black.name;
      refs.bElo.textContent = String(g.black.id === 'brain' ? brainElo : g.black.elo);
      refs.wName.textContent = g.white.name;
      refs.wElo.textContent = String(g.white.id === 'brain' ? brainElo : g.white.elo);
      refs.badge.hidden = !g.result;
      if (g.result) refs.badge.textContent = g.result;
      drawCanvasBoard(refs.canvas, g.chess, g.lastMove, 114, this.boardTheme);
    }

    _onTrainerUpdate(dirtyIds) {
      if (Date.now() - (this._lastStatsAt || 0) >= 300) this._refreshStats();
      if (this.subtab === 'brain' && this.trainer.brain.gamesTrained % 2 === 0) this._refreshBrainView();
      if (this.subtab !== 'arena') return;

      const currentIds = new Set(this.trainer.games.map(g => g.id));
      let needsSync = this.miniCards.size !== this.trainer.games.length;
      if (!needsSync) for (const id of currentIds) if (!this.miniCards.has(id)) { needsSync = true; break; }

      if (needsSync) {
        const grid = this.root.querySelector('#arena-grid');
        if (grid && grid.children.length === this.trainer.games.length) {
          const newMap = new Map();
          const children = [...grid.children];
          this.trainer.games.forEach((g, idx) => {
            const card = children[idx];
            card.setAttribute('data-selected', g.id === this.selectedArenaGameId ? 'true' : 'false');
            const refs = {
              card,
              canvas: card.querySelector('canvas'),
              bName: card.querySelector('[data-role="b-name"]'),
              bElo: card.querySelector('[data-role="b-elo"]'),
              wName: card.querySelector('[data-role="w-name"]'),
              wElo: card.querySelector('[data-role="w-elo"]'),
              badge: card.querySelector('.cs-mini-badge')
            };
            card.onclick = () => {
              this.selectedArenaGameId = g.id;
              for (const c of this.miniCards.values()) c.card.removeAttribute('data-selected');
              card.setAttribute('data-selected', 'true');
              this._renderFeaturedInspector();
            };
            newMap.set(g.id, refs);
            this._paintMiniCard(g, refs);
          });
          this.miniCards = newMap;
        } else {
          this._rebuildArenaWall();
        }
      } else if (dirtyIds) {
        for (const g of this.trainer.games) {
          if (dirtyIds.has(g.id)) {
            const refs = this.miniCards.get(g.id);
            if (refs) this._paintMiniCard(g, refs);
          }
        }
      }
      this._renderFeaturedInspector();
    }

    _getFeaturedGame() {
      return this.trainer.games.find(g => g.id === this.selectedArenaGameId) || this.trainer.games[0] || null;
    }

    _renderFeaturedInspector() {
      const g = this._getFeaturedGame();
      if (!g) return;
      const q = id => this.root.querySelector('#' + id);
      const brainElo = Math.round(this.trainer.brain.elo);
      q('insp-black').textContent = `${g.black.name} (${g.black.id === 'brain' ? brainElo : g.black.elo})`;
      q('insp-white').textContent = `${g.white.name} (${g.white.id === 'brain' ? brainElo : g.white.elo})`;
      q('insp-opening').textContent = g.opening;
      q('insp-status').textContent = g.result ? `${g.result} · ${g.statusText}` : `Move ${g.chess.moveNumber()}`;
      const cp = g.evalCp || 0;
      q('insp-eval-fill').style.height = Math.max(5, Math.min(95, 50 + 50 * Math.tanh(cp / 450))) + '%';
      q('insp-eval-text').textContent = (cp >= 0 ? '+' : '') + (cp / 100).toFixed(2);
      drawCanvasBoard(q('insp-canvas'), g.chess, g.lastMove, 260, this.boardTheme);
      const hist = g.chess.history();
      let out = '';
      for (let i = 0; i < hist.length; i += 2) out += `${Math.floor(i / 2) + 1}. ${hist[i]} ${hist[i + 1] || ''}  `;
      q('insp-moves').textContent = out || 'Starting position…';
    }

    _refreshStats() {
      this._lastStatsAt = Date.now();
      const b = this.trainer.brain;
      const q = id => this.root.querySelector('#' + id);
      const hosted = this.subtab === 'online';
      const progress = this.hostedProgress;
      q('cs-games').textContent = hosted ? progress?.gamesTrained.toLocaleString() ?? '—' : b.gamesTrained.toLocaleString();
      if (hosted) {
        q('sb-games').textContent = b.gamesTrained.toLocaleString();
        q('sb-elo').textContent = String(Math.round(b.elo));
        q('cs-gps').textContent = progress ? '+' + progress.gamesAdded.toLocaleString() + ' last batch' : 'Server training';
        q('cs-plies').textContent = progress?.pliesLearned.toLocaleString() ?? '—';
        q('cs-mps').textContent = progress ? 'Across all devices' : 'Waiting for checkpoint';
        q('cs-elo').textContent = progress ? String(Math.round(progress.elo)) : '—';
        q('cs-gen').textContent = progress ? 'Gen ' + progress.generation : '—';
        q('cs-loss').textContent = progress?.lossEma.toFixed(3) ?? '—';
        q('cs-book').textContent = progress ? progress.bookNodes.toLocaleString() + ' book nodes' : '—';
        q('cs-sf').textContent = 'Hosted self-play';
        const updated = progress ? new Date(progress.exportedAt) : null;
        const stamp = updated?.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
        q('cs-sf-sub').textContent = !updated ? (this.hostedError ? 'Checkpoint unavailable' : 'Loading checkpoint…') :
          this.hostedError ? 'Last saved · ' + stamp : 'Updated · ' + stamp;
        return;
      }
      q('sb-games').textContent = b.gamesTrained.toLocaleString();
      q('cs-gps').textContent = this.trainer.gamesPerSec.toFixed(1) + ' games/s';
      q('cs-plies').textContent = b.pliesLearned.toLocaleString();
      q('cs-mps').textContent = !this.trainer.running ? 'Training paused' :
        this.trainer.suspended ? 'Waiting for Chess Lab' : Math.round(this.trainer.movesPerSec) + ' moves/s';
      q('cs-elo').textContent = String(Math.round(b.elo));
      q('sb-elo').textContent = String(Math.round(b.elo));
      q('cs-gen').textContent = 'Gen ' + b.generation;
      q('cs-loss').textContent = b.lossEma.toFixed(3);
      q('cs-book').textContent = Object.keys(b.openingBook).length.toLocaleString() + ' book nodes';
      q('cs-sf').textContent = this.trainer.stockfish.ready ? 'Stockfish + Neural' : 'Local engine';
      q('cs-sf-sub').textContent = this.trainer.stockfish.ready ? `WASM · ${b.teacherDistillCount.toLocaleString()} distilled` : 'Neural training';
    }

    _refreshBrainView() {
      const b = this.trainer.brain;
      const sumEl = this.root.querySelector('#brain-backup-summary');
      if (sumEl) {
        const vCount = this.vision?.trainedSamples || 0;
        const accCount = this.profiles.accounts.length;
        const gameCount = this.profiles.accounts.reduce((s, a) => s + (a.games?.length || 0), 0);
        sumEl.textContent = `Brain: ${b.gamesTrained.toLocaleString()} games (Gen ${b.generation}, Elo ${Math.round(b.elo)}) · Opening Book: ${Object.keys(b.openingBook).length} positions · Vision AI: ${vCount} samples · Profiles: ${accCount} (${gameCount} saved games).`;
      }
      const chart = this.root.querySelector('#brain-elo-chart');
      if (chart) this._drawEloChart(chart, b.eloHistory);

      const featTbl = this.root.querySelector('#brain-features-table');
      if (featTbl) {
        featTbl.innerHTML = `<thead><tr><th>Feature</th><th>Learned Weight (cp)</th></tr></thead><tbody>` +
          Array.from(b.featureWeights, (w, i) => `<tr><td>${global.CHESS_FEATURE_NAMES[i]}</td><td><strong>${w.toFixed(1)}</strong></td></tr>`).join('') + `</tbody>`;
      }

      const openTbl = this.root.querySelector('#brain-openings-table');
      if (openTbl) {
        const top = Object.entries(b.openingBook).sort((a, c) => c[1].total - a[1].total).slice(0, 12);
        openTbl.innerHTML = `<thead><tr><th>Position</th><th>Best</th><th>Games</th><th>W/D/L</th></tr></thead><tbody>` +
          (top.length ? top.map(([fen4, entry]) => {
            const best = Object.entries(entry.moves).sort((x, y) => y[1].n - x[1].n)[0];
            const [san, st] = best || ['-', { w: 0, d: 0, l: 0 }];
            return `<tr><td style="font-family:monospace;font-size:10.5px;">${fen4.slice(0, 22)}…</td><td><strong>${san}</strong></td><td>${entry.total}</td><td>${st.w}/${st.d}/${st.l}</td></tr>`;
          }).join('') : `<tr><td colspan="4" style="color:var(--cs-muted);">Training games populate this automatically…</td></tr>`) + `</tbody>`;
      }

      const botsTbl = this.root.querySelector('#brain-bots-table');
      if (botsTbl) {
        const rows = Object.values(b.botStats).sort((a, c) => ((c.w + 0.5 * c.d) / Math.max(1, c.g)) - ((a.w + 0.5 * a.d) / Math.max(1, a.g)));
        botsTbl.innerHTML = `<thead><tr><th>Bot</th><th>Elo</th><th>Games</th><th>Win %</th></tr></thead><tbody>` +
          (rows.length ? rows.map(r => `<tr><td><strong>${r.name}</strong></td><td>${r.id === 'brain' ? Math.round(b.elo) : r.elo}</td><td>${r.g}</td><td>${((r.w + 0.5 * r.d) / Math.max(1, r.g) * 100).toFixed(1)}%</td></tr>`).join('')
            : `<tr><td colspan="4" style="color:var(--cs-muted);">Waiting for completed arena games…</td></tr>`) + `</tbody>`;
      }
    }

    _drawEloChart(canvas, history) {
      const w = canvas.clientWidth || 380;
      const h = 185;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      if (!history || history.length < 2) {
        ctx.fillStyle = '#a7a6a2';
        ctx.font = '12.5px "Segoe UI", sans-serif';
        ctx.fillText('Elo chart updates every 10 completed games…', 14, 92);
        return;
      }

      const elos = history.map(p => p.elo);
      const minE = Math.min(...elos) - 25;
      const maxE = Math.max(...elos) + 25;
      const padL = 42, padR = 14, padT = 16, padB = 22;
      const cw = w - padL - padR;
      const ch = h - padT - padB;

      ctx.strokeStyle = '#3f3d39';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 3; i++) {
        const y = padT + (ch * i) / 3;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillStyle = '#a7a6a2';
        ctx.font = '10.5px "Segoe UI", sans-serif';
        ctx.fillText(String(Math.round(maxE - ((maxE - minE) * i) / 3)), 6, y + 4);
      }

      ctx.strokeStyle = '#81b64c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      history.forEach((pt, idx) => {
        const x = padL + (idx / (history.length - 1)) * cw;
        const y = padT + (1 - (pt.elo - minE) / Math.max(1, maxE - minE)) * ch;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // --- PRO COACH & CHECKMATE-IN-2 RADAR ---
    _updateCoachRadar() {
      const q = id => this.root.querySelector('#' + id);
      const card = q('coach-radar-card');
      const badge = q('coach-mate-badge');
      const lineEl = q('coach-radar-line');
      if (!card || !badge || !lineEl) return;

      if (!this.radarEnabled) {
        this.lastRadarResult = null;
        card.classList.remove('is-mate');
        badge.className = 'cs-mate-badge idle';
        badge.textContent = 'Off';
        lineEl.textContent = 'Coach Radar paused.';
        this._renderPlayArrows();
        return;
      }

      if (this.playChess.isGameOver()) {
        this.lastRadarResult = null;
        card.classList.remove('is-mate');
        badge.className = 'cs-mate-badge idle';
        badge.textContent = this.playChess.isCheckmate() ? 'Checkmate' : 'Finished';
        lineEl.textContent = this.playChess.isCheckmate()
          ? 'Game finished by checkmate.'
          : 'Game ended in a draw.';
        this._renderPlayArrows();
        return;
      }

      const mate = this.trainer.brain.findForcedMate(this.playChess, 2, 55);
      if (mate) {
        this.lastRadarResult = mate;
        card.classList.add('is-mate');
        badge.className = 'cs-mate-badge';
        badge.textContent = `CHECKMATE IN ${mate.mateIn}!`;
        const sideLabel = this.playChess.turn() === 'w' ? 'White' : 'Black';
        lineEl.textContent = `${sideLabel} forced Mate in ${mate.mateIn}: ${mate.line.join('  ')}`;
        this._renderPlayArrows();
        return;
      }

      card.classList.remove('is-mate');
      badge.className = 'cs-mate-badge idle';
      const evalSide = this.trainer.brain.evaluateFast(this.playChess, true);
      const whiteCp = this.playChess.turn() === 'w' ? evalSide : -evalSide;
      const evalStr = (whiteCp >= 0 ? '+' : '') + (whiteCp / 100).toFixed(2);

      if (this.playChess.turn() === this.playerColor) {
        const pro = global.ChessBots.BOT_MAP.fabiano || global.ChessBots.BOT_MAP.magnus;
        const best = this.trainer.brain.chooseBotMove(this.playChess, pro, 'play', 95);
        if (best) {
          this.lastRadarResult = {
            mateIn: 0,
            bestMove: best,
            arrows: [{ from: best.from, to: best.to, role: 'coach' }]
          };
          badge.textContent = `Eval ${evalStr}`;
          lineEl.textContent = `Pro Coach: ${best.san} (${best.from} → ${best.to}) · Opening: ${global.ChessTrainer.detectOpening(this.playChess.history())}`;
        }
      } else {
        this.lastRadarResult = null;
        badge.textContent = `Eval ${evalStr}`;
        lineEl.textContent = `Waiting for ${this.playBot.name}… (${global.ChessTrainer.detectOpening(this.playChess.history())})`;
      }
      this._renderPlayArrows();
    }

    _squareCenter(sq) {
      const f = sq.charCodeAt(0) - 97;
      const r = 8 - Number(sq[1]);
      const vc = this.boardFlipped ? 7 - f : f;
      const vr = this.boardFlipped ? 7 - r : r;
      return { x: vc * 100 + 50, y: vr * 100 + 50 };
    }

    _renderPlayArrows() {
      const layer = this.root.querySelector('#play-arrows-layer');
      if (!layer) return;
      layer.replaceChildren();
      if (!this.liveArrows && !this.hintMove) return;

      const arrows = [];
      if (this.liveArrows && this.lastRadarResult?.arrows?.length) {
        arrows.push(...this.lastRadarResult.arrows);
      } else if (this.hintMove) {
        arrows.push({ from: this.hintMove.from, to: this.hintMove.to, role: 'coach' });
      }

      const ns = 'http://www.w3.org/2000/svg';
      for (const a of arrows) {
        const p1 = this._squareCenter(a.from);
        const p2 = this._squareCenter(a.to);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const tx = p2.x - (dx / len) * 20;
        const ty = p2.y - (dy / len) * 20;
        const sx = p1.x + (dx / len) * 14;
        const sy = p1.y + (dy / len) * 14;

        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', String(sx));
        line.setAttribute('y1', String(sy));
        line.setAttribute('x2', String(tx));
        line.setAttribute('y2', String(ty));
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('opacity', a.role === 'reply' ? '0.82' : '0.92');

        if (a.role === 'mate' || a.role === 'mate2') {
          line.setAttribute('stroke', '#84cc16');
          line.setAttribute('stroke-width', a.role === 'mate' ? '16' : '12');
          line.setAttribute('marker-end', 'url(#cs-arrow-mate)');
          if (a.role === 'mate2') line.setAttribute('stroke-dasharray', '18 12');
        } else if (a.role === 'reply') {
          line.setAttribute('stroke', '#f59e0b');
          line.setAttribute('stroke-width', '11');
          line.setAttribute('stroke-dasharray', '14 10');
          line.setAttribute('marker-end', 'url(#cs-arrow-reply)');
        } else {
          line.setAttribute('stroke', '#38bdf8');
          line.setAttribute('stroke-width', '13');
          line.setAttribute('marker-end', 'url(#cs-arrow-coach)');
        }
        layer.append(line);
      }
    }

    // --- OFFLINE AUTO-PLAY WITH WAIT TIME ---
    _syncAutoPlayUI(statusText) {
      const btn = this.root.querySelector('#btn-autoplay-toggle');
      const st = this.root.querySelector('#autoplay-status');
      if (btn) {
        btn.textContent = this.autoPlay ? '⏹ Stop Auto-Play' : '▶ Start Auto-Play (Pro / Brain)';
        btn.className = this.autoPlay ? 'cs-btn danger' : 'cs-btn green';
      }
      if (st) {
        st.textContent = statusText || (this.autoPlay ? 'Active' : 'Stopped');
        st.classList.toggle('active', this.autoPlay);
      }
    }

    _startAutoPlay() {
      this.autoPlay = true;
      this._syncAutoPlayUI('Starting…');
      this._scheduleAutoPlay();
    }

    _stopAutoPlay() {
      this.autoPlay = false;
      clearTimeout(this._autoPlayTimer);
      this._autoPlayTimer = null;
      this._syncAutoPlayUI('Stopped');
    }

    _scheduleAutoPlay() {
      clearTimeout(this._autoPlayTimer);
      this._autoPlayTimer = null;
      if (!this.autoPlay) {
        this._syncAutoPlayUI('Stopped');
        return;
      }

      if (this.playChess.isGameOver() || this.playRecorded) {
        if (!this.autoLoopGames) {
          this._stopAutoPlay();
          return;
        }
        const waitMs = Math.max(500, this.autoPlayDelayMs);
        this._syncAutoPlayUI(`New game in ${(waitMs / 1000).toFixed(1)}s…`);
        this._autoPlayTimer = setTimeout(() => {
          this._autoPlayTimer = null;
          if (!this.autoPlay) return;
          this._startNewPlayGame();
        }, waitMs);
        return;
      }

      if (this.botThinking || this.playChess.turn() !== this.playerColor) {
        this._syncAutoPlayUI('Waiting for bot…');
        return;
      }

      const base = this.autoPlayDelayMs;
      const waitMs = Math.max(250, Math.round(this.autoPlayJitter ? base * (0.7 + Math.random() * 0.6) : base));
      this._syncAutoPlayUI(`Playing in ${(waitMs / 1000).toFixed(1)}s…`);

      const generation = this.playGeneration;
      this._autoPlayTimer = setTimeout(async () => {
        this._autoPlayTimer = null;
        if (!this.autoPlay || this.botThinking || this.playRecorded || this.playChess.isGameOver()) return;
        if (this.playChess.turn() !== this.playerColor) return;

        let chosen = null;
        const mate = this.trainer.brain.findForcedMate(this.playChess, 2, 60);
        if (mate?.bestMove) {
          chosen = this.playChess.moves({ verbose: true }).find(
            m => m.from === mate.bestMove.from && m.to === mate.bestMove.to && (!mate.bestMove.promotion || m.promotion === mate.bestMove.promotion)
          );
        }
        if (!chosen && this.trainer.stockfish.supported) {
          const sfRes = await this.trainer.stockfish.analyze(this.playChess.fen(), { skill: 18, depth: 11, movetime: 220 });
          if (!this.autoPlay || generation !== this.playGeneration) return;
          if (sfRes?.bestmove?.length >= 4) {
            const from = sfRes.bestmove.slice(0, 2);
            const to = sfRes.bestmove.slice(2, 4);
            const promo = sfRes.bestmove[4];
            chosen = this.playChess.moves({ verbose: true }).find(
              m => m.from === from && m.to === to && (!promo || m.promotion === promo)
            );
          }
        }
        if (!chosen) {
          const pro = global.ChessBots.BOT_MAP.magnus || global.ChessBots.BOT_MAP.brain;
          chosen = this.trainer.brain.chooseBotMove(this.playChess, pro, 'play', 240);
        }
        if (chosen && this.autoPlay && this.playChess.turn() === this.playerColor && !this.playChess.isGameOver()) {
          this._executeHumanMove(chosen);
        }
      }, waitMs);
    }

    // --- MOBILE & ONLINE COMPANION SYNC ---
    _syncRoomFromHash() {
      if (this.players?.fromHash()) {
        if (this.subtab !== 'players') this.switchTab('players');
        return;
      }
      if (this.online?.fromHash()) {
        if (this.subtab !== 'online') this.switchTab('online');
        return;
      }
      const qIdx = location.hash.indexOf('?');
      if (qIdx < 0) return;
      const params = new URLSearchParams(location.hash.slice(qIdx + 1));
      const room = params.get('room');
      if (room) {
        const clean = room.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
        if (clean) {
          this.syncRoomId = clean;
          try { localStorage.setItem('inkwork.chess.room', clean); } catch {}
          const inp = this.root.querySelector('#mobile-room-id');
          if (inp) inp.value = clean;
          this._pullMobileSync(false);
        }
      }
    }

    async learnOnlineGame(match, me) {
      const key = 'inkwork.chess.reviewed-human-games';
      let completed = {};
      try { completed = JSON.parse(localStorage.getItem(key) || '{}'); } catch {}
      if (Object.hasOwn(completed, match.id)) return completed[match.id];
      const color = me === match.white ? 'w' : 'b';
      const brain = this.trainer.brain;
      const trajectory = [], targets = [];
      let missed = 0;
      const first = Math.max(0, match.history.length - 48);
      for (let index = first; index < match.history.length; index++) {
        if ((index % 2 ? 'b' : 'w') !== color) continue;
        const replay = new global.__CC_Chess(index ? match.history[index - 1].fen : undefined);
        const fen = replay.fen();
        const played = match.history[index];
        const best = brain.chooseBotMove(replay, global.ChessBots.BOT_MAP.magnus, 'arena', 12);
        if (!best) continue;
        const bestPosition = new global.__CC_Chess(fen);
        bestPosition.move(best);
        const bestEval = -brain.evaluateFast(bestPosition, true);
        const actualEval = -brain.evaluateFast(new global.__CC_Chess(played.fen), true);
        const improved = bestEval - actualEval >= 85;
        if (improved) missed++;
        const { feats, posVec } = brain.extractFeatures(replay);
        trajectory.push({ fen, fen4: fen.split(' ').slice(0, 4).join(' '), feats, posVec, moveSan: improved ? best.san : played.san });
        targets.push((color === 'w' ? 1 : -1) * (improved ? bestEval : actualEval));
        if (trajectory.length % 3 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
      const result = match.result === 'w' ? 1 : match.result === 'b' ? -1 : 0;
      if (trajectory.length) {
        brain.learnFromGame(trajectory, result, null, null, targets);
        await this.trainer.saveToStorage();
        this._refreshStats();
      }
      const summary = !trajectory.length ? 'No moves to review.' : missed
        ? 'The bot learned from ' + missed + (missed === 1 ? ' missed improvement.' : ' missed improvements.')
        : 'The bot learned from the completed game.';
      completed[match.id] = summary;
      try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(completed).slice(-180)))); } catch {}
      return summary;
    }

    async _loadLanInfo() {
      const host = location.hostname || '';
      const isLocal = location.protocol !== 'file:' && (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
      );
      if (!isLocal) return;
      try {
        const res = await fetch('/api/lan-info', { cache: 'no-store' });
        if (res.ok) {
          this._lanInfo = await res.json();
          if (this.subtab === 'mobile') this._refreshMobileView();
        }
      } catch {}
    }

    _mobileShareUrl() {
      const base = this._lanInfo?.primaryUrl
        ? this._lanInfo.primaryUrl
        : location.href.split('#')[0];
      return `${base}#chess?room=${encodeURIComponent(this.syncRoomId)}`;
    }

    _refreshMobileView() {
      const q = id => this.root.querySelector('#' + id);
      const url = this._mobileShareUrl();
      const urlInp = q('mobile-url-input');
      const qrImg = q('mobile-qr-img');
      const note = q('mobile-conn-note');
      if (urlInp) urlInp.value = url;
      if (note) {
        note.textContent = location.protocol === 'file:'
          ? 'Tip: launch via start.bat (Node server) so your phone on the same Wi-Fi can open this URL directly.'
          : 'Scan this QR code with your phone’s camera to open Inkwork Chess Lab on mobile and sync live.';
      }
      if (qrImg && typeof global.qrcode === 'function') {
        const code = global.qrcode(0, 'M');
        code.addData(url);
        code.make();
        qrImg.src = code.createDataURL(5, 14);
      }
    }

    async _pushMobileSync(showToast) {
      const statusEl = this.root.querySelector('#mobile-sync-status');
      if (location.protocol === 'file:') {
        if (statusEl) statusEl.textContent = 'Offline file:// mode — run start.bat to enable LAN / Mobile sync.';
        if (showToast) this.notify('Run start.bat to start the local sync server.');
        return;
      }
      try {
        const payload = {
          room: this.syncRoomId,
          updatedAt: Date.now(),
          fen: this.playChess.fen(),
          pgn: this.playChess.pgn(),
          botId: this.playBot.id,
          playerColor: this.playerColor,
          brain: this.trainer.brain.toJSON()
        };
        const res = await fetch('/api/chess-sync?room=' + encodeURIComponent(this.syncRoomId), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        this._lastRemoteTimestamp = payload.updatedAt;
        if (statusEl) statusEl.textContent = `Pushed to room "${this.syncRoomId}" at ${new Date().toLocaleTimeString()}`;
        if (showToast) this.notify('Synced board & Brain to mobile room!');
      } catch {
        if (statusEl) statusEl.textContent = 'Sync endpoint unavailable (check server.mjs).';
        if (showToast) this.notify('Could not reach sync server.');
      }
    }

    async _pullMobileSync(showToast) {
      const statusEl = this.root.querySelector('#mobile-sync-status');
      if (location.protocol === 'file:') {
        if (showToast) this.notify('Run start.bat to enable LAN / Mobile sync.');
        return;
      }
      try {
        const res = await fetch('/api/chess-sync?room=' + encodeURIComponent(this.syncRoomId), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || !data.updatedAt) {
          if (statusEl) statusEl.textContent = `Room "${this.syncRoomId}" has no saved state yet.`;
          if (showToast) this.notify('Nothing saved in this room yet.');
          return;
        }
        if (data.updatedAt <= this._lastRemoteTimestamp && !showToast) return;
        this._lastRemoteTimestamp = data.updatedAt;
        if (data.brain) {
          this.trainer.brain.loadJSON(data.brain);
          await this.trainer.saveToStorage();
        }
        if (data.pgn) {
          try { this.playChess.loadPgn(data.pgn); } catch { if (data.fen) this.playChess.load(data.fen); }
        } else if (data.fen) {
          this.playChess.load(data.fen);
        }
        if (data.botId && global.ChessBots.BOT_MAP[data.botId]) {
          this.playBot = global.ChessBots.BOT_MAP[data.botId];
        }
        if (data.playerColor) {
          this.playerColor = data.playerColor;
          this.boardFlipped = this.playerColor === 'b';
        }
        this._renderBotList();
        this._renderPlayBoard();
        this._refreshStats();
        if (statusEl) statusEl.textContent = `Pulled from room "${this.syncRoomId}" at ${new Date().toLocaleTimeString()}`;
        if (showToast) this.notify('Loaded board & Brain from sync room!');
      } catch {
        if (statusEl) statusEl.textContent = 'Sync endpoint unavailable.';
      }
    }

    async _tickMobileSync() {
      if (this.botThinking) return;
      await this._pushMobileSync(false);
    }

    // --- BOARD VISION AI & FULL BACKUP ---
    _refreshVisionView() {
      const q = id => this.root.querySelector('#' + id);
      const st = q('vision-model-status');
      if (st && this.vision) {
        this.vision.ensureTrained();
        st.textContent = `Vision AI ready: ${this.vision.trainedSamples} trained square prototypes across ${this.vision.trainedThemes.length} board themes.`;
      }
      this._renderVisionPalette();
      if (!this.visionGrid) {
        this.visionGrid = Array.from({ length: 8 }, () => Array(8).fill(null));
      }
      this._renderVisionBoard();
    }

    _renderVisionPalette() {
      const pal = this.root.querySelector('#vision-palette');
      if (!pal || pal.childElementCount) return;
      const choices = ['empty', 'wp', 'wn', 'wb', 'wr', 'wq', 'wk', 'bp', 'bn', 'bb', 'br', 'bq', 'bk'];
      for (const cls of choices) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.cls = cls;
        btn.setAttribute('aria-pressed', cls === this.visionSelectedPiece ? 'true' : 'false');
        btn.title = cls === 'empty' ? 'Clear square' : cls.toUpperCase();
        btn.innerHTML = cls === 'empty' ? '✕' : pieceSvg(cls[0], cls[1]);
        btn.addEventListener('click', () => {
          this.visionSelectedPiece = cls;
          for (const b of pal.querySelectorAll('button')) {
            b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          }
        });
        pal.append(btn);
      }
    }

    _handleVisionFile(file) {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 560;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(64, Math.round(img.width * scale));
          c.height = Math.max(64, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          this.visionSourceCanvas = c;
          this._runVisionScan();
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    }

    _testVisionSample() {
      if (!this.vision) return;
      const sampleFen = '2r3k1/3b1ppp/8/8/8/2Q5/4RPPP/6K1 w - - 0 1';
      const c = new global.__CC_Chess(sampleFen);
      this.visionSourceCanvas = this.vision.renderBoardToCanvas(c, 448, this.boardTheme || 'green', false);
      this.visionFlipped = false;
      this.visionTurn = 'w';
      const flipEl = this.root.querySelector('#vision-flipped');
      const turnEl = this.root.querySelector('#vision-turn');
      if (flipEl) flipEl.checked = false;
      if (turnEl) turnEl.value = 'w';
      this._runVisionScan();
    }

    _runVisionScan() {
      if (!this.vision || !this.visionSourceCanvas) return;
      const q = id => this.root.querySelector('#' + id);
      const src = this.visionSourceCanvas;
      const mode = q('vision-crop-mode')?.value || 'auto';
      let customBox = null;
      if (mode === 'full') {
        const size = Math.min(src.width, src.height);
        customBox = {
          x: Math.round((src.width - size) / 2),
          y: Math.round((src.height - size) / 2),
          size
        };
      }
      const res = this.vision.scanCanvas(src, customBox, this.visionFlipped, this.visionTurn);
      this.visionGrid = res.grid;

      // Paint source image + detected 8x8 emerald grid overlay
      const prev = q('vision-preview-canvas');
      if (prev) {
        prev.hidden = false;
        prev.width = src.width;
        prev.height = src.height;
        const pctx = prev.getContext('2d');
        pctx.drawImage(src, 0, 0);
        pctx.strokeStyle = '#84cc16';
        pctx.lineWidth = 2;
        pctx.strokeRect(res.box.x, res.box.y, res.box.size, res.box.size);
        pctx.lineWidth = 1;
        pctx.strokeStyle = 'rgba(132, 204, 22, 0.55)';
        const sq = res.box.size / 8;
        for (let i = 1; i < 8; i++) {
          pctx.beginPath();
          pctx.moveTo(res.box.x + i * sq, res.box.y);
          pctx.lineTo(res.box.x + i * sq, res.box.y + res.box.size);
          pctx.moveTo(res.box.x, res.box.y + i * sq);
          pctx.lineTo(res.box.x + res.box.size, res.box.y + i * sq);
          pctx.stroke();
        }
      }

      const confPct = Math.round(res.avgConfidence * 100);
      const badge = q('vision-conf-badge');
      if (badge) {
        badge.className = confPct >= 80 ? 'cs-mate-badge' : 'cs-mate-badge idle';
        badge.textContent = `${confPct}% Confidence`;
      }
      const fenInp = q('vision-fen');
      if (fenInp) fenInp.value = res.fen;
      this._renderVisionBoard();
      this._analyzeVisionPosition();
    }

    _renderVisionBoard() {
      const boardEl = this.root.querySelector('#vision-result-board');
      if (!boardEl || !this.visionGrid) return;
      boardEl.replaceChildren();
      for (let vr = 0; vr < 8; vr++) {
        for (let vc = 0; vc < 8; vc++) {
          const r = this.visionFlipped ? 7 - vr : vr;
          const c = this.visionFlipped ? 7 - vc : vc;
          const p = this.visionGrid[r][c];
          const el = document.createElement('div');
          el.className = 'cs-sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
          if (p) el.innerHTML = pieceSvg(p.color, p.type);
          el.addEventListener('click', () => {
            const sel = this.visionSelectedPiece;
            this.visionGrid[r][c] = sel === 'empty' ? null : { color: sel[0], type: sel[1] };
            const fenInp = this.root.querySelector('#vision-fen');
            if (fenInp && this.vision) {
              fenInp.value = this.vision.gridToFen(this.visionGrid, this.visionTurn);
            }
            this._renderVisionBoard();
          });
          boardEl.append(el);
        }
      }
    }

    _analyzeVisionPosition() {
      const out = this.root.querySelector('#vision-analysis-out');
      const fen = this.root.querySelector('#vision-fen')?.value.trim();
      if (!out || !fen) return;
      try {
        const test = new global.__CC_Chess(fen);
        const mate = this.trainer.brain.findForcedMate(test, 2, 70);
        if (mate) {
          out.textContent = `CHECKMATE IN ${mate.mateIn} DETECTED: ${mate.line.join('  ')}`;
          return;
        }
        const pro = global.ChessBots.BOT_MAP.fabiano || global.ChessBots.BOT_MAP.magnus;
        const best = this.trainer.brain.chooseBotMove(test, pro, 'play', 110);
        const ev = this.trainer.brain.evaluateFast(test, true);
        const whiteCp = test.turn() === 'w' ? ev : -ev;
        const evalStr = (whiteCp >= 0 ? '+' : '') + (whiteCp / 100).toFixed(2);
        out.textContent = best
          ? `Valid FEN · Eval ${evalStr} · Pro Coach suggests: ${best.san} (${best.from} → ${best.to})`
          : `Valid FEN · Eval ${evalStr}`;
      } catch {
        out.textContent = 'Position needs adjustment (ensure both White & Black kings are present).';
      }
    }

    async _downloadFullBackup(requireTower = false) {
      if (this.backupBusy) return;
      this.backupBusy = true;
      const button = this.root.querySelector('#btn-dl-full-backup');
      if (button) button.disabled = true;
      let database;
      try {
        this.trainerReady ||= this.trainer.init();
        const [SQL, site] = await Promise.all([this.loadSQLite(), this.siteBackup.read(requireTower), this.trainerReady]);
        const sections = {
          chessBrain: this.trainer.brain.toJSON(),
          chessVision: this.vision?.toJSON(),
          chessProfiles: { activeId: this.profiles.activeId, accounts: this.profiles.accounts },
          ...site
        };
        database = new SQL.Database();
        database.run(`CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
          CREATE TABLE sections (key TEXT PRIMARY KEY, json TEXT NOT NULL);
          INSERT INTO metadata VALUES ('format', 'inkwork-full-backup'), ('version', '2');`);
        database.run("INSERT INTO metadata VALUES ('exportedAt', ?)", [new Date().toISOString()]);
        for (const [key, value] of Object.entries(sections)) {
          if (value != null) database.run('INSERT INTO sections VALUES (?, ?)', [key, JSON.stringify(value)]);
        }
        const stamp = new Date().toISOString().slice(0, 10);
        const name = `inkwork-backup-${stamp}.sqlite`;
        const bytes = database.export();
        if (global.InkworkAndroidBridge?.saveBackup) {
          global.InkworkAndroidBridge.saveBackup(name, bytes);
        } else {
          downloadFile(new Blob([bytes], { type: 'application/vnd.sqlite3' }), name);
        }
        const omitted = site.backupInfo.omitted;
        this.notify(omitted.length ? 'Backup prepared. Unavailable: ' + omitted.join(', ') :
          global.InkworkAndroidBridge?.saveBackup ? 'Choose where to save your backup.' : 'Full backup downloaded.');
      } catch (error) {
        this.notify(error.message || 'Could not download the full backup.');
      } finally {
        database?.close();
        this.backupBusy = false;
        if (button) button.disabled = false;
      }
    }

    async _restoreFullBackup(file) {
      let database;
      try {
        let parsed;
        if ((await file.slice(0, 16).text()) === 'SQLite format 3\0') {
          const SQL = await this.loadSQLite();
          database = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
          database.run('PRAGMA trusted_schema = OFF');
          const metadata = Object.fromEntries(database.exec('SELECT key, value FROM metadata')[0]?.values ?? []);
          if (metadata.format !== 'inkwork-full-backup' || metadata.version !== '2') throw new Error('Unsupported backup.');
          parsed = Object.fromEntries(database.exec('SELECT key, json FROM sections')[0]?.values
            .map(([key, json]) => [key, JSON.parse(json)]) ?? []);
        } else {
          parsed = JSON.parse(await file.text());
          if (parsed?.type !== 'inkwork-full-backup') throw new Error('Unsupported backup.');
        }
        if (!confirm('Restore this device’s handwriting, chess learning, and saved Freefall conversation?')) return;
        this.trainerReady ||= this.trainer.init();
        await this.trainerReady;
        if (parsed.chessBrain) {
          this.trainer.brain.loadJSON(parsed.chessBrain);
          await this.trainer.saveToStorage();
        }
        if (parsed.chessVision && this.vision) this.vision.loadJSON(parsed.chessVision);
        if (parsed.chessProfiles && Array.isArray(parsed.chessProfiles.accounts) && parsed.chessProfiles.accounts.length) {
          this.profiles.accounts = parsed.chessProfiles.accounts;
          this.profiles.activeId = parsed.chessProfiles.activeId || parsed.chessProfiles.accounts[0].id;
          this.profiles.save();
        }
        if (parsed.handwritingStudio) this.siteBackup.restoreHandwriting(parsed.handwritingStudio);
        if (parsed.freefallHistory) await this.siteBackup.restoreFreefall(parsed.freefallHistory);
        this._refreshStats();
        this._refreshBrainView();
        this._refreshProfileUI();
        this._updatePlayMeta();
        this.notify('Full backup restored on this device.');
      } catch {
        this.notify('Could not restore backup file.');
      } finally {
        database?.close();
      }
    }
  }

  global.ChessLabUI = ChessLabUI;
})(typeof window !== 'undefined' ? window : self);
