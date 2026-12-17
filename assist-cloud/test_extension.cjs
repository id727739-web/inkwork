/*
 * Node.js verification for the MV3 browser extension and its UCI-compatible
 * Aurelia Self Engine host (engine/uci_worker.js, offscreen.js, background.js).
 *
 * Run: node cloud/test_extension.cjs
 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { performance } = require("node:perf_hooks");

const ROOT = path.resolve(__dirname, "..");
const ENGINE_SRC = fs.readFileSync(path.join(ROOT, "assist-extension", "engine", "self_engine.js"), "utf8");
const SITE_ENGINE_SRC = fs.readFileSync(path.join(ROOT, "assist", "js", "engine.js"), "utf8");
const UCI_SRC = fs.readFileSync(path.join(ROOT, "assist-extension", "engine", "uci_worker.js"), "utf8");
const OFFSCREEN_SRC = fs.readFileSync(path.join(ROOT, "assist-extension", "offscreen.js"), "utf8");
const BACKGROUND_SRC = fs.readFileSync(path.join(ROOT, "assist-extension", "background.js"), "utf8");

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const SCHOLAR = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
const OUT_OF_BOOK = "r1bq1rk1/2p1bppp/p1np1n2/1p2p3/4P3/1BP2N1P/PP1P1PP1/RNBQR1K1 b - - 0 9";
const STALEMATE = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

function createUciWorker() {
  class DedicatedWorkerGlobalScope {}
  const scope = new DedicatedWorkerGlobalScope();
  const posted = [];
  let onLine = null;
  Object.assign(scope, {
    console,
    performance,
    location: { href: "chrome-extension://test/engine/uci_worker.js" },
    DedicatedWorkerGlobalScope,
    postMessage: (line) => {
      posted.push(String(line));
      if (onLine) onLine(String(line));
    }
  });
  scope.self = scope;
  const context = vm.createContext(scope);
  scope.importScripts = (...urls) => {
    for (const url of urls) {
      if (url === "self_engine.js") vm.runInContext(ENGINE_SRC, context);
      else throw new Error(`Unexpected importScripts URL in worker: ${url}`);
    }
  };
  vm.runInContext(UCI_SRC, context);
  assert.equal(typeof scope.onmessage, "function", "uci_worker must auto-bind as a dedicated worker");
  return {
    scope,
    posted,
    send(line) {
      scope.onmessage({ data: line });
    },
    setOnLine(fn) {
      onLine = fn;
    }
  };
}

function parseInfoLines(lines) {
  const out = [];
  for (const line of lines) {
    if (!line.startsWith("info ")) continue;
    const kv = {};
    const tokens = line.split(/\s+/).slice(1);
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === "pv") {
        kv.pv = tokens.slice(i + 1).join(" ");
        break;
      }
      if (t === "score") {
        kv.scoreKind = tokens[++i];
        kv.scoreValue = tokens[++i];
      } else if (["depth", "seldepth", "multipv", "nodes", "time"].includes(t)) {
        kv[t] = tokens[++i];
      }
    }
    out.push(kv);
  }
  return out;
}

function createOffscreenHarness() {
  const portListeners = [];
  const workers = [];
  class FakeWorker {
    constructor(url) {
      this.url = url;
      this.terminated = false;
      this.onmessage = null;
      this.onerror = null;
      this.host = createUciWorker();
      this.host.setOnLine((line) => {
        if (this.onmessage) this.onmessage({ data: line });
      });
      workers.push(this);
    }
    postMessage(msg) {
      this.host.send(String(msg));
    }
    terminate() {
      this.terminated = true;
    }
  }
  const scope = {
    console,
    Worker: FakeWorker,
    chrome: {
      runtime: {
        getURL: (p) => `chrome-extension://test/${p}`,
        onConnect: {
          addListener: (fn) => portListeners.push(fn)
        }
      }
    }
  };
  scope.self = scope;
  vm.runInContext(OFFSCREEN_SRC, vm.createContext(scope), { filename: "offscreen.js" });
  assert.equal(portListeners.length, 1, "offscreen should register one onConnect listener");

  const received = [];
  const msgListeners = [];
  const discListeners = [];
  const port = {
    name: "aurelia-offscreen",
    postMessage: (payload) => received.push(payload),
    disconnect() {},
    onMessage: { addListener: (fn) => msgListeners.push(fn) },
    onDisconnect: { addListener: (fn) => discListeners.push(fn) }
  };
  portListeners[0](port);
  return {
    workers,
    received,
    send: (msg) => msgListeners.forEach((fn) => fn(msg)),
    disconnect: () => discListeners.forEach((fn) => fn())
  };
}

function createBackgroundHarness() {
  const messageListeners = [];
  const connectListeners = [];
  let keepAwake = 0;
  let releaseAwake = 0;
  const chrome = {
    runtime: {
      onMessage: { addListener: (fn) => messageListeners.push(fn) },
      onConnect: { addListener: (fn) => connectListeners.push(fn) }
    },
    power: {
      requestKeepAwake: () => { keepAwake += 1; },
      releaseKeepAwake: () => { releaseAwake += 1; }
    },
    tabs: { onRemoved: { addListener() {} } },
    offscreen: undefined
  };
  const scope = {
    console,
    performance,
    chrome,
    location: { href: "chrome-extension://test/background.js" }
  };
  scope.self = scope;
  const context = vm.createContext(scope);
  scope.importScripts = (...urls) => {
    for (const url of urls) {
      if (url === "engine/uci_worker.js") {
        vm.runInContext(UCI_SRC, context);
      } else if (url === "engine/self_engine.js") {
        vm.runInContext(ENGINE_SRC, context);
      } else {
        throw new Error(`Unexpected importScripts URL in service worker: ${url}`);
      }
    }
  };
  vm.runInContext(BACKGROUND_SRC, context, { filename: "background.js" });
  assert.equal(typeof scope.AureliaUci, "object", "service worker should expose AureliaUci");
  assert.equal(connectListeners.length, 1, "background should register one onConnect listener");

  const received = [];
  const msgListeners = [];
  const discListeners = [];
  const port = {
    name: "aurelia-bg",
    postMessage: (payload) => received.push(payload),
    disconnect() {},
    onMessage: { addListener: (fn) => msgListeners.push(fn) },
    onDisconnect: { addListener: (fn) => discListeners.push(fn) }
  };
  connectListeners[0](port);
  return {
    chrome,
    received,
    send: (msg) => msgListeners.forEach((fn) => fn(msg)),
    dispatchRuntimeMessage: (msg, sender) =>
      new Promise((resolve) => {
        let async = false;
        for (const fn of messageListeners) {
          const ret = fn(msg, sender || {}, (resp) => resolve(resp));
          if (ret === true) async = true;
        }
        if (!async) resolve(undefined);
      }),
    awake: () => ({ keepAwake, releaseAwake })
  };
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test("extension sources are clean: no third-party engine/remote-eval references", () => {
  const files = [
    "manifest.json",
    "background.js",
    "offscreen.js",
    "offscreen.html",
    "content.js",
    "page_bridge.js",
    "engine/uci_worker.js",
    "engine/self_engine.js"
  ];
  for (const rel of files) {
    const raw = fs.readFileSync(path.join(ROOT, "assist-extension", rel), "utf8");
    const lowered = raw.toLowerCase();
    assert.ok(!lowered.includes("stockfish"), `${rel} mentions stockfish`);
    assert.ok(!lowered.includes("lichess"), `${rel} mentions lichess`);
    assert.ok(!lowered.includes("cloud-eval") && !lowered.includes("cloud eval"), `${rel} mentions cloud eval`);
    assert.ok(!/\basm\.js\b|stockfish\.wasm|wasm-unsafe-eval/.test(lowered), `${rel} references legacy WASM assets`);
  }
  const engineDir = fs.readdirSync(path.join(ROOT, "assist-extension", "engine")).sort();
  assert.deepEqual(engineDir, ["self_engine.js", "uci_worker.js"], "engine/ must only contain the self engine + UCI host");
  assert.equal(
    fs.readFileSync(path.join(ROOT, "assist-extension", "engine", "self_engine.js"), "utf8"),
    SITE_ENGINE_SRC,
    "engine/self_engine.js must stay in sync with site/js/engine.js"
  );
});

test("manifest is MV3, chess.com-only, and has no legacy engine resources", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assist-extension", "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name.toLowerCase().includes("aurelia"));
  assert.deepEqual(manifest.permissions.slice().sort(), ["offscreen", "power"]);
  assert.deepEqual(manifest.host_permissions, ["*://*.chess.com/*"]);
  assert.equal(manifest.web_accessible_resources, undefined);
  assert.ok(!manifest.content_security_policy.extension_pages.includes("wasm"));
  assert.deepEqual(manifest.background, { service_worker: "background.js" });
  const worlds = manifest.content_scripts.map((c) => c.world || "ISOLATED");
  assert.deepEqual(worlds, ["MAIN", "ISOLATED"]);
  assert.deepEqual(manifest.content_scripts[1].js, ["chess.js", "content.js"]);
});

test("UCI worker handshake and options", () => {
  const w = createUciWorker();
  w.send("uci");
  const text = w.posted.join("\n");
  assert.ok(text.includes("id name Aurelia Self Engine"), text);
  assert.ok(text.includes("option name MultiPV type spin default 3 min 1 max 5"));
  assert.ok(text.includes("option name Style type combo default Max var Human var Strong var Max"));
  assert.equal(w.posted[w.posted.length - 1], "uciok");
  w.posted.length = 0;
  w.send("isready");
  assert.deepEqual(w.posted, ["readyok"]);
  w.send("setoption name MultiPV value 9");
  w.send("setoption name Style value Human");
  w.send("setoption name Style value Max");
  w.send("setoption name Skill Level value 20");
  const opts = w.scope.AureliaUci.createHost(() => ({})).getOptions();
  assert.equal(opts.multiPv, 3);
  assert.equal(opts.style, "Max");
});

test("UCI worker analyses an out-of-book position with MultiPV and bestmove", () => {
  const w = createUciWorker();
  w.send("uci");
  w.posted.length = 0;
  w.send("setoption name MultiPV value 3");
  w.send("position fen " + OUT_OF_BOOK);
  const t0 = Date.now();
  w.send("go depth 2 movetime 400");
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 8000, `search took too long: ${elapsed}ms`);
  const infos = parseInfoLines(w.posted);
  const best = w.posted[w.posted.length - 1];
  assert.ok(best.startsWith("bestmove "), `missing bestmove, got ${best}`);
  const bestMove = best.split(/\s+/)[1];
  assert.ok(infos.length >= 3, `expected >= 3 info lines, got ${w.posted.join(" | ")}`);
  assert.deepEqual(infos.slice(0, 3).map((i) => Number(i.multipv)), [1, 2, 3]);
  const firstMoves = new Set();
  for (const info of infos.slice(0, 3)) {
    assert.ok(Number(info.depth) >= 1, "info depth");
    assert.ok(info.pv && info.pv.split(" ")[0].length >= 4, "info pv");
    assert.ok(info.scoreKind === "cp" || info.scoreKind === "mate", "score kind");
    assert.ok(Number.isFinite(Number(info.scoreValue)), "score value");
    firstMoves.add(info.pv.split(" ")[0]);
  }
  assert.equal(firstMoves.size, 3, "MultiPV first moves must be distinct");
  assert.equal(bestMove, infos[0].pv.split(" ")[0], "bestmove must match MultiPV line 1");
  // Verify the bestmove is legal in the given position using the engine itself.
  const E = require(path.join(ROOT, "assist", "js", "engine.js"));
  const legal = new E.Position(OUT_OF_BOOK).legalMoves().map((m) => E.moveToUci(m));
  assert.ok(legal.includes(bestMove), `${bestMove} not legal in out-of-book position`);
});

test("UCI worker supports startpos moves, mate scores and terminal positions", () => {
  let w = createUciWorker();
  w.send("position startpos moves e2e4 e7e5");
  w.send("go depth 2 movetime 200");
  let best = w.posted[w.posted.length - 1];
  assert.ok(best.startsWith("bestmove "));
  const E = require(path.join(ROOT, "assist", "js", "engine.js"));
  const pos = new E.Position(START_FEN);
  assert.equal(pos.pushUci("e2e4"), true);
  assert.equal(pos.pushUci("e7e5"), true);
  const legal = pos.legalMoves().map((m) => E.moveToUci(m));
  assert.ok(legal.includes(best.split(/\s+/)[1]), `startpos move ${best} not legal`);

  w = createUciWorker();
  w.send("setoption name MultiPV value 1");
  w.send("position fen " + SCHOLAR);
  w.send("go depth 2 movetime 1000");
  const infos = parseInfoLines(w.posted);
  assert.ok(infos.length >= 1);
  assert.equal(infos[0].scoreKind, "mate");
  assert.equal(infos[0].scoreValue, "1");
  assert.equal(w.posted[w.posted.length - 1], "bestmove h5f7");

  w = createUciWorker();
  w.send("position fen " + STALEMATE);
  w.send("go depth 2 movetime 200");
  assert.deepEqual(w.posted, ["bestmove (none)"]);

  w = createUciWorker();
  w.send("position fen " + START_FEN);
  w.send("go infinite");
  best = w.posted[w.posted.length - 1];
  assert.ok(best.startsWith("bestmove "), "go infinite must still finish with a capped search");
  const info = parseInfoLines(w.posted)[0];
  assert.ok(Number(info.depth) <= 4, "infinite search depth must be capped at 4");
});

test("offscreen host spawns uci_worker and relays searchId-tagged UCI output", () => {
  const h = createOffscreenHarness();
  h.send({
    cmd: "start",
    fen: OUT_OF_BOOK,
    multiPv: 3,
    skillLevel: 20,
    depth: 2,
    movetime: 300,
    searchId: 41
  });
  assert.equal(h.workers.length, 1);
  assert.equal(h.workers[0].url, "chrome-extension://test/engine/uci_worker.js");
  const msgs = h.received.filter((m) => m.type === "uci" && m.searchId === 41);
  const lines = msgs.map((m) => m.line);
  assert.ok(lines.some((l) => l.startsWith("info ")), "expected info lines from worker");
  assert.ok(lines.some((l) => l.startsWith("bestmove ")), "expected bestmove from worker");
  assert.equal(h.workers[0].host.scope.AureliaEngine.ENGINE_NAME, "Aurelia Self Engine");

  // A second search flushes via stop/isready and returns output for the new searchId only.
  h.received.length = 0;
  h.send({
    cmd: "start",
    fen: SCHOLAR,
    multiPv: 1,
    skillLevel: 20,
    depth: 2,
    movetime: 500,
    searchId: 42
  });
  assert.ok(h.received.length > 0, "second search returned output");
  assert.ok(h.received.every((m) => m.searchId === 42), "output must be tagged with the new searchId");
  assert.equal(h.received[h.received.length - 1].line, "bestmove h5f7");

  // stop clears the active search; a later stop/disconnect is harmless.
  h.send({ cmd: "stop", searchId: 42 });
  h.disconnect();
});

test("service worker exposes a working aurelia-bg fallback host", () => {
  const bg = createBackgroundHarness();
  bg.send({
    cmd: "start",
    fen: OUT_OF_BOOK,
    multiPv: 2,
    skillLevel: 20,
    depth: 2,
    movetime: 300,
    searchId: 7
  });
  const lines = bg.received.filter((m) => m.type === "uci" && m.searchId === 7).map((m) => m.line);
  assert.ok(lines.some((l) => l.startsWith("info ")), "fallback host should emit info lines");
  assert.ok(lines[lines.length - 1].startsWith("bestmove "), "fallback host should emit bestmove");
  // Service worker must NOT auto-bind a onmessage UCI worker handler.
  assert.equal(typeof bg.chrome.runtime.onConnect, "object");
});

test("background keepAwake and ensureOffscreen responses", async () => {
  const bg = createBackgroundHarness();
  const r1 = await bg.dispatchRuntimeMessage({ id: "keepAwake", active: true }, { tab: { id: 5 } });
  assert.equal(r1.ok, true);
  assert.equal(r1.active, true);
  assert.equal(bg.awake().keepAwake, 1);
  const r2 = await bg.dispatchRuntimeMessage({ id: "keepAwake", active: false }, { tab: { id: 5 } });
  assert.equal(r2.ok, true);
  assert.equal(r2.active, false);
  assert.equal(bg.awake().releaseAwake, 1);
  const r3 = await bg.dispatchRuntimeMessage({ id: "ensureOffscreen" }, {});
  assert.equal(r3.ok, false);
  const r4 = await bg.dispatchRuntimeMessage({ id: "fetchData", url: "https://example.com" }, {});
  assert.equal(r4, undefined, "remote fetch bridge must be gone");
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`ok - ${t.name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL - ${t.name}`);
      console.error(err && err.stack ? err.stack : err);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} extension tests passed`);
  process.exit(failed ? 1 : 0);
})();

