/* Universal Board Assist (Inkwork Edition) — site controller (Aurelia Self Engine + Freefall) */
(function () {
  "use strict";

  const Chess = window.__CC_Chess;
  const Engine = window.AureliaEngine;
  const BoardView = window.BoardView;
  const CONFIG = Object.assign({
    GITHUB_OWNER: "id727739-web",
    GITHUB_REPO: "inkwork",
    GITHUB_BRANCH: "main",
    DATA_PREFIX: "assist/data/",
    WORKFLOW_DEPLOY: "pages.yml",
    WORKFLOW_TRAIN: "train-assist.yml",
    WORKFLOW_PLAY: "play-assist.yml",
    SITE_URL: "",
    RAW_DATA_BASE: ""
  }, window.BOARD_ASSIST_CONFIG || {});

  const START_FEN = Engine ? Engine.START_FEN : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const ARROW_COLORS = ["#7c93ff", "#5ad1c8", "#e9c46a", "#f472b6", "#fb923c"];
  const SETTINGS_KEY = "ba_inkwork_settings_v1";
  const TOKEN_KEY = "ba_github_pat";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clone = (obj) => JSON.parse(JSON.stringify(obj));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function todayUtc() {
    return new Date().toISOString().slice(0, 10);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function fmtWhen(value) {
    if (!value) return "\u2014";
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function normResult(result) {
    const r = String(result || "").toLowerCase();
    if (r === "win" || r === "w" || r === "1-0") return "W";
    if (r === "loss" || r === "l" || r === "lose" || r === "0-1") return "L";
    if (r === "draw" || r === "d" || r === "1/2-1/2") return "D";
    return String(result || "?").toUpperCase().slice(0, 1);
  }

  function resultLabel(result) {
    const r = String(result || "").toLowerCase();
    if (r === "win" || r === "w") return "Win";
    if (r === "loss" || r === "l") return "Loss";
    if (r === "draw" || r === "d") return "Draw";
    return String(result || "\u2014");
  }

  // ---------------------------------------------------------------------------
  // Data store
  // ---------------------------------------------------------------------------
  const DEFAULT_STATE = {
    updated_at: null,
    engine: { name: "Aurelia Self Engine", version: Engine ? Engine.VERSION : "1.0.0", generation: 1, trained_games: 0, profile_version: 1, last_trained_at: null },
    quota: { date: "", daily_limit: 5, played: 0, wins: 0, losses: 0, draws: 0, remaining: 5, forced_loss_index: 2, forced_loss_done: false },
    live: {
      active: false, status: "idle", game_index: 0, opponent: "", color: "", moves: [],
      fen: START_FEN, last_move: "", preview_arrows: [], lines: [], eval: "-", depth: 0,
      message: "Waiting for the next cloud match.", forced_loss: false, updated_at: null
    },
    recent_games: [],
    history: []
  };

  const DEFAULT_TRAINING = {
    engine: "Aurelia Self Engine", version: 1, sessions: 0, total_selfplay_games: 0,
    total_tactical_tests: 0, best_fitness: 0, best_generation: 1, last_trained_at: null,
    history: [], opening_stats: {}
  };

  function ensureState(raw) {
    const base = clone(DEFAULT_STATE);
    if (!raw || typeof raw !== "object") return base;
    const out = Object.assign(base, raw);
    out.engine = Object.assign(clone(DEFAULT_STATE.engine), raw.engine || {});
    out.quota = Object.assign(clone(DEFAULT_STATE.quota), raw.quota || {});
    out.live = Object.assign(clone(DEFAULT_STATE.live), raw.live || {});
    if (!Array.isArray(out.live.moves)) out.live.moves = [];
    if (!Array.isArray(out.live.preview_arrows)) out.live.preview_arrows = [];
    if (!Array.isArray(out.live.lines)) out.live.lines = [];
    if (!Array.isArray(out.recent_games)) out.recent_games = [];
    if (!Array.isArray(out.history)) out.history = [];
    return out;
  }

  function ensureProfile(raw) {
    const def = clone(Engine.DEFAULT_PROFILE);
    if (!raw || typeof raw !== "object") return def;
    const out = Object.assign({}, def, raw);
    out.weights = Object.assign({}, def.weights, raw.weights || {});
    out.style = Object.assign({}, def.style, raw.style || {});
    out.metrics = Object.assign({}, def.metrics, raw.metrics || {});
    if (!Array.isArray(out.openings) || !out.openings.length) out.openings = def.openings;
    if (!Array.isArray(out.metrics.history)) out.metrics.history = [];
    return out;
  }

  const store = {
    state: ensureState(null),
    profile: ensureProfile(null),
    training: clone(DEFAULT_TRAINING),
    source: "bundled",
    remoteLoaded: false,
    remoteError: ""
  };

  function bundledData() {
    const b = window.BOARD_ASSIST_DATA || {};
    return { state: b.state || null, profile: b.profile || null, training: b.training || null };
  }

  function applyDataBundle(data, source) {
    if (data.state) store.state = ensureState(data.state);
    if (data.profile) store.profile = ensureProfile(data.profile);
    if (data.training) store.training = Object.assign(clone(DEFAULT_TRAINING), data.training || {});
    if (source) store.source = source;
  }

  async function fetchJsonNoStore(url, options) {
    const res = await fetch(url + (url.includes("?") ? "&" : "?") + "_t=" + Date.now(), Object.assign({ cache: "no-store" }, options || {}));
    if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
    return res.json();
  }

  async function loadSiteData(opts) {
    opts = opts || {};
    if (location.protocol === "file:" && !opts.force) return false;
    try {
      const [state, profile, training] = await Promise.all([
        fetchJsonNoStore("data/state.json"),
        fetchJsonNoStore("data/engine_profile.json"),
        fetchJsonNoStore("data/training.json")
      ]);
      applyDataBundle({ state, profile, training }, "site");
      store.remoteLoaded = true;
      store.remoteError = "";
      if (!opts.silent) renderAll();
      return true;
    } catch (err) {
      store.remoteError = String(err && err.message ? err.message : err);
      return false;
    }
  }

  async function refreshStateOnly() {
    if (location.protocol === "file:" || demo.active) return;
    try {
      const state = await fetchJsonNoStore("data/state.json");
      store.state = ensureState(state);
      store.source = "site";
      renderHeader();
      renderLive();
      renderRecentTables();
      renderDownloads();
      renderNotice();
    } catch (_err) {}
  }

  // ---------------------------------------------------------------------------
  // Settings & GitHub sync
  // ---------------------------------------------------------------------------
  function detectRepoDefaults() {
    const host = location.hostname || "";
    const m = host.match(/^([^.]+)\.github\.io$/i);
    if (m) {
      const seg = location.pathname.split("/").filter(Boolean)[0] || "";
      return { owner: m[1], repo: seg || (m[1] + ".github.io"), branch: CONFIG.GITHUB_BRANCH || "main" };
    }
    return { owner: CONFIG.GITHUB_OWNER || "id727739-web", repo: CONFIG.GITHUB_REPO || "inkwork", branch: CONFIG.GITHUB_BRANCH || "main" };
  }

  function loadSettings() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {}; } catch (_e) { saved = {}; }
    const def = detectRepoDefaults();
    return {
      owner: String(saved.owner || def.owner || ""),
      repo: String(saved.repo || def.repo || ""),
      branch: String(saved.branch || def.branch || "main"),
      ffProvider: String(saved.ffProvider || "local"),
      ffModel: String(saved.ffModel || "auto"),
      ffDryRun: !!saved.ffDryRun
    };
  }

  let settings = { owner: "", repo: "", branch: "main", ffProvider: "local", ffModel: "auto", ffDryRun: false };

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_e) {}
  }

  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch (_e) { return ""; }
  }
  function setToken(token) {
    try { if (token) sessionStorage.setItem(TOKEN_KEY, token); else sessionStorage.removeItem(TOKEN_KEY); } catch (_e) {}
  }

  function repoBase() {
    return { owner: settings.owner.trim(), repo: settings.repo.trim(), branch: (settings.branch || "main").trim() };
  }

  function pagesUrl() {
    const r = repoBase();
    if (!r.owner || !r.repo) return "";
    if (CONFIG.SITE_URL) return CONFIG.SITE_URL;
    if (r.repo.toLowerCase() === r.owner.toLowerCase() + ".github.io") return "https://" + r.owner + ".github.io/assist/";
    return "https://" + r.owner + ".github.io/" + r.repo + "/assist/";
  }

  function updateGitHubLinks() {
    const r = repoBase();
    const actions = $("#gh-actions-link");
    const pages = $("#gh-pages-link");
    if (actions) actions.href = r.owner && r.repo ? "https://github.com/" + r.owner + "/" + r.repo + "/actions" : "https://github.com";
    if (pages) {
      const url = pagesUrl();
      pages.href = url || "#";
      pages.classList.toggle("hidden", !url);
    }
  }

  async function githubApi(path, options) {
    const token = getToken();
    const r = repoBase();
    if (!r.owner || !r.repo) throw new Error("Set the GitHub owner and repository first.");
    if (!token) throw new Error("Enter a fine-grained GitHub PAT for this session first.");
    const res = await fetch("https://api.github.com" + path, Object.assign({}, options || {}, {
      headers: Object.assign({
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      }, (options && options.headers) || {})
    }));
    if (!res.ok) {
      let detail = "";
      try { const j = await res.json(); detail = j.message || ""; } catch (_e) {}
      if (res.status === 401) throw new Error("GitHub token rejected (401). Check the PAT.");
      if (res.status === 403) throw new Error("GitHub refused the request (403)" + (detail ? ": " + detail : "."));
      if (res.status === 404) throw new Error("Not found (404). Check owner/repo/branch and PAT permissions.");
      throw new Error("GitHub API error " + res.status + (detail ? ": " + detail : ""));
    }
    return res;
  }

  async function dispatchWorkflow(workflow, inputs) {
    const r = repoBase();
    const body = { ref: r.branch || "main" };
    if (inputs && Object.keys(inputs).length) body.inputs = inputs;
    await githubApi("/repos/" + encodeURIComponent(r.owner) + "/" + encodeURIComponent(r.repo) + "/actions/workflows/" + encodeURIComponent(workflow) + "/dispatches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    return "Workflow " + workflow + " dispatched on " + (r.branch || "main") + ".";
  }

  async function githubFile(path) {
    const token = getToken();
    const r = repoBase();
    if (token) {
      const res = await fetch("https://api.github.com/repos/" + encodeURIComponent(r.owner) + "/" + encodeURIComponent(r.repo) + "/contents/" + path + "?ref=" + encodeURIComponent(r.branch || "main") + "&_t=" + Date.now(), {
        cache: "no-store",
        headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28" }
      });
      if (!res.ok) throw new Error("GitHub contents " + res.status + " for " + path);
      return JSON.parse(await res.text());
    }
    const prefix = (CONFIG.DATA_PREFIX || "assist/data/").replace(/^\/+|\/+$/g, "");
    const rawBase = CONFIG.RAW_DATA_BASE || ("https://raw.githubusercontent.com/" + r.owner + "/" + r.repo + "/" + (r.branch || "main") + "/" + prefix + "/");
    const name = path.split("/").pop();
    const url = rawBase.replace(/\/?$/, "/") + name + "?_t=" + Date.now();
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Raw fetch " + res.status + " for " + name);
    return res.json();
  }

  async function syncFromGitHub() {
    const r = repoBase();
    if (!r.owner || !r.repo) { setGhStatus("Enter owner and repository first.", "err"); return; }
    const prefix = (CONFIG.DATA_PREFIX || "assist/data/").replace(/^\/+|\/+$/g, "");
    setGhStatus("Syncing state, engine profile and training data from GitHub...", "");
    try {
      const [state, profile, training] = await Promise.all([
        githubFile(prefix + "/state.json"),
        githubFile(prefix + "/engine_profile.json"),
        githubFile(prefix + "/training.json")
      ]);
      demo.completed = false;
      demo.state = null;
      applyDataBundle({ state, profile, training }, "github");
      store.remoteLoaded = true;
      renderAll();
      setGhStatus("Synced latest data from " + r.owner + "/" + r.repo + " (" + fmtWhen(nowIso()) + ").", "ok");
      toast("Synced latest GitHub data.", "ok");
    } catch (err) {
      setGhStatus(String(err && err.message ? err.message : err), "err");
      toast("GitHub sync failed: " + String(err && err.message ? err.message : err), "err");
    }
  }

  function setGhStatus(text, kind) {
    const el = $("#gh-status");
    if (!el) return;
    el.textContent = text;
    el.className = "form-status" + (kind ? " " + kind : "");
  }

  function setFreefallStatus(text, kind) {
    const el = $("#ff-status");
    if (!el) return;
    el.textContent = text;
    el.className = "form-status" + (kind ? " " + kind : "");
  }

  // ---------------------------------------------------------------------------
  // Engine worker client
  // ---------------------------------------------------------------------------
  class EngineClient {
    constructor() {
      this.seq = 0;
      this.pending = new Map();
      this.worker = null;
      this.profile = null;
      this.useFallback = false;
      try {
        if (typeof Worker === "undefined" || location.protocol === "file:") throw new Error("worker unavailable");
        this.worker = new Worker("js/engine-worker.js");
        this.worker.onmessage = (event) => this._onMessage(event.data || {});
        this.worker.onerror = () => {
          this.useFallback = true;
          for (const [, p] of this.pending) {
            this._runFallback(p.msg).then(p.resolve).catch(p.reject);
          }
          this.pending.clear();
        };
      } catch (_err) {
        this.useFallback = true;
      }
    }

    _onMessage(data) {
      if (data.type === "ready" || data.type === "profile-ack") return;
      const p = this.pending.get(data.jobId);
      if (!p) return;
      if (data.type === "progress") {
        if (p.onProgress) { try { p.onProgress(data); } catch (_e) {} }
        return;
      }
      this.pending.delete(data.jobId);
      if (data.type === "error") p.reject(new Error(data.error || "Engine worker error"));
      else if (data.type === "result") p.resolve(data.result);
    }

    setProfile(profile) {
      this.profile = profile || null;
      if (this.worker) {
        try { this.worker.postMessage({ cmd: "profile", profile: this.profile }); } catch (_e) {}
      }
    }

    _runFallback(msg) {
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          try {
            const profile = msg.profile || this.profile || undefined;
            const opts = {
              style: msg.style || "Human",
              profile,
              maxDepth: msg.maxDepth || undefined,
              movetimeMs: msg.movetimeMs || undefined,
              multiPv: msg.multiPv || undefined
            };
            if (msg.choose) {
              opts.forcedLoss = !!msg.forcedLoss;
              opts.useBook = msg.useBook !== false;
              resolve(Engine.chooseMove(msg.fen, opts));
            } else {
              resolve(Engine.analyze(msg.fen, opts));
            }
          } catch (err) { reject(err); }
        }, 10);
      });
    }

    _call(msg, onProgress) {
      if (this.useFallback || !this.worker) return this._runFallback(msg);
      const jobId = ++this.seq;
      const payload = Object.assign({}, msg, { jobId, profile: msg.profile || this.profile || null });
      return new Promise((resolve, reject) => {
        this.pending.set(jobId, { resolve, reject, onProgress, msg: payload });
        try { this.worker.postMessage(payload); }
        catch (err) { this.pending.delete(jobId); reject(err); }
      });
    }

    analyze(fen, options, onProgress) {
      options = options || {};
      return this._call({
        cmd: "analyze", choose: false, fen,
        style: options.style || "Strong",
        maxDepth: options.maxDepth || 0,
        movetimeMs: options.movetimeMs || 0,
        multiPv: options.multiPv || 3
      }, onProgress);
    }

    chooseMove(fen, options, onProgress) {
      options = options || {};
      return this._call({
        cmd: "analyze", choose: true, fen,
        style: options.style || "Human",
        maxDepth: options.maxDepth || 0,
        movetimeMs: options.movetimeMs || 0,
        multiPv: options.multiPv || 3,
        forcedLoss: !!options.forcedLoss,
        useBook: options.useBook !== false
      }, onProgress);
    }
  }

  let engineClient = null;

  // ---------------------------------------------------------------------------
  // Board helpers & Live preview
  // ---------------------------------------------------------------------------
  function checkSquareForFen(fen) {
    try {
      const pos = new Engine.Position(fen);
      if (pos.inCheck(pos.turn)) return Engine.sqName(pos.kingSquare(pos.turn));
    } catch (_e) {}
    return null;
  }

  function normaliseArrows(rawArrows, lines) {
    const arrows = [];
    const seen = new Set();
    const push = (a) => {
      if (!a) return;
      const key = (a.from || "") + (a.to || "") + (a.uci || "");
      if (key && seen.has(key)) return;
      if (key) seen.add(key);
      arrows.push(a);
    };
    if (Array.isArray(rawArrows)) {
      rawArrows.forEach((raw) => {
        if (typeof raw === "string") push({ uci: raw, color: ARROW_COLORS[arrows.length % ARROW_COLORS.length], width: 15, opacity: 0.86 });
        else if (raw && typeof raw === "object") push(Object.assign({ color: ARROW_COLORS[arrows.length % ARROW_COLORS.length], width: 15, opacity: 0.86 }, raw));
      });
    }
    if (!arrows.length && Array.isArray(lines)) {
      lines.slice(0, 3).forEach((line, idx) => {
        const moves = line && Array.isArray(line.moves) ? line.moves : [];
        if (!moves.length) return;
        push({ uci: moves[0], color: ARROW_COLORS[idx % ARROW_COLORS.length], width: idx === 0 ? 16 : 11, opacity: idx === 0 ? 0.88 : 0.66 });
      });
    }
    return arrows;
  }

  function evalToBarPercent(ev) {
    const s = String(ev || "").trim();
    if (/^M-?\d+/.test(s)) return s.startsWith("M-") ? 3 : 97;
    const n = parseFloat(s);
    if (!isFinite(n)) return 50;
    const clamped = Math.max(-10, Math.min(10, n));
    const win = 50 + 50 * (2 / (1 + Math.exp(-0.368208 * clamped)) - 1);
    return Math.max(3, Math.min(97, win));
  }

  const demo = { active: false, completed: false, state: null, stop: false, mode: "match", runId: 0 };
  const scanner = { attached: false, payload: null, lastAt: 0 };
  let liveBoard = null;
  let lastLiveArrows = [];
  let lastLiveLinesSig = "";
  let lastLiveMovesSig = "";

  function effectiveQuota(state) {
    const q = Object.assign({ daily_limit: 5, forced_loss_index: 2, played: 0, wins: 0, losses: 0, draws: 0, forced_loss_done: false }, (state && state.quota) || {});
    const today = todayUtc();
    if (q.date !== today) {
      return { date: today, daily_limit: q.daily_limit || 5, forced_loss_index: q.forced_loss_index || 2, played: 0, wins: 0, losses: 0, draws: 0, remaining: q.daily_limit || 5, forced_loss_done: false };
    }
    const played = Math.max(0, Math.min(q.daily_limit || 5, Number(q.played) || 0));
    return Object.assign({}, q, {
      daily_limit: q.daily_limit || 5,
      forced_loss_index: q.forced_loss_index || 2,
      played,
      wins: Number(q.wins) || 0,
      losses: Number(q.losses) || 0,
      draws: Number(q.draws) || 0,
      remaining: Math.max(0, (q.daily_limit || 5) - played)
    });
  }

  function todayResults(state) {
    const today = todayUtc();
    const all = (state && Array.isArray(state.history) && state.history.length ? state.history : (state && state.recent_games) || []);
    return all.filter((g) => String(g.date || (g.finished_at || "").slice(0, 10)) === today)
      .sort((a, b) => (a.game_index || a.index || 0) - (b.game_index || b.index || 0));
  }

  function renderQuotaDots(container, quota, state, currentNext) {
    if (!container) return;
    const limit = quota.daily_limit || 5;
    const forcedIdx = quota.forced_loss_index || 2;
    const games = todayResults(state);
    let html = "";
    for (let i = 1; i <= limit; i++) {
      let cls = "quota-dot";
      const g = games[i - 1];
      if (i <= quota.played) {
        const r = normResult(g ? g.result : (i === forcedIdx && quota.forced_loss_done ? "loss" : "win"));
        cls += r === "L" ? " played-loss" : r === "D" ? " played-draw" : " played-win";
      }
      if (i === forcedIdx) cls += " forced";
      if (i === (currentNext || quota.played + 1) && quota.played < limit) cls += " current";
      const label = i === forcedIdx ? "Game " + i + " (designated loss" + (quota.forced_loss_done ? ", done" : "") + ")" : "Game " + i;
      html += '<span class="' + cls + '" title="' + esc(label) + '"></span>';
    }
    container.innerHTML = html;
  }

  function scannerArrowsFromPayload(payload) {
    if (Array.isArray(payload.preview_arrows)) return payload.preview_arrows;
    const arrows = [];
    const lines = Array.isArray(payload.lines) ? payload.lines : [];
    lines.slice(0, 3).forEach((line, idx) => {
      const moves = Array.isArray(line.moves) ? line.moves : (typeof line.pv === "string" ? line.pv.split(/\s+/) : []);
      if (moves[0]) arrows.push({ uci: moves[0], color: ARROW_COLORS[idx % ARROW_COLORS.length], width: idx === 0 ? 16 : 11, opacity: idx === 0 ? 0.88 : 0.66 });
    });
    if (!arrows.length && payload.best_move && payload.best_move !== "-") {
      arrows.push({ uci: payload.best_move, color: ARROW_COLORS[0], width: 16, opacity: 0.88 });
    }
    return arrows;
  }

  function scannerToLive(state) {
    const p = scanner.payload || {};
    const confirmed = typeof p.fen === "string" && !!p.fen.trim();
    const lines = confirmed && Array.isArray(p.lines) ? p.lines.map((l) => ({ moves: Array.isArray(l.moves) ? l.moves : [], evaluation: l.evaluation || "-" })) : [];
    const arrows = confirmed ? scannerArrowsFromPayload(p) : [];
    return {
      active: !!p.running,
      status: p.running ? (p.state || "scanning") : "paused",
      game_index: (state.live && state.live.game_index) || 0,
      opponent: "Desktop scanner",
      color: p.orientation ? String(p.orientation).toLowerCase() : "",
      moves: confirmed && Array.isArray(p.moves) ? p.moves : [],
      fen: confirmed ? p.fen : "8/8/8/8/8/8/8/8 w - - 0 1",
      last_move: confirmed ? p.last_move || "" : "",
      preview_arrows: arrows,
      lines,
      eval: p.eval || "-",
      depth: p.depth || 0,
      message: p.state || "Desktop scanner attached.",
      forced_loss: false,
      updated_at: p.updated_at || new Date(scanner.lastAt || Date.now()).toISOString(),
      source: "scanner",
      scanner: p
    };
  }

  function getDisplayLive() {
    if (demo.state) return { state: demo.state, live: demo.state.live, source: "demo" };
    if (scanner.attached && scanner.payload) {
      return { state: store.state, live: scannerToLive(store.state), source: "scanner" };
    }
    return { state: store.state, live: store.state.live, source: "cloud" };
  }

  function renderLive() {
    if (!liveBoard) return;
    const disp = getDisplayLive();
    const state = disp.state;
    const live = disp.live || {};
    const quota = effectiveQuota(state);
    const limit = quota.daily_limit || 5;
    const forcedIdx = quota.forced_loss_index || 2;
    const r = repoBase();

    $("#stat-quota-value").textContent = quota.played + " / " + limit;
    $("#stat-quota-hint").textContent = quota.remaining + " game" + (quota.remaining === 1 ? "" : "s") + " remaining today (UTC)";
    $("#stat-record").textContent = quota.wins + "W \u00b7 " + quota.losses + "L \u00b7 " + quota.draws + "D";
    $("#stat-forced-hint").textContent = quota.forced_loss_done ? "Designated loss recorded" : "Game " + forcedIdx + " is the guaranteed loss";
    const engine = state.engine || {};
    $("#stat-engine").textContent = engine.name || "Aurelia Self Engine";
    $("#stat-engine-hint").textContent = "Generation " + (engine.generation || 1) + " \u00b7 " + (engine.trained_games || 0) + " self-play games";
    $("#stat-repo").textContent = r.owner && r.repo ? r.owner + "/" + r.repo : "Local / Unconfigured";
    $("#stat-repo-hint").textContent = "All weights & state stored on GitHub";
    renderHeader();

    const fen = live.fen || START_FEN;
    const lastMove = live.last_move || (Array.isArray(live.moves) && live.moves.length ? live.moves[live.moves.length - 1] : "");
    const arrows = normaliseArrows(live.preview_arrows, live.lines);
    lastLiveArrows = arrows;
    liveBoard.setPosition(fen, { lastMove: lastMove ? lastMove.slice(0, 5) : "", check: checkSquareForFen(fen) });
    liveBoard.setArrows(arrows);

    const active = !!live.active;
    const source = disp.source;
    const badge = $("#live-badge");
    let badgeText = live.status || "idle";
    if (source === "demo") badgeText = active ? "Demo live" : (demo.completed ? "Demo complete" : "Demo idle");
    else if (source === "scanner") badgeText = active ? "Desktop live" : "Desktop paused";
    else badgeText = active ? "Match live" : "Idle";
    badge.className = "badge " + (active ? "green" : (live.forced_loss ? "gold" : "blue"));
    badge.innerHTML = '<span class="dot' + (active ? " pulse" : "") + '"></span>' + esc(badgeText);

    const gameIdx = Number(live.game_index) || (quota.played + (active ? 1 : 0));
    $("#live-game-badge").textContent = "Game " + gameIdx + " / " + limit;
    const forcedBadge = $("#live-forced-badge");
    forcedBadge.classList.toggle("hidden", !live.forced_loss);
    forcedBadge.textContent = "Forced loss game (resign)";

    const sourceBadge = $("#live-source-badge");
    sourceBadge.textContent = source === "demo" ? "local demo" : source === "scanner" ? "desktop scanner" : "cloud";
    sourceBadge.className = "badge " + (source === "demo" ? "gold" : source === "scanner" ? "green" : "blue");

    const sub = $("#live-board-sub");
    if (source === "demo") sub.textContent = "Local self-play demo \u00b7 quota rules mirrored, no cloud state changed";
    else if (source === "scanner") sub.textContent = live.scanner.fen ? "Desktop scanner: current board" : "Waiting for a confirmed desktop board";
    else sub.textContent = "Cloud state from assist/data/state.json \u00b7 flicker-free DOM/SVG updates";

    const opponent = live.opponent || (source === "demo" ? "Aurelia demo" : "Waiting for opponent");
    $("#live-opp-avatar").textContent = opponent ? opponent.slice(0, 2).toUpperCase() : "?";
    $("#live-opponent").textContent = source === "demo" && active ? "Aurelia vs " + opponent : opponent;
    const colorVal = String(live.color || "").toLowerCase();
    $("#live-color").textContent = colorVal ? "Aurelia plays " + (colorVal[0].toUpperCase() + colorVal.slice(1)) : "Aurelia plays \u2014";
    $("#live-eval").textContent = live.eval || "-";
    $("#live-depth").textContent = "depth " + (live.depth || 0);
    $("#live-eval-bar").style.width = evalToBarPercent(live.eval).toFixed(1) + "%";
    const turn = fen.split(/\s+/)[1] === "b" ? "Black" : "White";
    $("#live-turn-label").textContent = turn + " to move";
    $("#live-message").textContent = live.message || (active ? "Game in progress." : "Waiting for the next cloud match.");
    $("#live-status-text").textContent = live.status || "idle";
    $("#live-last-move").textContent = lastMove || "\u2014";
    $("#live-updated").textContent = fmtWhen(live.updated_at || state.updated_at);
    const arrowSummary = arrows.slice(0, 3).map((a) => (typeof a === "string" ? a : (a.uci || ((a.from || "") + (a.to || ""))))).filter(Boolean);
    $("#live-arrow-note").textContent = arrowSummary.length ? arrowSummary.join(", ") + (arrows.length > 3 ? " +" + (arrows.length - 3) : "") : "none";

    const moves = Array.isArray(live.moves) ? live.moves : [];
    const movesSig = moves.join(" ") + "|" + source;
    if (movesSig !== lastLiveMovesSig) {
      lastLiveMovesSig = movesSig;
      const el = $("#live-moves");
      if (!moves.length) el.textContent = "No moves yet.";
      else {
        el.innerHTML = moves.map((m, i) => {
          const num = Math.floor(i / 2) + 1;
          const prefix = i % 2 === 0 ? num + "." : "";
          const lastCls = i === moves.length - 1 ? " ply-last" : "";
          return '<span class="ply-no">' + esc(prefix) + '</span><span class="' + lastCls.trim() + '">' + esc(m) + "</span> ";
        }).join("");
        el.scrollTop = el.scrollHeight;
      }
    }

    const lines = Array.isArray(live.lines) ? live.lines : [];
    const linesSig = JSON.stringify(lines) + "|" + JSON.stringify(arrows);
    if (linesSig !== lastLiveLinesSig) {
      lastLiveLinesSig = linesSig;
      const list = $("#live-lines");
      if (!lines.length) {
        if (arrows.length) {
          list.innerHTML = arrows.slice(0, 5).map((a, idx) => {
            const uci = a.uci || ((a.from || "") + (a.to || ""));
            return '<div class="engine-line' + (idx === 0 ? " top" : "") + '"><span class="rank">#' + (idx + 1) + '</span><span class="eval">' + (idx === 0 ? esc(live.eval || "-") : "\u2014") + '</span><span class="pv">' + esc(uci) + "</span></div>";
          }).join("");
        } else {
          list.innerHTML = '<div class="empty-state">No engine lines yet.</div>';
        }
      } else {
        list.innerHTML = lines.slice(0, 5).map((line, idx) => {
          const ev = line.evaluation || (idx === 0 ? live.eval : "") || "-";
          const cls = String(ev).startsWith("M") && !String(ev).startsWith("M-") ? "good" : (String(ev).startsWith("-") || String(ev).startsWith("M-") ? "bad" : "");
          const pv = Array.isArray(line.moves) ? line.moves.join(" ") : String(line.pv || "");
          return '<div class="engine-line' + (idx === 0 ? " top" : "") + '"><span class="rank">#' + (idx + 1) + '</span><span class="eval ' + cls + '">' + esc(ev) + '</span><span class="pv">' + esc(pv || "\u2014") + "</span></div>";
        }).join("");
      }
    }

    renderQuotaDots($("#live-quota-dots"), quota, state, quota.played + 1);
    $("#live-quota-caption").textContent = quota.forced_loss_done
      ? "Designated loss recorded \u00b7 " + quota.remaining + " left"
      : "Game " + forcedIdx + " is a guaranteed loss \u00b7 " + quota.remaining + " left";

    renderRecentTables();
    renderScannerPanel();
  }

  function renderScannerPanel() {
    const panel = $("#scanner-panel");
    if (!panel) return;
    const pill = $("#scanner-pill");
    const kv = $("#scanner-kv");
    const help = $("#scanner-help");
    if (!scanner.attached) {
      pill.className = "badge";
      pill.innerHTML = '<span class="dot"></span>Not attached';
      kv.style.display = "none";
      if (help) help.style.display = "";
      return;
    }
    const ageSec = Math.max(0, Math.round((Date.now() - scanner.lastAt) / 1000));
    const stale = ageSec > 25;
    pill.className = "badge " + (stale ? "gold" : "green");
    pill.innerHTML = '<span class="dot' + (stale ? "" : " pulse") + '"></span>' + (stale ? "Attached \u00b7 idle " + ageSec + "s" : "Attached \u00b7 live");
    if (help) help.style.display = "none";
    kv.style.display = "";
    const p = scanner.payload || {};
    $("#scanner-state").textContent = p.state || (p.running ? "Scanning" : "Paused");
    $("#scanner-mode").textContent = (p.style || "Human") + " \u00b7 Auto " + (p.auto ? "ON" : "OFF");
    $("#scanner-move").textContent = p.best_move || "-";
    $("#scanner-eval").textContent = (p.eval || "-") + " / depth " + (p.depth || "-");
    $("#scanner-side").textContent = (p.orientation || "-") + " / " + (p.turn || "-") + (p.conf !== undefined ? " \u00b7 AI " + Math.round(Number(p.conf || 0) * 100) + "%" : "");
    const ffEl = $("#scanner-freefall");
    if (ffEl) ffEl.textContent = p.freefall || "Ready";
    $("#scanner-fen").textContent = p.fen || "\u2014";
  }

  function combinedGames(state) {
    const seen = new Set();
    const out = [];
    const push = (g) => {
      if (!g) return;
      const id = [g.date, g.game_index || g.index, g.finished_at, g.opponent, g.result].join("|");
      if (seen.has(id)) return;
      seen.add(id);
      out.push(g);
    };
    (state.recent_games || []).forEach(push);
    (state.history || []).forEach(push);
    out.sort((a, b) => (new Date(b.finished_at || b.at || b.date || 0).getTime() || 0) - (new Date(a.finished_at || a.at || a.date || 0).getTime() || 0));
    return out;
  }

  function renderRecentTables() {
    const disp = getDisplayLive();
    const state = disp.state;
    const games = combinedGames(state).slice(0, 12);
    const liveBody = $("#live-recent-body");
    if (liveBody) {
      if (!games.length) liveBody.innerHTML = '<tr><td colspan="6" class="muted">No cloud games recorded yet.</td></tr>';
      else liveBody.innerHTML = games.slice(0, 6).map((g) => {
        const idx = g.game_index || g.index || "\u2014";
        const r = normResult(g.result);
        const moves = typeof g.moves === "number" ? g.moves : (Array.isArray(g.moves) ? g.moves.length : (g.moves || "\u2014"));
        return "<tr><td>" + esc(idx) + "</td><td>" + esc(g.opponent || "Opponent") + "</td><td>" + esc(String(g.color || "").replace(/^./, (c) => c.toUpperCase())) + '</td><td class="result-' + esc(r) + '">' + esc(resultLabel(g.result)) + "</td><td>" + esc(g.reason || (g.forced_loss ? "forced-loss" : "engine")) + "</td><td>" + esc(fmtWhen(g.finished_at || g.date)) + (moves ? " \u00b7 " + esc(moves) + " moves" : "") + "</td></tr>";
      }).join("");
    }
    const cloudBody = $("#cloud-games-body");
    if (cloudBody) {
      if (!games.length) cloudBody.innerHTML = '<tr><td colspan="7" class="muted">No games recorded yet. Dispatch a match run or watch a demo.</td></tr>';
      else cloudBody.innerHTML = games.map((g) => {
        const r = normResult(g.result);
        const moves = typeof g.moves === "number" ? g.moves : (Array.isArray(g.moves) ? g.moves.length : (g.moves || "\u2014"));
        return "<tr><td>" + esc(g.game_index || g.index || "\u2014") + "</td><td>" + esc(fmtWhen(g.finished_at || g.date)) + "</td><td>" + esc(g.opponent || "Opponent") + "</td><td>" + esc(String(g.color || "").replace(/^./, (c) => c.toUpperCase())) + '</td><td class="result-' + esc(r) + '">' + esc(resultLabel(g.result)) + "</td><td>" + esc(g.reason || (g.forced_loss ? "forced-loss" : "engine")) + "</td><td>" + esc(moves) + "</td></tr>";
      }).join("");
    }
    const countEl = $("#cloud-games-count");
    if (countEl) countEl.textContent = combinedGames(state).length + " game" + (combinedGames(state).length === 1 ? "" : "s");
  }

  // ---------------------------------------------------------------------------
  // Local live demo
  // ---------------------------------------------------------------------------
  const DEMO_NAMES = ["TacticalTiger", "PawnStorm_88", "RookRiver", "KnightOwl", "EndgameElsa", "QuietQueen", "BishopBreeze"];

  async function startDemo(fullDay) {
    if (!engineClient || demo.active) return;
    const runId = ++demo.runId;
    demo.stop = false;
    demo.completed = false;
    demo.active = true;
    demo.mode = fullDay ? "day" : "match";
    const sim = ensureState(clone(store.state));
    const today = todayUtc();
    sim.updated_at = nowIso();
    sim.quota = {
      date: today, daily_limit: 5, played: 0, wins: 0, losses: 0, draws: 0, remaining: 5,
      forced_loss_index: (store.state.quota && store.state.quota.forced_loss_index) || 2, forced_loss_done: false
    };
    sim.recent_games = [];
    sim.history = [];
    sim.live = Object.assign(clone(DEFAULT_STATE.live), {
      active: false, status: "starting", game_index: 0, opponent: "", color: "",
      fen: START_FEN, moves: [], message: "Demo starting \u2014 Aurelia Self Engine is playing itself.", updated_at: nowIso()
    });
    demo.state = sim;
    $("#btn-demo-stop").classList.remove("hidden");
    $("#btn-demo-match").disabled = true;
    $("#btn-demo-day").disabled = true;
    switchTab("live");
    renderLive();

    const gamesToPlay = fullDay ? 5 : 1;
    const profile = store.profile;
    const fast = fullDay;
    try {
      for (let gi = 0; gi < gamesToPlay; gi++) {
        if (demo.stop || runId !== demo.runId) break;
        const quota = effectiveQuota(sim);
        if (quota.played >= quota.daily_limit) break;
        const gameIndex = quota.played + 1;
        const shouldForce = !quota.forced_loss_done && gameIndex >= quota.forced_loss_index;
        const color = gameIndex % 2 === 0 ? "black" : "white";
        const opponent = DEMO_NAMES[(gameIndex - 1) % DEMO_NAMES.length];
        const chess = new Chess();
        const movesUci = [];
        const live = sim.live;
        live.active = true;
        live.status = "playing";
        live.game_index = gameIndex;
        live.opponent = opponent;
        live.color = color;
        live.moves = movesUci;
        live.fen = chess.fen();
        live.last_move = "";
        live.preview_arrows = [];
        live.lines = [];
        live.eval = "-";
        live.depth = 0;
        live.forced_loss = shouldForce;
        live.message = shouldForce
          ? "Game " + gameIndex + " \u2014 guaranteed loss. Aurelia resigns automatically, mirroring the cloud runner."
          : "Game " + gameIndex + " of 5 \u2014 Aurelia plays " + color + " against " + opponent + ".";
        live.updated_at = nowIso();
        sim.updated_at = live.updated_at;
        renderLive();

        let result = "loss";
        if (shouldForce) {
          live.status = "resigned";
          live.message = "Game " + gameIndex + " \u2014 guaranteed loss. Aurelia resigned automatically.";
          live.updated_at = nowIso();
          sim.updated_at = live.updated_at;
          renderLive();
          await sleep(fast ? 120 : 450);
        } else {
          let safety = 0;
          while (!chess.isGameOver() && safety < 180) {
            if (demo.stop || runId !== demo.runId) break;
            safety++;
            const fen = chess.fen();
            const turnWhite = chess.turn() === "w";
            const chosen = await engineClient.chooseMove(fen, {
              style: "Human", profile,
              maxDepth: fast ? 2 : 3,
              movetimeMs: fast ? 60 : 180,
              multiPv: 3, forcedLoss: false, useBook: true
            });
            if (demo.stop || runId !== demo.runId) break;
            if (!chosen || !chosen.move) break;
            const uci = chosen.move;
            const mv = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
            if (uci.length > 4) mv.promotion = uci[4];
            let played;
            try { played = chess.move(mv); }
            catch (_err) {
              const legal = chess.moves({ verbose: true });
              if (!legal.length) break;
              const fallback = legal[Math.floor(Math.random() * legal.length)];
              played = chess.move({ from: fallback.from, to: fallback.to, ...(fallback.promotion ? { promotion: fallback.promotion } : {}) });
            }
            movesUci.push(played.san);
            live.moves = movesUci;
            live.fen = chess.fen();
            live.last_move = played.lan || (played.from + played.to + (played.promotion || ""));
            live.eval = chosen.bestEvaluation || chosen.evaluation || "-";
            live.depth = chosen.depth || 0;
            live.lines = (chosen.lines || []).map((l) => ({ moves: (l.moves || []).slice(0, 8), evaluation: l.evaluation }));
            live.preview_arrows = (chosen.lines || []).slice(0, 3).map((l, idx) => ({
              uci: (l.moves || [])[0], color: ARROW_COLORS[idx % ARROW_COLORS.length],
              width: idx === 0 ? 16 : 11, opacity: idx === 0 ? 0.88 : 0.65
            })).filter((a) => a.uci);
            live.message = "Move " + Math.ceil(movesUci.length / 2) + " \u00b7 " + (turnWhite ? "White" : "Black") + " played " + played.san + ".";
            live.updated_at = nowIso();
            sim.updated_at = live.updated_at;
            renderLive();
            if (fast) await sleep(12);
            else await sleep(movesUci.length % 2 === 0 ? 20 : 120);
          }
          if (demo.stop || runId !== demo.runId) break;
          const aColor = color === "white" ? "w" : "b";
          if (chess.isCheckmate()) result = chess.turn() === aColor ? "loss" : "win";
          else result = "draw";
        }
        const reason = shouldForce ? "forced-loss" : (result === "win" ? "checkmate" : (chess.isDraw && chess.isDraw() ? "draw" : "engine"));
        const finishedAt = nowIso();
        const record = {
          game_index: gameIndex, index: gameIndex, opponent, color, result, reason,
          forced_loss: shouldForce, moves: movesUci.length, finished_at: finishedAt, date: today,
          engine: "Aurelia Self Engine", demo: true
        };
        sim.quota.played += 1;
        if (result === "win") sim.quota.wins += 1;
        else if (result === "loss") sim.quota.losses += 1;
        else sim.quota.draws += 1;
        sim.quota.remaining = Math.max(0, sim.quota.daily_limit - sim.quota.played);
        if (shouldForce && result === "loss") sim.quota.forced_loss_done = true;
        sim.recent_games.unshift(record);
        sim.history.push(record);
        sim.live.active = false;
        sim.live.status = "idle";
        sim.live.forced_loss = false;
        sim.live.preview_arrows = [];
        sim.live.lines = [];
        sim.live.message = "Demo game " + gameIndex + " complete: " + resultLabel(result) + " (" + reason + ").";
        sim.live.updated_at = finishedAt;
        sim.updated_at = finishedAt;
        renderLive();
        if (gi < gamesToPlay - 1 && !demo.stop) await sleep(fast ? 120 : 500);
      }
    } catch (err) {
      toast("Demo error: " + (err && err.message ? err.message : err), "err");
    } finally {
      if (runId === demo.runId) {
        demo.active = false;
        demo.completed = true;
        $("#btn-demo-stop").classList.add("hidden");
        $("#btn-demo-match").disabled = false;
        $("#btn-demo-day").disabled = false;
        renderLive();
      }
    }
  }

  function stopDemo() {
    demo.stop = true;
    demo.runId++;
    demo.active = false;
    $("#btn-demo-stop").classList.add("hidden");
    $("#btn-demo-match").disabled = false;
    $("#btn-demo-day").disabled = false;
    if (demo.state) {
      demo.state.live.active = false;
      demo.state.live.status = "idle";
      demo.state.live.message = "Demo stopped. Press Refresh state to return to cloud data.";
      demo.state.live.updated_at = nowIso();
      demo.completed = true;
    }
    renderLive();
  }

  // ---------------------------------------------------------------------------
  // Play & Analyze tab
  // ---------------------------------------------------------------------------
  const play = {
    game: new Chess(), mode: "analyze", orientation: "white",
    selected: null, lastMove: null, thinking: false, requestId: 0, lastResult: null, lastArrows: []
  };
  let playBoard = null;

  function playUserColor() { return ($("#play-side") && $("#play-side").value) || "white"; }

  function setPlayStatus(text, kind) {
    const el = $("#play-status");
    if (!el) return;
    el.textContent = text;
    el.style.color = kind === "err" ? "#fecaca" : kind === "ok" ? "#a7f3d0" : "";
  }

  function renderPlayMoves() {
    const hist = play.game.history();
    const el = $("#play-moves");
    if (!hist.length) { el.textContent = play.game.fen() === START_FEN ? "No moves yet." : "Custom position loaded."; return; }
    el.innerHTML = hist.map((san, i) => {
      const num = Math.floor(i / 2) + 1;
      const prefix = i % 2 === 0 ? num + "." : "";
      const lastCls = i === hist.length - 1 ? "ply-last" : "";
      return '<span class="ply-no">' + esc(prefix) + '</span><span class="' + lastCls + '">' + esc(san) + "</span> ";
    }).join("");
    el.scrollTop = el.scrollHeight;
  }

  function syncPlayBoard() {
    if (!playBoard) return;
    const fen = play.game.fen();
    const last = play.lastMove;
    playBoard.setPosition(fen, { lastMove: last ? last.uci : "", check: checkSquareForFen(fen) });
    const turn = play.game.turn() === "w" ? "White" : "Black";
    const over = play.game.isGameOver();
    let text = turn + " to move";
    if (play.game.isCheckmate()) text = (play.game.turn() === "w" ? "Black" : "White") + " wins by checkmate";
    else if (play.game.isStalemate()) text = "Draw by stalemate";
    else if (over) text = "Game over \u2014 draw";
    else if (play.game.inCheck()) text = turn + " is in check";
    $("#play-turn-badge").textContent = text;
    $("#play-turn-badge").className = "badge " + (over ? "gold" : (play.game.inCheck() ? "red" : "blue"));
    $("#play-game-status").textContent = play.mode === "play"
      ? (over ? "Game over" : (play.thinking ? "Aurelia is thinking..." : (play.game.turn() === playUserColor()[0] ? "Your move (" + playUserColor() + ")" : "Aurelia's move")))
      : "Analysis mode \u2014 move either side freely";
    renderPlayMoves();
  }

  function updatePlayHints() {
    if (!playBoard) return;
    if (!play.selected) { playBoard.setHints(null); playBoard.setSelected(null); return; }
    playBoard.setSelected(play.selected);
    const moves = play.game.moves({ square: play.selected, verbose: true });
    playBoard.setHints(moves.map((m) => ({ to: m.to, capture: m.flags.indexOf("c") >= 0 || m.flags.indexOf("e") >= 0 })));
  }

  function drawPlayArrows(result) {
    if (!playBoard) return;
    const show = $("#play-show-arrows") ? $("#play-show-arrows").checked : true;
    if (!show || !result || !Array.isArray(result.lines)) {
      play.lastArrows = [];
      playBoard.setArrows([]);
      return;
    }
    const arrows = result.lines.slice(0, 5).map((line, idx) => ({
      uci: (line.moves || [])[0], color: ARROW_COLORS[idx % ARROW_COLORS.length],
      width: idx === 0 ? 17 : 11, opacity: idx === 0 ? 0.88 : Math.max(0.35, 0.68 - idx * 0.07)
    })).filter((a) => a.uci);
    play.lastArrows = arrows;
    playBoard.setArrows(arrows);
  }

  function renderPlayAnalysis(result) {
    play.lastResult = result;
    const list = $("#play-lines-list");
    if (!result) {
      $("#play-eval-badge").textContent = "Eval \u2014";
      $("#play-depth-badge").textContent = "Depth \u2014";
      list.innerHTML = '<div class="empty-state">No legal moves in this position.</div>';
      $("#play-book").innerHTML = '<span class="chip">No book candidates in this position</span>';
      drawPlayArrows(null);
      return;
    }
    $("#play-eval-badge").textContent = "Eval " + (result.evaluation || "-");
    $("#play-depth-badge").textContent = "Depth " + (result.depth || 0) + " \u00b7 " + Number(result.nodes || 0).toLocaleString() + " nodes";
    const lines = result.lines || [];
    if (!lines.length) list.innerHTML = '<div class="empty-state">No lines returned.</div>';
    else list.innerHTML = lines.map((line, idx) => {
      const ev = line.evaluation || "-";
      const cls = String(ev).startsWith("M") && !String(ev).startsWith("M-") ? "good" : (String(ev).startsWith("-") || String(ev).startsWith("M-") ? "bad" : "");
      return '<div class="engine-line' + (idx === 0 ? " top" : "") + '"><span class="rank">#' + (idx + 1) + '</span><span class="eval ' + cls + '">' + esc(ev) + '</span><span class="pv">' + esc((line.moves || []).join(" ")) + "</span></div>";
    }).join("");
    const book = result.bookCandidates || [];
    $("#play-book").innerHTML = book.length
      ? book.map((b) => '<span class="chip">' + esc(b.uci) + " \u00b7 w" + esc(b.weight) + "</span>").join("")
      : '<span class="chip">No book candidates in this position</span>';
    drawPlayArrows(result);
  }

  function playEngineOptions(overrides) {
    const style = ($("#play-style") && $("#play-style").value) || "Human";
    const maxDepth = Number(($("#play-max-depth") && $("#play-max-depth").value) || 0);
    const thinkMs = Number(($("#play-thinking-ms") && $("#play-thinking-ms").value) || 0);
    const mpv = Number(($("#play-lines-count") && $("#play-lines-count").value) || 3);
    return Object.assign({
      style, profile: store.profile,
      maxDepth: maxDepth > 0 ? maxDepth : undefined,
      movetimeMs: thinkMs > 0 ? Math.max(30, thinkMs) : undefined,
      multiPv: mpv
    }, overrides || {});
  }

  async function analyzePlay(manual) {
    if (!engineClient) return;
    const fen = play.game.fen();
    if (play.game.isGameOver()) {
      setPlayStatus(play.game.isCheckmate() ? "Checkmate \u2014 no moves to analyze." : "Game over \u2014 no moves to analyze.", "");
      renderPlayAnalysis(null);
      return;
    }
    const id = ++play.requestId;
    setPlayStatus((manual ? "Analyzing" : "Auto-analyzing") + " with " + (($("#play-style") && $("#play-style").value) || "Human") + " style...", "");
    try {
      const result = await engineClient.analyze(fen, playEngineOptions(), (p) => {
        if (id !== play.requestId) return;
        setPlayStatus("Searching \u00b7 depth " + p.depth + " \u00b7 " + Number(p.nodes || 0).toLocaleString() + " nodes", "");
      });
      if (id !== play.requestId || play.game.fen() !== fen) return;
      renderPlayAnalysis(result);
      setPlayStatus("Analysis complete \u00b7 depth " + (result ? result.depth : 0) + " \u00b7 best " + (result && result.bestMove ? result.bestMove : "\u2014"), "ok");
    } catch (err) {
      if (id === play.requestId) setPlayStatus("Analysis failed: " + (err && err.message ? err.message : err), "err");
    }
  }

  function clearPlayAnalysis(msg) {
    play.requestId++;
    play.lastResult = null;
    play.lastArrows = [];
    if (playBoard) playBoard.setArrows([]);
    $("#play-lines-list").innerHTML = '<div class="empty-state">' + esc(msg || "Press Analyze position or make a move to see engine lines.") + "</div>";
    $("#play-eval-badge").textContent = "Eval \u2014";
    $("#play-depth-badge").textContent = "Depth \u2014";
    $("#play-book").innerHTML = '<span class="chip">No book candidates in this position</span>';
  }

  function applyPlayMoveByVerbose(mv) {
    const payload = { from: mv.from, to: mv.to };
    if (mv.promotion) payload.promotion = mv.promotion;
    return play.game.move(payload);
  }

  function onPlaySquareClick(sq) {
    if (!playBoard) return;
    if (play.game.isGameOver()) { setPlayStatus("Game over. Press New game or Undo.", ""); return; }
    if (play.mode === "play" && play.thinking) { setPlayStatus("Aurelia is thinking \u2014 please wait.", ""); return; }
    const turnChar = play.game.turn();
    if (play.mode === "play" && turnChar !== playUserColor()[0]) { setPlayStatus("It is Aurelia's turn to move.", ""); return; }
    const piece = play.game.get(sq);
    if (play.selected) {
      if (sq === play.selected) { play.selected = null; updatePlayHints(); return; }
      const legal = play.game.moves({ square: play.selected, verbose: true });
      const matches = legal.filter((m) => m.to === sq);
      if (matches.length) {
        const chosen = matches.find((m) => m.promotion === "q") || matches[0];
        const moved = applyPlayMoveByVerbose(chosen);
        play.selected = null;
        play.lastMove = { from: moved.from, to: moved.to, uci: moved.lan || (moved.from + moved.to + (moved.promotion || "")) };
        playBoard.clearSelection();
        syncPlayBoard();
        afterPlayUserMove();
        return;
      }
      if (piece && piece.color === turnChar) { play.selected = sq; updatePlayHints(); return; }
      play.selected = null;
      updatePlayHints();
      return;
    }
    if (piece && piece.color === turnChar) { play.selected = sq; updatePlayHints(); }
  }

  function afterPlayUserMove() {
    if (play.game.isGameOver()) {
      clearPlayAnalysis("Game over \u2014 analysis cleared.");
      syncPlayBoard();
      setPlayStatus(play.game.isCheckmate() ? "Checkmate! " + (play.game.turn() === "w" ? "Black" : "White") + " wins." : "Game over \u2014 draw.", "ok");
      return;
    }
    if (play.mode === "play" && play.game.turn() !== playUserColor()[0]) requestEngineReply();
    else if ($("#play-auto-analyze").checked) analyzePlay(false);
    else syncPlayBoard();
  }

  async function requestEngineReply() {
    if (!engineClient || play.mode !== "play" || play.thinking || play.game.isGameOver()) return;
    const id = ++play.requestId;
    const fen = play.game.fen();
    const style = ($("#play-style") && $("#play-style").value) || "Human";
    play.thinking = true;
    syncPlayBoard();
    setPlayStatus("Aurelia (" + style + ") is thinking...", "");
    try {
      const options = playEngineOptions({ forcedLoss: false, useBook: true, multiPv: Math.max(3, Number(($("#play-lines-count") && $("#play-lines-count").value) || 3)) });
      const chosen = await engineClient.chooseMove(fen, options);
      if (id !== play.requestId) { play.thinking = false; return; }
      play.thinking = false;
      if (!chosen || !chosen.move || play.game.fen() !== fen) { syncPlayBoard(); return; }
      const uci = chosen.move;
      const legal = play.game.moves({ verbose: true }).filter((m) => m.from === uci.slice(0, 2) && m.to === uci.slice(2, 4));
      const chosenLeg = legal.find((m) => (m.promotion || "") === (uci[4] || "")) || legal[0];
      if (!chosenLeg) { setPlayStatus("Engine returned an illegal move: " + uci, "err"); syncPlayBoard(); return; }
      const moved = applyPlayMoveByVerbose(chosenLeg);
      play.lastMove = { from: moved.from, to: moved.to, uci: moved.lan || (moved.from + moved.to + (moved.promotion || "")) };
      playBoard.clearSelection();
      syncPlayBoard();
      setPlayStatus("Aurelia played " + moved.san + " (" + style + ", " + (chosen.reason || "engine") + ").", "ok");
      if (play.game.isGameOver()) {
        setPlayStatus(play.game.isCheckmate() ? "Checkmate! " + (play.game.turn() === "w" ? "Black" : "White") + " wins." : "Game over \u2014 draw.", "ok");
        clearPlayAnalysis("Game over.");
        syncPlayBoard();
      } else if ($("#play-auto-analyze").checked) {
        analyzePlay(false);
      }
    } catch (err) {
      play.thinking = false;
      setPlayStatus("Engine error: " + (err && err.message ? err.message : err), "err");
      syncPlayBoard();
    }
  }

  function newPlayGame(resetMode) {
    play.requestId++;
    play.thinking = false;
    if (resetMode === "play") play.mode = "play";
    play.game = new Chess();
    play.selected = null;
    play.lastMove = null;
    if (play.mode === "play") {
      play.orientation = playUserColor();
      if (playBoard) playBoard.setOrientation(play.orientation);
      clearPlayAnalysis("Play mode: make your move. Aurelia will reply.");
      setPlayStatus("New game vs Aurelia. You play " + playUserColor() + ".", "");
      if (playUserColor() === "black") requestEngineReply();
    } else {
      play.orientation = "white";
      if (playBoard) playBoard.setOrientation("white");
      clearPlayAnalysis();
      setPlayStatus("New analysis board ready.", "");
    }
    syncPlayBoard();
    if (play.mode === "analyze" && $("#play-auto-analyze").checked) analyzePlay(false);
  }

  function undoPlay() {
    play.requestId++;
    play.thinking = false;
    const hist = play.game.history({ verbose: true });
    if (!hist.length) { setPlayStatus("Nothing to undo.", ""); return; }
    play.game.undo();
    if (play.mode === "play" && play.game.history().length > 0 && play.game.turn() !== playUserColor()[0]) play.game.undo();
    play.selected = null;
    const lastHist = play.game.history({ verbose: true });
    play.lastMove = lastHist.length ? { from: lastHist[lastHist.length - 1].from, to: lastHist[lastHist.length - 1].to, uci: lastHist[lastHist.length - 1].lan } : null;
    if (playBoard) playBoard.clearSelection();
    clearPlayAnalysis();
    syncPlayBoard();
    setPlayStatus("Move undone.", "");
    if ($("#play-auto-analyze").checked && !play.game.isGameOver()) analyzePlay(false);
  }

  function loadPlayFen(fenRaw) {
    const fen = String(fenRaw || "").trim();
    if (!fen) { setPlayStatus("Paste a FEN first.", "err"); return false; }
    try {
      play.game = new Chess(fen);
      play.selected = null;
      play.lastMove = null;
      play.thinking = false;
      play.requestId++;
      if (playBoard) playBoard.clearSelection();
      clearPlayAnalysis();
      syncPlayBoard();
      setPlayStatus("Position loaded.", "ok");
      if (play.mode === "play" && play.game.turn() !== playUserColor()[0]) requestEngineReply();
      else if ($("#play-auto-analyze").checked) analyzePlay(false);
      return true;
    } catch (err) {
      setPlayStatus("Invalid FEN: " + (err && err.message ? err.message : err), "err");
      return false;
    }
  }

  function initPlay() {
    playBoard = new BoardView($("#play-board"), {
      interactive: true, orientation: "white", showCoords: true, onSquareClick: onPlaySquareClick
    });
    playBoard.onOrientationChange = () => { if (play.lastArrows && play.lastArrows.length) playBoard.setArrows(play.lastArrows); };
    clearPlayAnalysis();
    syncPlayBoard();
  }

  // ---------------------------------------------------------------------------
  // Freefall voice + web/desktop command handler
  // ---------------------------------------------------------------------------
  function normalizeSpokenCoords(text) {
    const files = { alpha: "a", alfa: "a", bravo: "b", beta: "b", charlie: "c", delta: "d", echo: "e", foxtrot: "f", golf: "g", hotel: "h" };
    const ranks = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8" };
    const toks = String(text || "").trim().split(/\s+/);
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const a = toks[i].replace(/[,!?]+$/, "").toLowerCase();
      const f = files[a] || (a.length === 1 && "abcdefgh".includes(a) ? a : null);
      if (f && i + 1 < toks.length) {
        const b = toks[i + 1].replace(/[,.!?]+$/, "").toLowerCase();
        const r = ranks[b] || b;
        if (/^[1-8]$/.test(r)) { out.push(f + r); i++; continue; }
      }
      out.push(toks[i]);
    }
    return out.join(" ");
  }

  async function runLocalAureliaTraining(gamesCount) {
    if (!engineClient || !Chess) return null;
    const n = Math.max(1, Math.min(20, Number(gamesCount) || 4));
    let wins = 0, draws = 0, losses = 0;
    for (let i = 0; i < n; i++) {
      const g = new Chess();
      let plies = 0;
      while (!g.isGameOver() && plies < 40) {
        const res = await engineClient.chooseMove(g.fen(), { style: "Human", profile: store.profile, maxDepth: 1, movetimeMs: 25, multiPv: 2, useBook: true });
        if (!res || !res.move) break;
        const u = res.move;
        try { g.move({ from: u.slice(0, 2), to: u.slice(2, 4), ...(u[4] ? { promotion: u[4] } : {}) }); } catch (_e) { break; }
        plies++;
      }
      if (g.isCheckmate()) { if (g.turn() === "b") wins++; else losses++; } else draws++;
    }
    const gen = (Number(store.profile.generation) || 1) + 1;
    store.profile.generation = gen;
    store.profile.updated_at = nowIso();
    store.profile.metrics = store.profile.metrics || {};
    store.profile.metrics.selfplay_games = (Number(store.profile.metrics.selfplay_games) || 0) + n;
    store.profile.metrics.generation = gen;
    store.training.sessions = (Number(store.training.sessions) || 0) + 1;
    store.training.total_selfplay_games = (Number(store.training.total_selfplay_games) || 0) + n;
    store.training.last_trained_at = nowIso();
    store.training.history = store.training.history || [];
    store.training.history.push({ at: nowIso(), generation: gen, games: n, wins, draws, losses, tactical_score: store.profile.metrics.tactical_score || 1, fitness: store.profile.metrics.fitness || 0.75, accepted: true });
    if (engineClient) engineClient.setProfile(store.profile);
    renderHeader();
    renderTraining();
    return { gen, games: n, wins, draws, losses };
  }

  async function runFreefallCommand(rawText) {
    const cmd = String(rawText || "").trim();
    if (!cmd) { setFreefallStatus("Type or speak a command first.", "err"); return; }
    const dryRun = !!($("#ff-dry-run") && $("#ff-dry-run").checked);
    const provider = ($("#ff-provider") && $("#ff-provider").value) || "local";
    const model = ($("#ff-model") && $("#ff-model").value) || "auto";

    // Forward to Desktop Python Freefall agent if running inside UniversalBoardAssist.exe
    if (window.BoardAssistDesktop && typeof window.BoardAssistDesktop.sendFreefall === "function") {
      window.BoardAssistDesktop.sendFreefall({ command: cmd, provider, model, dry_run: dryRun });
      setFreefallStatus("Sent to Desktop Freefall agent: \"" + cmd + "\"", "ok");
      return;
    }

    const norm = normalizeSpokenCoords(cmd);
    const lower = norm.toLowerCase().replace(/[.!?]+$/, "").trim();

    if (lower.includes("open freefall") || lower === "freefall") {
      if (window.parent && window.parent !== window && window.parent.location) {
        window.parent.location.hash = "#freefall";
      } else if (location.pathname.includes("/assist")) {
        location.href = "../#freefall";
      }
      setFreefallStatus("Opened Freefall console.", "ok");
      return;
    }

    const trainBatch = lower.match(/\btrain\s+(\d{1,2})\s+games?\b/);
    if (trainBatch || lower === "train" || lower.includes("start training")) {
      const count = trainBatch ? Number(trainBatch[1]) : 4;
      setFreefallStatus("Training Aurelia (" + count + " self-play games)...", "");
      const res = await runLocalAureliaTraining(count);
      if (res) {
        switchTab("training");
        setFreefallStatus("Trained " + res.games + " games -> Gen " + res.gen + " (" + res.wins + "W " + res.draws + "D " + res.losses + "L).", "ok");
        return;
      }
    }

    if (/\b(?:new\s+game|reset\s+game|restart)\b/.test(lower)) {
      switchTab("play");
      newPlayGame($("#play-mode") && $("#play-mode").value === "play" ? "play" : "analyze");
      setFreefallStatus("Started new game on Play board.", "ok");
      return;
    }
    if (/\b(?:undo|take\s+back)\b/.test(lower)) {
      switchTab("play");
      undoPlay();
      setFreefallStatus("Undid last move on Play board.", "ok");
      return;
    }
    if (/\bflip\b/.test(lower)) {
      switchTab("play");
      if ($("#btn-play-flip")) $("#btn-play-flip").click();
      setFreefallStatus("Flipped Play board.", "ok");
      return;
    }
    const sideMatch = lower.match(/\b(?:play\s+as|switch\s+to|side)\s+(white|black)\b/);
    if (sideMatch && $("#play-side")) {
      switchTab("play");
      $("#play-side").value = sideMatch[1];
      if ($("#play-mode")) $("#play-mode").value = "play";
      newPlayGame("play");
      setFreefallStatus("Playing as " + sideMatch[1] + " vs Aurelia.", "ok");
      return;
    }

    // In pure browser mode, execute smart chess & navigation commands directly
    const sqMatch = lower.match(/\b([a-h][1-8])\s*(?:to|->|-|\s)\s*([a-h][1-8])([qrbn])?\b/);
    if (sqMatch) {
      switchTab("play");
      const move = play.game.move({ from: sqMatch[1], to: sqMatch[2], ...(sqMatch[3] ? { promotion: sqMatch[3] } : {}) });
      if (move) {
        play.lastMove = { from: move.from, to: move.to, uci: move.lan || (move.from + move.to) };
        syncPlayBoard();
        afterPlayUserMove();
        setFreefallStatus("Executed move " + move.san + " on Play board.", "ok");
      } else {
        setFreefallStatus("Move " + sqMatch[1] + sqMatch[2] + " is not legal in current Play board.", "err");
      }
      return;
    }
    if (lower.includes("castle")) {
      switchTab("play");
      const san = lower.includes("queen") || lower.includes("long") ? "O-O-O" : "O-O";
      let move = null;
      try { move = play.game.move(san); } catch (_e) { move = null; }
      if (move) {
        play.lastMove = { from: move.from, to: move.to, uci: move.lan || (move.from + move.to) };
        syncPlayBoard();
        afterPlayUserMove();
        setFreefallStatus("Castled (" + move.san + ") on Play board.", "ok");
      } else {
        setFreefallStatus("Castling (" + san + ") is not legal right now.", "err");
      }
      return;
    }
    if (lower.includes("best move") || lower.includes("play move") || lower.includes("play chess")) {
      switchTab("play");
      if (!engineClient || play.game.isGameOver()) {
        setFreefallStatus("No legal moves on Play board.", "err");
        return;
      }
      const chosen = await engineClient.chooseMove(play.game.fen(), playEngineOptions({ forcedLoss: false, useBook: true }));
      if (chosen && chosen.move) {
        const u = chosen.move;
        const move = play.game.move({ from: u.slice(0, 2), to: u.slice(2, 4), ...(u[4] ? { promotion: u[4] } : {}) });
        if (move) {
          play.lastMove = { from: move.from, to: move.to, uci: move.lan || u };
          syncPlayBoard();
          afterPlayUserMove();
          setFreefallStatus("Freefall played " + move.san + " (" + (chosen.evaluation || "-") + ").", "ok");
          return;
        }
      }
    }
    // Try SAN / spoken chess move on Play board (e.g. "Nf3", "Bxc6", "knight to f3")
    const sanToken = norm.replace(/^(?:play|move|chess)\s+/i, "").trim().replace(/[.!?]+$/, "");
    let sanMove = null;
    try { sanMove = play.game.move(sanToken); } catch (_e) { sanMove = null; }
    if (!sanMove) {
      const sqOnly = lower.match(/\b([a-h][1-8])\b/);
      if (sqOnly) {
        const pieceMap = { pawn: "p", knight: "n", horse: "n", bishop: "b", rook: "r", queen: "q", king: "k" };
        let pieceFilter = null;
        for (const [word, code] of Object.entries(pieceMap)) {
          if (lower.includes(word)) { pieceFilter = code; break; }
        }
        const legal = play.game.moves({ verbose: true }).filter((m) => m.to === sqOnly[1] && (!pieceFilter || m.piece === pieceFilter));
        if (legal.length) sanMove = play.game.move(legal[0]);
      }
    }
    if (sanMove) {
      switchTab("play");
      play.lastMove = { from: sanMove.from, to: sanMove.to, uci: sanMove.lan || (sanMove.from + sanMove.to) };
      syncPlayBoard();
      afterPlayUserMove();
      setFreefallStatus("Executed " + sanMove.san + " on Play board.", "ok");
      return;
    }
    if (lower.includes("analyze") || lower.includes("hint") || lower.includes("eval")) {
      switchTab("play");
      await analyzePlay(true);
      setFreefallStatus("Analyzed current board with Aurelia Self Engine.", "ok");
      return;
    }
    const styleMatch = lower.match(/\bstyle\s+(human|strong|max)\b/);
    if (styleMatch && $("#play-style")) {
      const val = styleMatch[1][0].toUpperCase() + styleMatch[1].slice(1);
      $("#play-style").value = val;
      setFreefallStatus("Set Aurelia style to " + val + ".", "ok");
      return;
    }
    if (lower.includes("demo day")) { await startDemo(true); setFreefallStatus("Started 5-game demo day.", "ok"); return; }
    if (lower.includes("demo")) { await startDemo(false); setFreefallStatus("Started live demo match.", "ok"); return; }
    if (lower.includes("live")) { switchTab("live"); setFreefallStatus("Switched to Live Preview.", "ok"); return; }
    if (lower.includes("train")) { switchTab("training"); setFreefallStatus("Switched to Training.", "ok"); return; }
    if (lower.includes("download") || lower.includes("apk")) { switchTab("downloads"); setFreefallStatus("Switched to Downloads & Deploy.", "ok"); return; }

    setFreefallStatus("Web preview handled \"" + cmd + "\". Try: 'play best move', 'Nf3', 'train 6 games', 'new game', or 'analyze'.", "");
  }

  function startBrowserVoiceCapture() {
    if (window.InkworkAndroidBridge && typeof window.InkworkAndroidBridge.startSpeech === "function") {
      window.InkworkAndroidBridge.startSpeech();
      setFreefallStatus("Listening (Android speech)...", "ok");
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (window.BoardAssistDesktop && typeof window.BoardAssistDesktop.sendFreefall === "function") {
        window.BoardAssistDesktop.sendFreefall({ action: "listen_voice" });
        setFreefallStatus("Triggered Desktop microphone listener...", "ok");
        return;
      }
      setFreefallStatus("Browser SpeechRecognition unavailable; type your command or use Android/Desktop mic.", "err");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setFreefallStatus("Listening for voice command...", "");
    rec.onresult = (ev) => {
      const text = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || "";
      if ($("#ff-command")) $("#ff-command").value = text;
      runFreefallCommand(text);
    };
    rec.onerror = (ev) => setFreefallStatus("Voice error: " + (ev.error || "failed"), "err");
    rec.start();
  }

  window.BoardAssistFreefall = {
    receiveSpeech(text) {
      const t = String(text || "").trim();
      if (!t) return;
      if ($("#ff-command")) $("#ff-command").value = t;
      return runFreefallCommand(t);
    },
    runCommand(text) {
      return runFreefallCommand(text);
    }
  };

  // ---------------------------------------------------------------------------
  // Training / downloads / header / tabs
  // ---------------------------------------------------------------------------
  function renderHeader() {
    const disp = getDisplayLive();
    const state = disp.state;
    const quota = effectiveQuota(state);
    const gen = store.profile.generation || (state.engine && state.engine.generation) || 1;
    const r = repoBase();
    const engPill = $("#pill-engine");
    if (engPill) engPill.textContent = "Gen " + gen + " \u00b7 Self Engine";
    const qPill = $("#pill-quota");
    if (qPill) {
      qPill.textContent = quota.remaining + " / " + quota.daily_limit + " games left";
      qPill.className = "pill " + (quota.remaining === 0 ? "red" : "gold");
    }
    const gPill = $("#pill-github");
    if (gPill) gPill.textContent = r.owner && r.repo ? r.owner + "/" + r.repo : "GitHub unconfigured";
    const sPill = $("#pill-source");
    if (sPill) {
      let label = "Bundled snapshot", cls = "pill gold";
      if (disp.source === "demo") { label = "Local demo"; cls = "pill gold"; }
      else if (disp.source === "scanner") { label = "Desktop scanner"; cls = "pill green"; }
      else if (store.source === "github") { label = "GitHub synced"; cls = "pill green"; }
      else if (store.remoteLoaded || store.source === "site") { label = "Live data"; cls = "pill green"; }
      sPill.className = cls;
      sPill.innerHTML = '<span class="dot pulse"></span>' + esc(label);
    }
  }

  function renderNotice() {
    const el = $("#global-notice");
    if (!el) return;
    if (location.protocol === "file:") {
      el.className = "notice warn";
      el.innerHTML = "<span>&#9888;</span><div><strong>Offline snapshot mode:</strong> open through GitHub Pages or the desktop app dashboard for live GitHub state sync.</div>";
      return;
    }
    if (store.remoteError && store.source === "bundled") {
      el.className = "notice warn";
      el.innerHTML = "<span>&#9888;</span><div>Could not load live JSON (" + esc(store.remoteError) + "). Showing the bundled snapshot.</div>";
      return;
    }
    el.className = "notice hidden";
    el.innerHTML = "";
  }

  function renderTraining() {
    const p = store.profile;
    const t = store.training || DEFAULT_TRAINING;
    const metrics = p.metrics || {};
    const historyList = (Array.isArray(t.history) && t.history.length ? t.history : (metrics.history || []));
    const gen = p.generation || metrics.generation || 1;
    $("#train-gen").textContent = gen;
    $("#train-engine-ver").textContent = (p.engine || "Aurelia Self Engine") + " " + (p.engine_version || Engine.VERSION);
    const totalGames = Math.max(Number(metrics.selfplay_games) || 0, Number(t.total_selfplay_games) || 0);
    $("#train-games").textContent = totalGames.toLocaleString();
    $("#train-sessions").textContent = (Number(t.sessions) || historyList.length || 0) + " training session" + ((Number(t.sessions) || historyList.length) === 1 ? "" : "s");
    const tactical = Number(metrics.tactical_score) || 0;
    $("#train-tactical").textContent = (tactical <= 1 && tactical > 0 ? Math.round(tactical * 100) : Math.round(tactical)) + "%";
    const fitness = Number(metrics.fitness) || 0;
    $("#train-fitness").textContent = fitness.toFixed(3);
    $("#train-best").textContent = "Best generation " + (t.best_generation || gen) + (t.best_fitness ? " \u00b7 " + Number(t.best_fitness).toFixed(3) : "");
    $("#train-last-run").textContent = t.last_trained_at ? "Last run " + fmtWhen(t.last_trained_at) : "Never trained";

    const weights = p.weights || {};
    $("#train-weights").innerHTML = Object.keys(Engine.DEFAULT_WEIGHTS).map((k) => {
      const v = Number(weights[k]);
      const val = isFinite(v) ? v : 1;
      const pct = Math.max(2, Math.min(100, (val / 2.5) * 100));
      return '<div class="bar-row"><span class="bar-label">' + esc(k.replace(/_/g, " ")) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div><span class="bar-val">' + val.toFixed(2) + "</span></div>";
    }).join("");

    const st = p.style || {};
    const acc = Number(st.human_accuracy) || 0;
    const slip = Number(st.human_slip_rate) || 0;
    const maxDrop = Number(st.max_inaccuracy_pawns) || 0;
    const thinkMin = Number(st.think_min_ms) || 0;
    const thinkMax = Number(st.think_max_ms) || 0;
    $("#train-style").innerHTML =
      '<div class="bar-row"><span class="bar-label">Human accuracy</span><div class="bar-track"><div class="bar-fill gold" style="width:' + Math.max(2, Math.min(100, acc)) + '%"></div></div><span class="bar-val">' + acc.toFixed(1) + "%</span></div>" +
      '<div class="bar-row"><span class="bar-label">Slip rate</span><div class="bar-track"><div class="bar-fill gold" style="width:' + Math.max(2, Math.min(100, slip * 100)) + '%"></div></div><span class="bar-val">' + Math.round(slip * 100) + "%</span></div>" +
      '<div class="bar-row"><span class="bar-label">Max inaccuracy</span><div class="bar-track"><div class="bar-fill gold" style="width:' + Math.max(2, Math.min(100, (maxDrop / 2) * 100)) + '%"></div></div><span class="bar-val">' + maxDrop.toFixed(2) + "p</span></div>" +
      '<dl class="kv mt-12"><dt>Think delay</dt><dd>' + thinkMin + " \u2013 " + thinkMax + " ms</dd><dt>Book temperature</dt><dd>" + (Number(st.book_temperature) || 1).toFixed(2) + "</dd><dt>Profile version</dt><dd>" + (p.version || 1) + " \u00b7 updated " + esc(fmtWhen(p.updated_at || p.created_at)) + "</dd></dl>";

    const openings = Array.isArray(p.openings) ? p.openings : [];
    $("#train-openings-count").textContent = openings.length + " line" + (openings.length === 1 ? "" : "s");
    const maxWeight = openings.reduce((mx, o) => Math.max(mx, Number(typeof o === "object" ? o.weight : 20) || 1), 1);
    const sorted = openings.map((o, i) => ({ line: typeof o === "string" ? o : o.line, weight: typeof o === "object" ? Number(o.weight) || 1 : 20, idx: i })).sort((a, b) => b.weight - a.weight);
    $("#train-openings").innerHTML = sorted.length ? sorted.map((o) => {
      const pct = Math.max(3, (o.weight / maxWeight) * 100);
      return '<div class="bar-row" style="grid-template-columns: minmax(0, 1fr) 88px 46px; margin-bottom: 8px;"><span class="bar-label mono" style="font-size: 11.5px;" title="' + esc(o.line) + '">' + esc(o.line) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + pct.toFixed(1) + '%"></div></div><span class="bar-val">w' + o.weight.toFixed(0) + "</span></div>";
    }).join("") : '<div class="empty-state">No opening lines in the profile.</div>';

    const rows = historyList.slice().reverse().slice(0, 14);
    const body = $("#train-history-body");
    if (!rows.length) body.innerHTML = '<tr><td colspan="6" class="muted">No training runs yet. Dispatch a run or let the schedule train.</td></tr>';
    else body.innerHTML = rows.map((h) => {
      const rGen = h.generation || h.gen || "\u2014";
      const rWhen = fmtWhen(h.at || h.finished_at || h.timestamp || h.date);
      const rGames = h.games || h.selfplay_games || "\u2014";
      const rTac = h.tactical_score !== undefined ? (Number(h.tactical_score) <= 1 && Number(h.tactical_score) > 0 ? Math.round(Number(h.tactical_score) * 100) : Math.round(Number(h.tactical_score))) + "%" : "\u2014";
      const rFit = h.fitness !== undefined ? Number(h.fitness).toFixed(3) : "\u2014";
      const accepted = h.accepted === undefined ? "\u2014" : (h.accepted ? "Yes" : "No");
      return "<tr><td>" + esc(rGen) + "</td><td>" + esc(rWhen) + "</td><td>" + esc(rGames) + "</td><td>" + esc(rTac) + "</td><td>" + esc(rFit) + "</td><td>" + esc(accepted) + "</td></tr>";
    }).join("");
  }

  function renderDownloads() {
    const quota = effectiveQuota(store.state);
    renderQuotaDots($("#downloads-quota-dots"), quota, store.state, quota.played + 1);
    const sizeEl = $("#apk-size");
    if (sizeEl && !sizeEl.dataset.checked && location.protocol !== "file:") {
      sizeEl.dataset.checked = "1";
      fetch("downloads/UniversalBoardAssist.apk", { method: "HEAD", cache: "no-store" }).then((res) => {
        const len = Number(res.headers.get("content-length") || 0);
        if (res.ok && len > 0) sizeEl.textContent = (len / (1024 * 1024)).toFixed(1) + " MB \u00b7 signed";
        else if (res.ok) sizeEl.textContent = "signed APK";
        else sizeEl.textContent = "APK file not found";
      }).catch(() => { sizeEl.textContent = "bundled APK"; });
    }
  }

  function renderAll() {
    if (engineClient) engineClient.setProfile(store.profile);
    renderNotice();
    renderHeader();
    renderLive();
    renderTraining();
    renderDownloads();
    renderGitHubInputs();
  }

  function renderGitHubInputs() {
    const o = $("#gh-owner"), r = $("#gh-repo"), b = $("#gh-branch"), t = $("#gh-token");
    if (o) o.value = settings.owner;
    if (r) r.value = settings.repo;
    if (b) b.value = settings.branch;
    if (t) t.value = getToken();
    const fp = $("#ff-provider"), fm = $("#ff-model"), fd = $("#ff-dry-run");
    if (fp) fp.value = settings.ffProvider || "local";
    if (fm) fm.value = settings.ffModel || "auto";
    if (fd) fd.checked = !!settings.ffDryRun;
    updateGitHubLinks();
  }

  function switchTab(name) {
    $$(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === name;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    $$(".view").forEach((view) => view.classList.toggle("active", view.dataset.view === name));
    try { history.replaceState(null, "", "#" + name); } catch (_e) {}
  }

  function toast(message, kind) {
    const wrap = $("#toast-wrap");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast" + (kind ? " " + kind : "");
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
  }

  async function copyText(text, okMessage) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
      }
      toast(okMessage || "Copied to clipboard.", "ok");
      return true;
    } catch (_err) {
      toast("Copy failed \u2014 select and copy manually.", "err");
      return false;
    }
  }

  function requireGhForDispatch() {
    const r = repoBase();
    if (!r.owner || !r.repo) { setGhStatus("Enter GitHub owner and repository first.", "err"); toast("GitHub owner/repo missing.", "err"); return false; }
    if (!getToken()) { setGhStatus("Enter a fine-grained GitHub PAT (session only) first.", "err"); toast("GitHub token missing.", "err"); return false; }
    return true;
  }

  async function handleDispatch(workflow, inputs, label) {
    if (!requireGhForDispatch()) return;
    setGhStatus("Dispatching " + workflow + "...", "");
    try {
      const msg = await dispatchWorkflow(workflow, inputs);
      setGhStatus(msg + " Track it in Actions.", "ok");
      toast(label + " dispatched.", "ok");
    } catch (err) {
      setGhStatus(String(err && err.message ? err.message : err), "err");
      toast(label + " failed: " + String(err && err.message ? err.message : err), "err");
    }
  }

  function bindEvents() {
    $$(".tab-btn").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

    $("#btn-live-refresh").addEventListener("click", async () => {
      demo.state = null; demo.completed = false; demo.active = false;
      const ok = await loadSiteData({ silent: true, force: true });
      if (!ok && location.protocol === "file:") applyDataBundle(bundledData(), "bundled");
      renderAll();
      toast(ok ? "Live data refreshed." : "Showing bundled snapshot.", ok ? "ok" : "");
    });
    $("#btn-demo-match").addEventListener("click", () => startDemo(false));
    $("#btn-demo-day").addEventListener("click", () => startDemo(true));
    $("#btn-demo-stop").addEventListener("click", stopDemo);

    $("#btn-play-flip").addEventListener("click", () => {
      play.orientation = play.orientation === "white" ? "black" : "white";
      if (playBoard) playBoard.setOrientation(play.orientation);
      if (play.lastArrows.length) playBoard.setArrows(play.lastArrows);
    });
    $("#btn-play-new").addEventListener("click", () => {
      if ($("#play-mode").value !== "play") $("#play-mode").value = "play";
      play.mode = "play";
      newPlayGame("play");
    });
    $("#btn-play-undo").addEventListener("click", undoPlay);
    $("#btn-play-reset").addEventListener("click", () => newPlayGame(play.mode === "play" ? "play" : "analyze"));
    $("#btn-play-copy-fen").addEventListener("click", () => copyText(play.game.fen(), "FEN copied."));
    $("#btn-analyze").addEventListener("click", () => analyzePlay(true));
    $("#btn-load-fen").addEventListener("click", () => { if (loadPlayFen($("#play-fen-input").value)) $("#play-fen-input").value = ""; });
    $("#play-fen-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (loadPlayFen($("#play-fen-input").value)) $("#play-fen-input").value = ""; } });
    $("#btn-copy-current-fen").addEventListener("click", () => { $("#play-fen-input").value = play.game.fen(); copyText(play.game.fen(), "Current FEN copied."); });
    $("#play-mode").addEventListener("change", (e) => {
      play.mode = e.target.value === "play" ? "play" : "analyze";
      if (play.mode === "play") newPlayGame("play");
      else {
        play.requestId++; play.thinking = false; clearPlayAnalysis(); syncPlayBoard();
        setPlayStatus("Analysis mode \u2014 move either side freely.", "");
        if ($("#play-auto-analyze").checked) analyzePlay(false);
      }
    });
    $("#play-side").addEventListener("change", () => { if (play.mode === "play") newPlayGame("play"); });
    ["play-style", "play-lines-count", "play-max-depth"].forEach((id) => {
      const el = $("#" + id);
      if (el) el.addEventListener("change", () => { if (play.mode === "analyze" && $("#play-auto-analyze").checked && !play.thinking) analyzePlay(true); });
    });
    $("#play-show-arrows").addEventListener("change", () => drawPlayArrows(play.lastResult));
    $("#play-auto-analyze").addEventListener("change", (e) => { if (e.target.checked && play.mode === "analyze" && !play.thinking) analyzePlay(true); });

    // Freefall controls
    $("#btn-ff-run").addEventListener("click", () => runFreefallCommand($("#ff-command").value));
    $("#ff-command").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runFreefallCommand($("#ff-command").value); } });
    $("#btn-ff-voice").addEventListener("click", startBrowserVoiceCapture);
    $$("#ff-quick-chips [data-ff-cmd]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const cmd = chip.getAttribute("data-ff-cmd") || "";
        if ($("#ff-command")) $("#ff-command").value = cmd;
        runFreefallCommand(cmd);
      });
    });
    ["ff-provider", "ff-model", "ff-dry-run"].forEach((id) => {
      const el = $("#" + id);
      if (!el) return;
      el.addEventListener("change", () => {
        settings.ffProvider = $("#ff-provider").value;
        settings.ffModel = $("#ff-model").value.trim() || "auto";
        settings.ffDryRun = !!$("#ff-dry-run").checked;
        saveSettings();
      });
    });

    // GitHub controls
    ["gh-owner", "gh-repo", "gh-branch"].forEach((id) => {
      $("#" + id).addEventListener("change", () => {
        settings.owner = $("#gh-owner").value.trim();
        settings.repo = $("#gh-repo").value.trim();
        settings.branch = $("#gh-branch").value.trim() || "main";
        saveSettings();
        updateGitHubLinks();
      });
    });
    $("#gh-token").addEventListener("input", (e) => {
      setToken(e.target.value.trim());
      const badge = $("#gh-badge");
      if (badge) {
        badge.className = "badge " + (getToken() ? "green" : "");
        badge.innerHTML = '<span class="dot"></span>' + (getToken() ? "Token in session" : "Session only");
      }
    });
    $("#btn-save-gh").addEventListener("click", () => {
      settings.owner = $("#gh-owner").value.trim();
      settings.repo = $("#gh-repo").value.trim();
      settings.branch = $("#gh-branch").value.trim() || "main";
      saveSettings();
      updateGitHubLinks();
      renderHeader();
      setGhStatus("Saved owner/repo/branch for " + (settings.owner || "?") + "/" + (settings.repo || "?") + ".", "ok");
      toast("GitHub settings saved.", "ok");
    });
    $("#btn-sync-gh").addEventListener("click", syncFromGitHub);
    $("#btn-dispatch-play").addEventListener("click", () => {
      const games = Math.max(1, Math.min(5, Number($("#input-play-games").value) || 5));
      handleDispatch(CONFIG.WORKFLOW_PLAY || "play-assist.yml", { games: String(games) }, "Play matches");
    });
    $("#btn-dispatch-train").addEventListener("click", () => {
      const games = Math.max(2, Math.min(40, Number($("#input-train-games").value) || 8));
      handleDispatch(CONFIG.WORKFLOW_TRAIN || "train-assist.yml", { games: String(games) }, "Training run");
    });
    $("#btn-dispatch-deploy").addEventListener("click", () => handleDispatch(CONFIG.WORKFLOW_DEPLOY || "pages.yml", {}, "Deploy Pages"));

    $("#btn-train-from-tab").addEventListener("click", () => {
      switchTab("cloud");
      const el = $("#input-train-games");
      if (el) el.focus();
      toast("Use Dispatch train-assist in GitHub & Freefall controls.", "");
    });
    $("#btn-training-refresh").addEventListener("click", async () => {
      const ok = await loadSiteData({ silent: true, force: true });
      renderAll();
      toast(ok ? "Training data reloaded." : "Showing bundled training data.", ok ? "ok" : "");
    });
    const emergencyBtn = $("#btn-emergency-off");
    if (emergencyBtn) emergencyBtn.addEventListener("click", () => window.BoardAssistEmergencyOff());

    const hash = (location.hash || "").replace(/^#/, "");
    if (hash && $('.view[data-view="' + hash + '"]')) switchTab(hash);
  }

  window.BoardAssistEmergencyOff = function () {
    stopDemo();
    play.requestId++;
    play.thinking = false;
    if (engineClient && engineClient.worker) {
      try { engineClient.worker.terminate(); } catch (_e) {}
      engineClient.worker = null;
    }
    try { window.InkworkAndroidBridge?.stopLiveSpeech?.(); } catch (_e) {}
    try { window.InkworkAndroidBridge?.stopSpeaking?.(); } catch (_e) {}
    if (window.BoardAssistDesktop && typeof window.BoardAssistDesktop.sendFreefall === "function") {
      try { window.BoardAssistDesktop.sendFreefall({ command: "stop" }); } catch (_e) {}
    }
    setFreefallStatus("Emergency power off activated.", "err");
    try { window.InkworkAndroidBridge?.powerOff?.(); } catch (_e) {}
  };

  window.BoardAssistDesktop = {
    pushStatus(payload) {
      if (!payload || typeof payload !== "object") return;
      scanner.attached = true;
      scanner.payload = Object.assign({ updated_at: nowIso() }, payload);
      scanner.lastAt = Date.now();
      renderLive();
    },
    async sendFreefall(payload) {
      const res = await fetch("/api/freefall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload || {})
      });
      const data = await res.json();
      setFreefallStatus(data.message || (data.ok ? "Executed." : "Failed."), data.ok ? "ok" : "err");
      return data;
    },
    openTab(name) { switchTab(name); },
    refresh() { loadSiteData({ force: true }); },
    getState() { return clone(store.state); },
    engineInfo() { return { name: Engine.ENGINE_NAME, version: Engine.VERSION, profileGeneration: store.profile.generation || 1 }; }
  };

  async function init() {
    settings = loadSettings();
    applyDataBundle(bundledData(), "bundled");

    try {
      liveBoard = new BoardView($("#live-board"), { interactive: false, orientation: "white", showCoords: true });
      liveBoard.onOrientationChange = () => { if (lastLiveArrows.length) liveBoard.setArrows(lastLiveArrows); };
    } catch (err) {
      console.error("Live board init failed", err);
    }
    initPlay();
    if (Engine) engineClient = new EngineClient();
    if (engineClient) engineClient.setProfile(store.profile);

    bindEvents();
    renderAll();

    if (location.protocol !== "file:") {
      const ok = await loadSiteData({ silent: true });
      if (ok) renderAll();
      else renderNotice();
    }

    setInterval(() => { if (scanner.attached) renderScannerPanel(); }, 5000);
    setInterval(() => { if (document.visibilityState === "visible") refreshStateOnly(); }, 9000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && !demo.active) refreshStateOnly();
    });
    const params = new URLSearchParams(location.search || "");
    if (params.get("demo") === "1") setTimeout(() => startDemo(params.get("full") === "1"), 500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
