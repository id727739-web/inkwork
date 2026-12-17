import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildArenaGames } from './arena-games.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(root, 'dist');
const files = {
  'index.html': 'text/html; charset=utf-8',
  'styles.css': 'text/css; charset=utf-8',
  'ink.js': 'text/javascript; charset=utf-8',
  'sync.js': 'text/javascript; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'qrcode.js': 'text/javascript; charset=utf-8',
  'QRCODE-LICENSE.txt': 'text/plain; charset=utf-8',
  'sql-asm.js': 'text/javascript; charset=utf-8',
  'SQLJS-LICENSE.txt': 'text/plain; charset=utf-8',
  'Kalam-Regular.woff2': 'font/woff2',
  'Kalam-LICENSE.txt': 'text/plain; charset=utf-8',
  'chess/chess.css': 'text/css; charset=utf-8',
  'chess/chess.js': 'text/javascript; charset=utf-8',
  'chess/bots.js': 'text/javascript; charset=utf-8',
  'chess/brain.js': 'text/javascript; charset=utf-8',
  'chess/vision.js': 'text/javascript; charset=utf-8',
  'chess/trainer.js': 'text/javascript; charset=utf-8',
  'chess/features.js': 'text/javascript; charset=utf-8',
  'chess/chess-ui.js': 'text/javascript; charset=utf-8',
  'chess/online-arena.js': 'text/javascript; charset=utf-8',
  'chess/online-players.js': 'text/javascript; charset=utf-8',
  'freefall-screen.js': 'text/javascript; charset=utf-8',
  'phone-fleet-ui.js': 'text/javascript; charset=utf-8',
  'assist/icons/emblem.png': 'image/png',
  'freefall-voice.js': 'text/javascript; charset=utf-8',
  'freefall-archive.js': 'text/javascript; charset=utf-8',
  'freefall-web.js': 'text/javascript; charset=utf-8',
  'chess/pretrained-brain.json': 'application/json; charset=utf-8',
  'chess/stockfish.js': 'text/javascript; charset=utf-8',
  'chess/stockfish.wasm': 'application/wasm',
  'chess/assets/chess-emblem.jpg': 'image/jpeg',
  'chess/assets/coach-avatar.jpg': 'image/jpeg',
  'chess/assets/chess-banner.jpg': 'image/jpeg',
  'chess/assets/coach-pro.jpg': 'image/jpeg',
  'chess/assets/coach-tactician.jpg': 'image/jpeg',
  'chess/assets/coach-beginner.jpg': 'image/jpeg',
  'chess/assets/vision-ai.jpg': 'image/jpeg'
};
const assets = {};
for (const [file, type] of Object.entries(files)) {
  const binary = file.endsWith('.woff2') || file.endsWith('.wasm') || file.endsWith('.jpg') || file.endsWith('.png');
  const content = await readFile(resolve(root, file));
  assets[file] = [type, content.toString(binary ? 'base64' : 'utf8'), binary];
}
await mkdir(resolve(output, 'server'), { recursive: true });
await mkdir(resolve(output, '.openai'), { recursive: true });
try {
  const manifest = await readFile(resolve(root, '.openai/hosting.json'));
  await writeFile(resolve(output, '.openai/hosting.json'), manifest);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const worker = await readFile(resolve(root, 'worker.mjs'), 'utf8');
const arena = await readFile(resolve(root, 'arena-service.mjs'), 'utf8');
const players = await readFile(resolve(root, 'player-service.mjs'), 'utf8');
const phoneFleet = await readFile(resolve(root, 'phone-fleet-service.mjs'), 'utf8');
await writeFile(resolve(output, 'server/index.js'),
  assets['chess/chess.js'][1] + '\nconst assets = ' + JSON.stringify(assets) + ';\nconst arenaGames = ' + JSON.stringify(buildArenaGames()) + ';\n' + arena + '\n' + players + '\n' + phoneFleet + '\n' + worker);
