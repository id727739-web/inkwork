import http from 'node:http';
import os from 'node:os';
import { readFile, stat } from 'node:fs/promises';
import { extname, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const publicFiles = new Set([
  'index.html', 'app.js', 'ink.js', 'sync.js', 'qrcode.js', 'sql-asm.js', 'Kalam-Regular.woff2',
  'Kalam-LICENSE.txt', 'QRCODE-LICENSE.txt', 'SQLJS-LICENSE.txt', 'styles.css',
  'freefall-web.js', 'freefall-voice.js', 'freefall-archive.js', 'freefall-screen.js', 'phone-fleet-ui.js'
]);
const localTowerFiles = new Set(['trading-tower.js', 'trading-tower.css']);

const syncRooms = new Map();
function getLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}/`);
      }
    }
  }
  return urls;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    if (pathname === '/api/lan-info' && req.method === 'GET') {
      const addr = server.address();
      const activePort = typeof addr === 'object' && addr ? addr.port : PORT;
      const lanUrls = getLanUrls(activePort);
      sendJson(res, 200, {
        port: activePort,
        localUrl: `http://127.0.0.1:${activePort}/`,
        lanUrls,
        primaryUrl: lanUrls[0] || `http://127.0.0.1:${activePort}/`
      });
      return;
    }

    if (pathname === '/api/chess-sync') {
      const room = (reqUrl.searchParams.get('room') || 'ink-local').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'ink-local';
      if (req.method === 'GET') {
        sendJson(res, 200, syncRooms.get(room) || { room, updatedAt: 0 });
        return;
      }
      if (req.method === 'PUT') {
        const body = await readJsonBody(req);
        if (syncRooms.size >= 50 && !syncRooms.has(room)) {
          const oldestKey = syncRooms.keys().next().value;
          syncRooms.delete(oldestKey);
        }
        const entry = {
          room,
          updatedAt: Number(body.updatedAt) || Date.now(),
          fen: typeof body.fen === 'string' ? body.fen : '',
          pgn: typeof body.pgn === 'string' ? body.pgn : '',
          botId: typeof body.botId === 'string' ? body.botId : 'magnus',
          playerColor: body.playerColor === 'b' ? 'b' : 'w',
          brain: body.brain && typeof body.brain === 'object' ? body.brain : null
        };
        syncRooms.set(room, entry);
        sendJson(res, 200, { ok: true, room, updatedAt: entry.updatedAt });
        return;
      }
    }

    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safeRel = normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const segments = safeRel.replaceAll('\\', '/').split('/');
    const name = segments.join('/');
    const isLoopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const isPublic = publicFiles.has(name) || ['chess', 'assist'].includes(segments[0]);
    const isTower = isLoopback && (localTowerFiles.has(name) || segments[0] === 'kitt-tower' ||
      (segments[0] === 'kitt_trading_tower' && segments[1] === 'reports'));
    if ((!isPublic && !isTower) || segments.some(segment => segment.startsWith('.'))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const absPath = resolve(ROOT, safeRel);
    if (absPath !== ROOT && !absPath.startsWith(ROOT + sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const info = await stat(absPath);
    if (!info.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = extname(absPath).toLowerCase();
    const content = await readFile(absPath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.wasm' ? 'public, max-age=3600' : 'no-cache'
    });
    res.end(content);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'EISDIR')) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(500);
    res.end('Server error');
  }
});

server.listen(PORT, HOST, () => {
  const addr = server.address();
  const activePort = typeof addr === 'object' && addr ? addr.port : PORT;
  const lan = getLanUrls(activePort);
  console.log(`Inkwork running at http://127.0.0.1:${activePort}/#chess`);
  if (lan.length) console.log(`Mobile LAN URL: ${lan[0]}#chess`);
});
