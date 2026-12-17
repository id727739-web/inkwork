/*
 * Node.js verification for the browser/worker Aurelia Self Engine (site/js/engine.js).
 * Run: node cloud/test_engine.cjs
 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const Engine = require(path.join(ROOT, "assist", "js", "engine.js"));
const profile = JSON.parse(
  fs.readFileSync(path.join(ROOT, "assist", "data", "engine_profile.json"), "utf8")
);

const START = Engine.START_FEN;
const KIWIPETE = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
const SCHOLAR = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
const BACK_RANK = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
const HANGING_QUEEN = "6k1/5ppp/8/3q4/4P3/8/5PPP/R2Q2K1 w - - 0 1";
const OUT_OF_BOOK = "r1bq1rk1/2p1bppp/p1np1n2/1p2p3/4P3/1BP2N1P/PP1P1PP1/RNBQR1K1 b - - 0 9";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function legalUcis(fen) {
  return new Engine.Position(fen).legalMoves().map((mv) => Engine.moveToUci(mv));
}

function assertLegal(fen, uci, label) {
  const legal = legalUcis(fen);
  assert.ok(
    legal.includes(uci),
    `${label}: ${uci} is not legal in ${fen} (legal: ${legal.join(" ")})`
  );
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test("identity and perft", () => {
  assert.equal(Engine.ENGINE_NAME, "Aurelia Self Engine");
  assert.ok(Engine.VERSION);
  assert.equal(Engine.perft(START, 1), 20);
  assert.equal(Engine.perft(START, 2), 400);
  assert.equal(Engine.perft(KIWIPETE, 1), 48);
  assert.equal(Engine.perft(KIWIPETE, 2), 2039);
});

test("profile normalisation keeps weights bounded and book populated", () => {
  assert.ok(Array.isArray(profile.openings) && profile.openings.length >= 10);
  const normalized = Engine.normaliseProfile(profile);
  assert.ok(normalized.openings.length === profile.openings.length);
  const weird = Engine.normaliseProfile({ weights: { material: 99, mobility: -5 }, style: { human_accuracy: 80 } });
  assert.ok(weird.weights.material <= 2.5 && weird.weights.material > 0);
  assert.ok(weird.weights.mobility >= 0.25);
  assert.ok(weird.openings.length > 0, "missing book falls back to default openings");
  assert.equal(weird.style.human_accuracy, 80);
});

test("opening book move from the start position", () => {
  const res = Engine.chooseMove(START, {
    style: "Human",
    profile,
    maxDepth: 2,
    movetimeMs: 600,
    rng: mulberry32(1)
  });
  assert.ok(res && res.move, "engine returned a move");
  assert.equal(res.reason, "book");
  assert.equal(res.book, true);
  assert.ok(["e2e4", "d2d4", "c2c4", "g1f3"].includes(res.move), `unexpected book move ${res.move}`);
  assertLegal(START, res.move, "book");
  assert.equal(res.lines[0].moves[0], res.move);
});

test("tactical: scholar mate in one", () => {
  const res = Engine.chooseMove(SCHOLAR, {
    style: "Max",
    profile,
    maxDepth: 2,
    movetimeMs: 1500,
    useBook: false,
    rng: mulberry32(2)
  });
  assert.ok(res, "expected a result");
  assert.equal(res.move, "h5f7");
  assert.equal(res.bestEvaluation, "M1");
  assertLegal(SCHOLAR, res.move, "scholar");
});

test("tactical: back rank mate in one", () => {
  const res = Engine.chooseMove(BACK_RANK, {
    style: "Max",
    profile,
    maxDepth: 2,
    movetimeMs: 1000,
    useBook: false,
    rng: mulberry32(3)
  });
  assert.ok(res);
  assert.equal(res.move, "a1a8");
  assert.equal(res.bestEvaluation, "M1");
});

test("tactical: captures the hanging queen", () => {
  const res = Engine.chooseMove(HANGING_QUEEN, {
    style: "Max",
    profile,
    maxDepth: 2,
    movetimeMs: 1000,
    useBook: false,
    rng: mulberry32(4)
  });
  assert.ok(res);
  assert.ok(["e4d5", "d1d5"].includes(res.move), `expected queen capture, got ${res.move}`);
  assertLegal(HANGING_QUEEN, res.move, "hanging queen");
});

test("out-of-book Human/Strong/Max choose legal moves and expose top line", () => {
  for (const style of ["Human", "Strong", "Max"]) {
    const res = Engine.chooseMove(OUT_OF_BOOK, {
      style,
      profile,
      maxDepth: 2,
      movetimeMs: 500,
      useBook: false,
      rng: mulberry32(5)
    });
    assert.ok(res && res.move, `${style} returned a move`);
    assertLegal(OUT_OF_BOOK, res.move, style);
    assert.ok(Array.isArray(res.lines) && res.lines.length >= 1, `${style} lines`);
    assert.equal(res.lines[0].moves[0], res.move, `${style}: chosen move must be the first line`);
    assert.equal(res.style, style);
    assert.ok(["engine", "human-inaccuracy", "strong-inaccuracy"].includes(res.reason), `${style} reason ${res.reason}`);
  }
});

test("forced-loss chooses the weakest line legally", () => {
  const res = Engine.chooseMove(OUT_OF_BOOK, {
    style: "Human",
    profile,
    maxDepth: 2,
    movetimeMs: 500,
    useBook: false,
    forcedLoss: true,
    rng: mulberry32(6)
  });
  assert.ok(res && res.move);
  assert.equal(res.forcedLoss, true);
  assert.equal(res.reason, "forced-loss");
  assertLegal(OUT_OF_BOOK, res.move, "forced-loss");
  assert.equal(res.lines[0].moves[0], res.move);
});

test("analyze returns MultiPV lines and book candidates", () => {
  const res = Engine.analyze(START, { style: "Strong", profile, maxDepth: 2, movetimeMs: 800, multiPv: 3 });
  assert.ok(res);
  assert.equal(typeof res.depth, "number");
  assert.ok(Array.isArray(res.lines) && res.lines.length === 3, `got ${res.lines && res.lines.length} lines`);
  const firsts = new Set(res.lines.map((l) => l.moves[0]));
  assert.equal(firsts.size, 3, "MultiPV first moves must be distinct");
  for (const mv of firsts) assertLegal(START, mv, "multipv");
  assert.ok(Array.isArray(res.bookCandidates) && res.bookCandidates.length >= 2);
});

test("game over positions return null", () => {
  const mate = "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1";
  assert.equal(Engine.chooseMove(mate, { style: "Max", profile, maxDepth: 1, movetimeMs: 200 }), null);
  assert.equal(Engine.analyze(mate, { style: "Max", profile, maxDepth: 1, movetimeMs: 200 }), null);
});

test("assist engine sources contain no Stockfish/Lichess/cloud-eval or Chess.com login code", () => {
  const files = ["assist/js/engine.js", "assist/js/engine-worker.js", "assist/js/app.js", "assist/index.html"];
  for (const rel of files) {
    let text = fs.readFileSync(path.join(ROOT, rel), "utf8");
    text = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
    const lowered = text.toLowerCase();
    assert.ok(!lowered.includes("stockfish"), `${rel} still references Stockfish in code`);
    assert.ok(!lowered.includes("lichess.org"), `${rel} still references lichess.org in code`);
    assert.ok(!lowered.includes("cloud-eval") && !lowered.includes("cloud eval"), `${rel} references cloud eval`);
    assert.ok(!lowered.includes("api.chess.com") && !lowered.includes("chesscom_username"), `${rel} still references Chess.com login`);
  }
});

let failed = 0;
for (const t of tests) {
  try {
    t.fn();
    console.log(`ok - ${t.name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL - ${t.name}`);
    console.error(err && err.stack ? err.stack : err);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} JS engine tests passed`);
process.exit(failed ? 1 : 0);
