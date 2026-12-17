import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'chess', 'pretrained-brain.json');
const GAMES_PER_RUN = Number(process.env.TRAIN_GAMES || 250);

const ctx = { window: {}, self: {}, console };
ctx.window = ctx;
ctx.self = ctx;
vm.createContext(ctx);

for (const rel of ['chess/chess.js', 'chess/bots.js', 'chess/brain.js']) {
  const code = await fs.readFile(path.join(ROOT, rel), 'utf8');
  vm.runInContext(code, ctx);
}

let existing = null;
try {
  existing = JSON.parse(await fs.readFile(OUT_FILE, 'utf8'));
} catch {}

const brain = new ctx.ChessBrain(existing);
const allBots = ctx.ChessBots.BOTS;
const proBots = allBots.filter(b =>
  ['magnus', 'hikaru', 'garry', 'fabiano', 'beth', 'aron', 'danya', 'francis'].includes(b.id) ||
  b.category === 'icons' ||
  (b.category === 'coaches' && b.elo >= 2200)
);
const brainBot = ctx.ChessBots.BOT_MAP.brain;
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const startGames = brain.gamesTrained;
const t0 = Date.now();

for (let gIdx = 0; gIdx < GAMES_PER_RUN; gIdx++) {
  const r = Math.random();
  const white = r < 0.45 ? brainBot : pick(proBots);
  const black = r >= 0.45 && r < 0.85 ? brainBot : pick(proBots);
  const chess = new ctx.__CC_Chess();
  const trajectory = [];
  let evalCp = 0;

  while (!chess.isGameOver() && trajectory.length < 130) {
    const turn = chess.turn();
    const bot = turn === 'w' ? white : black;
    const move = brain.chooseBotMove(chess, bot, 'arena', 6);
    if (!move) break;

    const info = brain.extractFeatures(chess);
    const fen4 = chess.fen().split(' ').slice(0, 4).join(' ');
    trajectory.push({
      fen: chess.fen(),
      fen4,
      turn,
      moveSan: move.san,
      feats: info.feats,
      posVec: info.posVec
    });

    chess.move(move);
    const ev = brain.evaluateFast(chess, true);
    evalCp = chess.turn() === 'w' ? ev : -ev;
  }

  let resultWhite = 0;
  if (chess.isCheckmate()) {
    resultWhite = chess.turn() === 'w' ? -1 : 1;
  } else if (!chess.isDraw()) {
    resultWhite = evalCp > 180 ? 1 : evalCp < -180 ? -1 : 0;
  }

  brain.learnFromGame(trajectory, resultWhite, white, black);
}

const out = brain.toJSON();
await fs.writeFile(OUT_FILE, JSON.stringify(out));
console.log(
  `Trained +${brain.gamesTrained - startGames} games (total ${brain.gamesTrained}, Gen ${brain.generation}, Elo ${Math.round(brain.elo)}, book ${Object.keys(brain.openingBook).length}) in ${((Date.now() - t0) / 1000).toFixed(1)}s`
);
