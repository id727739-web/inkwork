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
      this.trainer = new global.ChessTrainer.ArenaTrainer();
      this.sfx = new global.ChessFeatures.SoundFX();
      this.profiles = new global.ChessFeatures.ProfileManager();

      this.subtab = 'play'; // 'play' | 'arena' | 'puzzles' | 'review' | 'brain' | 'profile'
      this.boardTheme = 'green';
      this.selectedArenaGameId = null;
      this.miniCards = new Map();

      // Play vs Bots + Clock state
      this.playChess = new global.__CC_Chess();
      this.playBot = global.ChessBots.BOT_MAP.magnus;
      this.botCategory = 'all';
      this.playerColor = 'w';
      this.boardFlipped = false;
      this.selectedSquare = null;
      this.legalTargets = [];
      this.hintMove = null;
      this.humanImperfectionScale = 1.0;
      this.playTrajectory = [];
      this.playRecorded = false;
      this.botThinking = false;
      this.botChat = this.playBot.quotes[0];
      this.lastPlayMove = null;
      this.timeControl = 'blitz'; // 'bullet' | 'blitz' | 'rapid' | 'unlimited'
      this.clocks = { w: 180000, b: 180000, inc: 2000, lastTick: 0 };
      this._clockTimer = null;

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

    async mount() {
      if (this.mounted) return;
      this.mounted = true;
      this.root.dataset.boardTheme = this.boardTheme;
      this._renderShell();
      this._bindEvents();
      await this.trainer.init();
      this.trainer.onUpdate(dirtyIds => this._onTrainerUpdate(dirtyIds));
      this._rebuildArenaWall();
      this._renderBotList();
      this._renderPlayBoard();
      this._renderPuzzleBoard();
      this._refreshStats();
      this._refreshProfileUI();
      this._refreshBrainView();
    }

    _renderShell() {
      this.root.innerHTML = `
        <div class="cs-app">
          <aside class="cs-sidebar">
            <div class="cs-logo">
              <span class="cs-logo-badge">♞</span>
              <span>Inkwork Chess</span>
            </div>

            <nav class="cs-nav" role="tablist" aria-label="Chess Lab sections">
              <button type="button" class="cs-nav-btn" data-subtab="play" aria-selected="true"><span class="cs-nav-icon">♟</span>Play Bots</button>
              <button type="button" class="cs-nav-btn" data-subtab="arena" aria-selected="false"><span class="cs-nav-icon">⚡</span>Live Arena (100+)</button>
              <button type="button" class="cs-nav-btn" data-subtab="puzzles" aria-selected="false"><span class="cs-nav-icon">🧩</span>Puzzles</button>
              <button type="button" class="cs-nav-btn" data-subtab="review" aria-selected="false"><span class="cs-nav-icon">🔍</span>Game Review</button>
              <button type="button" class="cs-nav-btn" data-subtab="brain" aria-selected="false"><span class="cs-nav-icon">🧠</span>Brain &amp; Export</button>
              <button type="button" class="cs-nav-btn" data-subtab="profile" aria-selected="false"><span class="cs-nav-icon">👤</span>Account &amp; Archive</button>
            </nav>

            <div class="cs-sidebar-stats">
              <div class="cs-sidebar-stat-row"><span>Engine Status</span><strong id="sb-status" style="color:var(--cs-green);">Training Live</strong></div>
              <div class="cs-sidebar-stat-row"><span>Games Learned</span><strong id="sb-games">0</strong></div>
              <div class="cs-sidebar-stat-row"><span>Brain Elo</span><strong id="sb-elo">1280</strong></div>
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
            <section id="cs-view-play">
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
                      <button type="button" class="cs-btn danger" id="btn-resign">Resign</button>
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
                    <button type="button" data-cat="icons" aria-pressed="false">Icons</button>
                    <button type="button" data-cat="brain" aria-pressed="false">Brain</button>
                    <button type="button" data-cat="beginner" aria-pressed="false">Beginner</button>
                    <button type="button" data-cat="intermediate" aria-pressed="false">Interm.</button>
                    <button type="button" data-cat="advanced" aria-pressed="false">Adv.</button>
                    <button type="button" data-cat="master" aria-pressed="false">Master+</button>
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
                  <h1>Live Training Arena</h1>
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
                      <option value="all" selected>All Bots + Icons</option>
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
                  <h1>Neural Brain &amp; Export</h1>
                  <p>Download the learned neural weights, tapered PSTs, opening book, and Elo history anytime.</p>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  <button type="button" class="cs-btn green" id="btn-dl-brain-json">Download Brain (.json)</button>
                  <button type="button" class="cs-btn" id="btn-dl-brain-sql">Download SQLite (.sqlite)</button>
                  <button type="button" class="cs-btn" id="btn-load-brain">Load Brain (.json)</button>
                  <input type="file" id="brain-file-input" accept=".json,application/json" hidden>
                  <button type="button" class="cs-btn danger" id="btn-reset-brain">Reset Brain</button>
                </div>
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

            <!-- PROFILE & ARCHIVE -->
            <section id="cs-view-profile" hidden>
              <div class="cs-topbar" style="margin-bottom:12px;">
                <div>
                  <h1>Inkwork Chess Account</h1>
                  <p>Create or switch local player profiles, track ratings per time control, and review your game archive.</p>
                </div>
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
        for (const view of ['play', 'arena', 'puzzles', 'review', 'brain', 'profile']) {
          q('cs-view-' + view).hidden = view !== tab;
        }
        if (tab === 'brain') this._refreshBrainView();
        if (tab === 'arena') this._renderFeaturedInspector();
        if (tab === 'profile') this._refreshProfileUI();
      };

      for (const btn of this.root.querySelectorAll('.cs-nav-btn')) {
        btn.addEventListener('click', () => switchTab(btn.dataset.subtab));
      }
      this.root.querySelector('[data-goto="profile"]').addEventListener('click', () => switchTab('profile'));

      q('cs-board-theme').addEventListener('change', e => {
        this.boardTheme = e.target.value;
        this.root.dataset.boardTheme = this.boardTheme;
        this._rebuildArenaWall();
      });

      q('cs-sound-toggle').addEventListener('click', () => {
        this.sfx.enabled = !this.sfx.enabled;
        q('cs-sound-toggle').textContent = this.sfx.enabled ? '🔊 Sound On' : '🔇 Muted';
      });

      // Arena controls
      q('arena-toggle').addEventListener('click', () => {
        this.trainer.setRunning(!this.trainer.running);
        const on = this.trainer.running;
        q('arena-toggle-text').textContent = on ? 'Pause' : 'Resume';
        q('arena-dot').classList.toggle('paused', !on);
        q('sb-status').textContent = on ? 'Training Live' : 'Paused';
      });
      q('arena-speed').addEventListener('change', e => this.trainer.setSpeed(e.target.value));
      q('arena-mix').addEventListener('change', e => this.trainer.setMix(e.target.value));
      q('arena-count').addEventListener('change', e => {
        this.trainer.setConcurrency(Number(e.target.value));
        this._rebuildArenaWall();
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
      q('play-imperfection').addEventListener('change', e => {
        this.humanImperfectionScale = Number(e.target.value);
      });
      q('play-time').addEventListener('change', e => {
        this.timeControl = e.target.value;
        this._resetClocks();
      });
      q('btn-new-game').addEventListener('click', () => this._startNewPlayGame());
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
    }

    _resignGame() {
      if (this.playRecorded || this.playChess.isGameOver()) return;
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

      const filtered = global.ChessBots.BOTS.filter(b => {
        if (this.botCategory === 'all') return true;
        if (this.botCategory === 'master') return b.category === 'master' || b.category === 'special';
        return b.category === this.botCategory;
      });

      for (const bot of filtered) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cs-bot-item';
        btn.setAttribute('aria-pressed', bot.id === this.playBot.id ? 'true' : 'false');
        const elo = bot.id === 'brain' ? brainElo : bot.elo;
        btn.innerHTML = `
          <div class="cs-bot-badge" style="background:${bot.color};">${bot.initials}</div>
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
      this._updatePlayMeta();
    }

    _startNewPlayGame() {
      const side = this.root.querySelector('#play-side').value;
      this.playerColor = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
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
    }

    _undoPlayMove() {
      if (this.botThinking || !this.playChess.history().length) return;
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
      this.botThinking = true;
      this._updatePlayMeta();
      await new Promise(r => setTimeout(r, 200));
      if (this.playChess.isGameOver() || this.playRecorded) {
        this.botThinking = false;
        return;
      }

      let chosen = null;
      if (this.playBot.style.useStockfish && this.trainer.stockfish.supported) {
        const sfRes = await this.trainer.stockfish.analyze(this.playChess.fen(), { skill: 17, depth: 11, movetime: 240 });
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
        }
      }
      this._updatePlayMeta();
      this._paintClocks();
    }

    _updatePlayMeta() {
      const q = id => this.root.querySelector('#' + id);
      const bot = this.playBot;
      const acc = this.profiles.current();
      const brainElo = Math.round(this.trainer.brain.elo);
      const botElo = bot.id === 'brain' ? brainElo : bot.elo;

      q('play-top-avatar').textContent = bot.initials;
      q('play-top-avatar').style.background = bot.color;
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
      this._refreshStats();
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
      const b = this.trainer.brain;
      const q = id => this.root.querySelector('#' + id);
      q('cs-games').textContent = b.gamesTrained.toLocaleString();
      q('sb-games').textContent = b.gamesTrained.toLocaleString();
      q('cs-gps').textContent = this.trainer.gamesPerSec.toFixed(1) + ' games/s';
      q('cs-plies').textContent = b.pliesLearned.toLocaleString();
      q('cs-mps').textContent = Math.round(this.trainer.movesPerSec) + ' moves/s';
      q('cs-elo').textContent = String(Math.round(b.elo));
      q('sb-elo').textContent = String(Math.round(b.elo));
      q('cs-gen').textContent = 'Gen ' + b.generation;
      q('cs-loss').textContent = b.lossEma.toFixed(3);
      q('cs-book').textContent = Object.keys(b.openingBook).length.toLocaleString() + ' book nodes';
      q('cs-sf').textContent = this.trainer.stockfish.supported ? 'Stockfish WASM + Neural' : 'Pure JS + Neural';
      q('cs-sf-sub').textContent = this.trainer.stockfish.supported ? `${b.teacherDistillCount.toLocaleString()} distilled` : 'Active';
    }

    _refreshBrainView() {
      const b = this.trainer.brain;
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
  }

  global.ChessLabUI = ChessLabUI;
})(typeof window !== 'undefined' ? window : self);
