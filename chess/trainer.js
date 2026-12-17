(function (global) {
  'use strict';

  const DB_NAME = 'inkwork-chess-db';
  const STORE_NAME = 'brain';
  const BRAIN_KEY = 'primary-v1';
  const TRAINING_PREF = 'inkwork.chess.training-enabled';
  const HOSTED_BRAIN = 'https://raw.githubusercontent.com/id727739-web/inkwork/chess-training/chess/';
  const HOSTED_STATUS = 'inkwork.chess.hosted-progress.v1';

  function validHostedProgress(progress) {
    return progress && ['gamesTrained', 'pliesLearned', 'generation', 'bookNodes', 'gamesAdded'].every(
      key => Number.isSafeInteger(progress[key]) && progress[key] >= 0
    ) && Number.isFinite(progress.elo) && Number.isFinite(progress.lossEma) &&
      Number.isFinite(Date.parse(progress.exportedAt));
  }

  const OPENING_LABELS = [
    { prefix: 'e4 e5 Nf3 Nc6 Bb5', name: 'Ruy Lopez' },
    { prefix: 'e4 e5 Nf3 Nc6 Bc4', name: 'Italian Game' },
    { prefix: 'e4 e5 Nc3 Nf6 f4', name: 'Vienna Gambit' },
    { prefix: 'e4 e5 Qh5', name: 'Wayward Queen (Nelson)' },
    { prefix: 'e4 e5 f4', name: 'King’s Gambit' },
    { prefix: 'e4 c5', name: 'Sicilian Defense' },
    { prefix: 'e4 c6', name: 'Caro-Kann Defense' },
    { prefix: 'e4 e6', name: 'French Defense' },
    { prefix: 'e4 d5', name: 'Scandinavian Defense' },
    { prefix: 'd4 d5 c4', name: 'Queen’s Gambit' },
    { prefix: 'd4 d5 Bf4', name: 'London System' },
    { prefix: 'd4 Nf6 c4 g6 Nc3 d5', name: 'Grünfeld Defense' },
    { prefix: 'd4 Nf6 c4 g6', name: 'King’s Indian Defense' },
    { prefix: 'd4 Nf6 c4 e6 g3', name: 'Catalan Opening' },
    { prefix: 'd4 f5', name: 'Dutch Defense' },
    { prefix: 'c4', name: 'English Opening' },
    { prefix: 'b3', name: 'Nimzo-Larsen Attack' }
  ];

  function detectOpening(historySan) {
    const line = historySan.slice(0, 10).join(' ');
    for (const o of OPENING_LABELS) {
      if (line.startsWith(o.prefix)) return o.name;
    }
    if (!historySan.length) return 'Starting Position';
    return historySan[0] === 'e4' ? 'King’s Pawn Game' :
      historySan[0] === 'd4' ? 'Queen’s Pawn Game' : 'Flank Opening';
  }

  // Optional Stockfish UCI Worker bridge (active over HTTP/HTTPS; gracefully disabled on file://)
  class StockfishBridge {
    constructor() {
      this.worker = null;
      this.ready = false;
      this.busy = false;
      this.queue = [];
      this.supported = typeof Worker !== 'undefined' && global.location && global.location.protocol !== 'file:';
    }

    init() {
      if (!this.supported || this.worker) return;
      try {
        this.worker = new Worker('chess/stockfish.js');
        this.worker.onmessage = (evt) => this._onLine(String(evt.data || ''));
        this.worker.onerror = () => {
          this.supported = false;
          this.worker = null;
          this.ready = false;
          this.busy = false;
          this.currentJob?.resolve(null);
          this.currentJob = null;
          for (const job of this.queue.splice(0)) job.resolve(null);
        };
        this.worker.postMessage('uci');
      } catch {
        this.supported = false;
        this.worker = null;
      }
    }

    _onLine(line) {
      if (line === 'uciok') {
        this.ready = true;
        this.worker.postMessage('isready');
        this._drain();
        return;
      }
      if (line === 'readyok') {
        this._drain();
        return;
      }
      const cur = this.currentJob;
      if (!cur) return;
      if (line.startsWith('info ') && line.includes(' score ')) {
        const cpMatch = line.match(/\bscore cp (-?\d+)/);
        const mateMatch = line.match(/\bscore mate (-?\d+)/);
        if (cpMatch) cur.cp = parseInt(cpMatch[1], 10);
        else if (mateMatch) {
          const m = parseInt(mateMatch[1], 10);
          cur.cp = m > 0 ? 15000 - m * 10 : -15000 - m * 10;
        }
      } else if (line.startsWith('bestmove ')) {
        const best = line.split(/\s+/)[1];
        this.currentJob = null;
        this.busy = false;
        cur.resolve({ bestmove: best, cp: cur.cp });
        this._drain();
      }
    }

    _drain() {
      if (!this.ready || this.busy || !this.queue.length) return;
      const job = this.queue.shift();
      this.currentJob = job;
      this.busy = true;
      this.worker.postMessage(`setoption name Skill Level value ${job.skill}`);
      this.worker.postMessage(`position fen ${job.fen}`);
      this.worker.postMessage(`go depth ${job.depth} movetime ${job.movetime}`);
    }

    analyze(fen, { skill = 20, depth = 8, movetime = 120 } = {}) {
      if (!this.supported) return Promise.resolve(null);
      if (!this.worker) this.init();
      return new Promise((resolve) => {
        if (this.queue.length > 6) {
          resolve(null);
          return;
        }
        const job = { fen, skill, depth, movetime, cp: null, resolve: result => {
          clearTimeout(timeout);
          resolve(result);
        } };
        const timeout = setTimeout(() => {
          this.queue = this.queue.filter(item => item !== job);
          if (this.currentJob === job || !this.ready) {
            this.worker?.terminate();
            this.worker = null;
            this.supported = this.ready = this.busy = false;
            this.currentJob = null;
            for (const pending of this.queue.splice(0)) pending.resolve(null);
          }
          resolve(null);
        }, Math.max(1800, movetime * 4));
        this.queue.push(job);
        this._drain();
      });
    }
  }

  class ArenaTrainer {
    constructor() {
      this.brain = new global.ChessBrain();
      this.stockfish = new StockfishBridge();
      this.games = [];
      this.targetCount = 100;
      this.running = true;
      try { this.running = localStorage.getItem(TRAINING_PREF) !== 'false'; } catch {}
      this.suspended = false;
      this.lowPriority = false;
      this._nextBoard = 0;
      this.speed = 'fast'; // 'normal' | 'fast' | 'turbo'
      this.mix = 'all';     // 'all' | 'icons' | 'ladder' | 'brain-self'
      this.useStockfishTeacher = true;
      this.nextGameId = 1;
      this.gamesPerSec = 0;
      this.movesPerSec = 0;
      this._recentFinished = [];
      this._recentMoves = [];
      this._timer = null;
      this._saveCounter = 0;
      this._listeners = new Set();
      this._teacherTick = 0;
    }

    onUpdate(fn) {
      this._listeners.add(fn);
      return () => this._listeners.delete(fn);
    }

    emit(dirtyIds) {
      for (const fn of this._listeners) fn(dirtyIds);
    }

    cachedHostedProgress() {
      try {
        const saved = JSON.parse(localStorage.getItem(HOSTED_STATUS));
        if (validHostedProgress(saved)) return saved;
      } catch {}
      return null;
    }

    async refreshHostedProgress(previous) {
      const response = await fetch(HOSTED_BRAIN + 'brain-status.json', {
        cache: 'no-cache', signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error('Hosted training status unavailable.');
      const progress = await response.json();
      if (!validHostedProgress(progress)) throw new Error('Invalid hosted training status.');
      if (previous && (progress.gamesTrained < previous.gamesTrained || progress.pliesLearned < previous.pliesLearned ||
          Date.parse(progress.exportedAt) < Date.parse(previous.exportedAt))) return previous;
      try { localStorage.setItem(HOSTED_STATUS, JSON.stringify(progress)); } catch {}
      return progress;
    }

    async init() {
      let saved = await this.loadFromStorage();
      if (!saved && global.location) {
        const sources = [HOSTED_BRAIN + 'pretrained-brain.json'];
        if (global.location.protocol !== 'file:') sources.push('chess/pretrained-brain.json');
        for (const source of sources) {
          try {
            const response = await fetch(source, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) continue;
            const candidate = await response.json();
            if (!Array.isArray(candidate?.w1) || !Number.isSafeInteger(candidate.gamesTrained)) continue;
            saved = candidate;
            break;
          } catch {}
        }
      }
      if (saved) this.brain.loadJSON(saved);
      if (this.stockfish.supported) this.stockfish.init();
      this.setConcurrency(this.targetCount);
      if (this.running && !this._timer) this._schedule();
    }

    _pickPair() {
      const all = global.ChessBots.BOTS;
      const icons = all.filter(b => b.category === 'icons' || b.id === 'brain' || b.id === 'mittens' || b.id === 'beth');
      const pros = all.filter(b => ['magnus', 'hikaru', 'garry', 'fabiano', 'beth', 'aron', 'danya', 'francis'].includes(b.id));
      const ladder = all.filter(b => b.id !== 'brain');

      const pickFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const brain = global.ChessBots.BOT_MAP.brain;

      if (this.mix === 'pro') {
        const w = Math.random() < 0.45 ? brain : pickFrom(pros);
        const b = Math.random() < 0.35 ? brain : pickFrom(pros);
        return [w, b];
      }
      if (this.mix === 'coaches') {
        const coaches = all.filter(b => b.category === 'coaches' || b.category === 'icons');
        const w = Math.random() < 0.4 ? brain : pickFrom(coaches);
        const b = pickFrom(coaches);
        return [w, b];
      }
      if (this.mix === 'icons') {
        const w = Math.random() < 0.35 ? brain : pickFrom(icons);
        const b = pickFrom(icons);
        return [w, b];
      }
      if (this.mix === 'ladder') {
        return [pickFrom(ladder), pickFrom(ladder)];
      }
      if (this.mix === 'brain-self') {
        if (Math.random() < 0.65) return [brain, brain];
        return Math.random() < 0.5 ? [brain, pickFrom(icons)] : [pickFrom(icons), brain];
      }

      // 'all' mix: 35% includes Brain so Elo updates steadily; rest is Magnus/Gotham/Chess.com bots
      let w = Math.random() < 0.3 ? brain : pickFrom(all);
      let b = Math.random() < 0.25 ? brain : pickFrom(all);
      if (w.id === 'stockfish') w = pickFrom(icons);
      if (b.id === 'stockfish') b = pickFrom(icons);
      return [w, b];
    }

    _createGameSlot() {
      const [white, black] = this._pickPair();
      const chess = new global.__CC_Chess();
      return {
        id: this.nextGameId++,
        chess,
        white,
        black,
        trajectory: [],
        lastMove: null,
        evalCp: 0,
        opening: 'Starting Position',
        statusText: 'In play',
        finishedAt: 0,
        result: null // '1-0' | '0-1' | '1/2-1/2'
      };
    }

    setConcurrency(count) {
      this.targetCount = Math.max(12, Math.min(300, count));
      while (this.games.length < this.targetCount) {
        this.games.push(this._createGameSlot());
      }
      if (this.games.length > this.targetCount) {
        this.games.length = this.targetCount;
      }
      this.emit(null);
    }

    setRunning(flag) {
      this.running = !!flag;
      try { localStorage.setItem(TRAINING_PREF, String(this.running)); } catch {}
      if (!this.running) {
        clearTimeout(this._timer);
        this._timer = null;
        this._recentFinished.length = this._recentMoves.length = 0;
        this.gamesPerSec = this.movesPerSec = 0;
      }
      if (this.running && !this._timer) this._schedule();
      this.emit(null);
    }

    setSuspended(flag) {
      if (this.suspended === flag) return;
      this.suspended = flag;
      if (flag) {
        clearTimeout(this._timer);
        this._timer = null;
        this._recentFinished.length = this._recentMoves.length = 0;
        this.gamesPerSec = this.movesPerSec = 0;
        if (this._saveCounter) {
          this._saveCounter = 0;
          this.saveToStorage();
        }
      } else if (this.running && !this._timer) {
        this._schedule();
      }
    }

    setSpeed(speed) {
      this.speed = speed;
      this.emit(null);
    }

    setMix(mix) {
      this.mix = mix;
      this.emit(null);
    }

    start() {
      this.running = true;
      if (!this._timer) this._schedule();
    }

    _schedule() {
      if (!this.running || this.suspended || !this.games.length) {
        this._timer = null;
        return;
      }
      const delay = this.lowPriority ? 100 : this.speed === 'turbo' ? 16 : this.speed === 'fast' ? 40 : 120;
      this._timer = setTimeout(() => {
        this._timer = null;
        try {
          this._stepBatch();
        } catch (error) {
          if (!this._reportedStepError) console.error('Chess training step failed', error);
          this._reportedStepError = true;
        } finally {
          if (!this._timer) this._schedule();
        }
      }, delay);
    }

    _stepBatch() {
      const now = Date.now();
      const budgetMs = this.lowPriority ? 5 : this.speed === 'turbo' ? 18 : this.speed === 'fast' ? 12 : 7;
      const maxSteps = this.lowPriority ? 3 : this.speed === 'turbo' ? 45 : this.speed === 'fast' ? 22 : 8;
      const boardCount = this.lowPriority ? Math.min(12, this.games.length) : this.games.length;
      const dirty = new Set();

      // Clear finished games after brief display pause
      for (let i = 0; i < this.games.length; i++) {
        const g = this.games[i];
        if (g.result && now - g.finishedAt > (this.speed === 'turbo' ? 450 : 1400)) {
          this.games[i] = this._createGameSlot();
          dirty.add(this.games[i].id);
        }
      }

      let steps = 0;
      while (steps < maxSteps && Date.now() - now < budgetMs) {
        const idx = this._nextBoard++ % boardCount;
        const g = this.games[idx];
        if (!g || g.result) {
          steps++;
          continue;
        }

        const turn = g.chess.turn();
        const bot = turn === 'w' ? g.white : g.black;
        const move = this.brain.chooseBotMove(g.chess, bot, 'arena', 6);
        if (!move) {
          this._finishGame(g);
          dirty.add(g.id);
          steps++;
          continue;
        }

        const info = this.brain.extractFeatures(g.chess);
        const fen4 = g.chess.fen().split(' ').slice(0, 4).join(' ');
        g.trajectory.push({
          fen: g.chess.fen(),
          fen4,
          turn,
          moveSan: move.san,
          feats: info.feats,
          posVec: info.posVec
        });

        g.chess.move(move);
        g.lastMove = { from: move.from, to: move.to };
        if (g.trajectory.length <= 10) g.opening = detectOpening(g.trajectory.map(entry => entry.moveSan));
        const evalSide = this.brain.evaluateFast(g.chess, true);
        g.evalCp = g.chess.turn() === 'w' ? evalSide : -evalSide;
        this._recentMoves.push(Date.now());
        dirty.add(g.id);

        if (g.chess.isGameOver() || g.trajectory.length >= 160) {
          this._finishGame(g);
        }
        steps++;
      }

      // Periodically distill a Stockfish position if available over HTTP/HTTPS
      this._teacherTick++;
      if (this.useStockfishTeacher && this.stockfish.supported && this._teacherTick % 12 === 0 && this.games.length) {
        const sample = this.games[Math.floor(Math.random() * this.games.length)];
        if (sample && !sample.result) {
          const fen = sample.chess.fen();
          const turn = sample.chess.turn();
          const info = this.brain.extractFeatures(sample.chess);
          this.stockfish.analyze(fen, { skill: 20, depth: 7, movetime: 60 }).then(res => {
            if (!res || !Number.isFinite(res.cp)) return;
            const whiteCp = turn === 'w' ? res.cp : -res.cp;
            this.brain.learnFromGame(
              [{ feats: info.feats, posVec: info.posVec }],
              Math.tanh(whiteCp / 450),
              null,
              null,
              [whiteCp]
            );
          });
        }
      }

      // Update throughput metrics over rolling 3-second window
      const cutoff = Date.now() - 3000;
      while (this._recentFinished.length && this._recentFinished[0] < cutoff) this._recentFinished.shift();
      while (this._recentMoves.length && this._recentMoves[0] < cutoff) this._recentMoves.shift();
      this.gamesPerSec = this._recentFinished.length / 3;
      this.movesPerSec = this._recentMoves.length / 3;

      if (dirty.size) this.emit(dirty);
    }

    _finishGame(g) {
      let resultWhite = 0;
      let resultStr = '1/2-1/2';
      if (g.chess.isCheckmate()) {
        const winner = g.chess.turn() === 'w' ? 'b' : 'w';
        resultWhite = winner === 'w' ? 1 : -1;
        resultStr = winner === 'w' ? '1-0' : '0-1';
        g.statusText = (winner === 'w' ? g.white.name : g.black.name) + ' wins by mate';
      } else if (g.chess.isDraw()) {
        resultWhite = 0;
        resultStr = '1/2-1/2';
        g.statusText = 'Draw';
      } else {
        // Adjudicate move-cap game by current eval
        if (g.evalCp > 180) {
          resultWhite = 1;
          resultStr = '1-0';
          g.statusText = g.white.name + ' wins (adj.)';
        } else if (g.evalCp < -180) {
          resultWhite = -1;
          resultStr = '0-1';
          g.statusText = g.black.name + ' wins (adj.)';
        } else {
          resultWhite = 0;
          resultStr = '1/2-1/2';
          g.statusText = 'Draw (adj.)';
        }
      }

      g.result = resultStr;
      g.finishedAt = Date.now();
      this._recentFinished.push(g.finishedAt);

      this.brain.learnFromGame(g.trajectory, resultWhite, g.white, g.black);
      this._saveCounter++;
      if (this._saveCounter >= 12) {
        this._saveCounter = 0;
        this.saveToStorage();
      }
    }

    // Record a human vs bot game so player games also train the brain!
    recordHumanGame(trajectory, resultWhite, whiteBot, blackBot) {
      this.brain.learnFromGame(trajectory, resultWhite, whiteBot, blackBot);
      this.saveToStorage();
      this.emit(null);
    }

    async saveToStorage() {
      const payload = this.brain.toJSON();
      try {
        if (typeof indexedDB !== 'undefined') {
          const db = await this._openDb();
          await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.put(payload, BRAIN_KEY);
            // Rolling backup copy so sudden tab close never corrupts primary state
            store.put(payload, BRAIN_KEY + '-backup');
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
          });
          db.close();
        }
      } catch {
        // Fall through to localStorage
      }
      try {
        localStorage.setItem('inkwork.chess.brain.fallback', JSON.stringify({
          generation: payload.generation,
          gamesTrained: payload.gamesTrained,
          pliesLearned: payload.pliesLearned,
          teacherDistillCount: payload.teacherDistillCount,
          elo: payload.elo,
          lossEma: payload.lossEma,
          eloHistory: payload.eloHistory,
          featureWeights: payload.featureWeights,
          w1: payload.w1,
          b1: payload.b1,
          w2: payload.w2,
          b2: payload.b2
        }));
        return true;
      } catch {}
      return false;
    }

    async loadFromStorage() {
      try {
        if (typeof indexedDB !== 'undefined') {
          const db = await this._openDb();
          const data = await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const req = store.get(BRAIN_KEY);
            req.onsuccess = () => {
              if (req.result) return resolve(req.result);
              const bak = store.get(BRAIN_KEY + '-backup');
              bak.onsuccess = () => resolve(bak.result || null);
              bak.onerror = () => resolve(null);
            };
            req.onerror = () => reject(req.error);
          });
          db.close();
          if (data) return data;
        }
      } catch {}
      try {
        const raw = localStorage.getItem('inkwork.chess.brain.fallback');
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    _openDb() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async resetBrain() {
      this.brain.reset();
      await this.saveToStorage();
      this.emit(null);
    }
  }

  global.ChessTrainer = {
    ArenaTrainer,
    detectOpening
  };
})(typeof window !== 'undefined' ? window : self);
