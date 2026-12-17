const ARENA_PATH = '/api/arena';
const ARENA_OWNER = 'jameshimself';
const ARENA_PLY_MS = 1800;
const ROOM_LIMIT = 256;
const arenaEncoder = new TextEncoder();
const validRoom = value => value === 'arena' || /^r-[A-Za-z0-9_-]{20}$/u.test(value || '');

async function acceptsOwnerCode(code, env) {
  if (typeof code !== 'string' || !env.INKWORK_ARENA_OWNER_CODE) return false;
  const hashes = await Promise.all([code, env.INKWORK_ARENA_OWNER_CODE].map(async value =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', arenaEncoder.encode(value)))));
  return hashes[0].reduce((difference, byte, index) => difference | (byte ^ hashes[1][index]), 0) === 0;
}

async function arenaKey(env) {
  return crypto.subtle.importKey('raw', arenaEncoder.encode(env.INKWORK_ARENA_SIGNING_KEY),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function createArenaSession(name, owner, env) {
  if (!owner || name !== ARENA_OWNER || !env.INKWORK_ARENA_SIGNING_KEY) return null;
  const expires = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await arenaKey(env),
    arenaEncoder.encode('inkwork:arena:owner:' + expires)));
  return expires + '.' + Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function hasArenaSession(request, env) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\d{13})\.([0-9a-f]{64})$/u);
  if (!token || Number(token[1]) <= Date.now() || !env.INKWORK_ARENA_SIGNING_KEY) return false;
  const signature = Uint8Array.from(token[2].match(/../gu), byte => parseInt(byte, 16));
  return crypto.subtle.verify('HMAC', await arenaKey(env), signature,
    arenaEncoder.encode('inkwork:arena:owner:' + token[1]));
}

function arenaPosition(row, now) {
  const game = row?.game >= 0 ? arenaGames[row.game] : null;
  const total = game?.frames.length ?? 0;
  const elapsed = game ? row.elapsed_ms + (row.paused ? 0 : Math.max(0, now - row.started_at)) : 0;
  const ply = Math.min(total, Math.floor(elapsed / ARENA_PLY_MS));
  const status = !game ? 'ready' : ply === total ? 'finished' : row.paused ? 'paused' : 'playing';
  return {
    game: game ? row.started_game : 0,
    match: game ? row.game : -1,
    revision: row?.revision ?? 0,
    status, ply, total, elapsed,
    fen: (ply && game.frames[ply - 1].fen) || arenaGames[0].first,
    moves: game ? game.frames.slice(Math.max(0, ply - 8), ply) : [],
    result: status === 'finished' ? game.result : null
  };
}

async function arena(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!['GET', 'POST'].includes(request.method)) return json({ error: 'method' }, 405);
  const room = new URL(request.url).searchParams.get('room');
  if (!validRoom(room)) return json({ error: 'invalid_room' }, 400);
  const db = env.DB;
  const owner = await hasArenaSession(request, env);
  const row = await db.prepare('SELECT * FROM chess_arena_rooms WHERE room = ?').bind(room).first();
  const now = Date.now();
  const position = arenaPosition(row, now);
  if (request.method === 'GET') return json({ ...position, owner });
  const action = (await readEnvelope(request))?.action;
  if (!['start', 'pause', 'resume', 'reset'].includes(action)) return json({ error: 'invalid_action' }, 400);
  if (action !== 'start' && !owner) return json({ error: 'owner_only' }, 403);
  if ((action === 'start' && !['ready', 'finished'].includes(position.status)) ||
      (action === 'pause' && position.status !== 'playing') ||
      (action === 'resume' && position.status !== 'paused')) return json({ error: 'game_changed' }, 409);

  let state;
  if (action === 'start') {
    const choices = arenaGames.length - (row?.game >= 0 ? 1 : 0);
    let game = crypto.getRandomValues(new Uint32Array(1))[0] % choices;
    if (row?.game >= 0 && game >= row.game) game++;
    state = { game, started_game: now, started_at: now, elapsed_ms: 0, paused: 0 };
  } else if (action === 'reset') {
    if (!row) return json({ ...position, owner });
    state = { game: -1, started_game: 0, started_at: 0, elapsed_ms: 0, paused: 0 };
  } else {
    state = { ...row, started_at: now, elapsed_ms: position.elapsed, paused: action === 'pause' ? 1 : 0 };
  }
  const values = [state.game, state.started_game, state.started_at, state.elapsed_ms, state.paused, now];
  const result = row
    ? await db.prepare(`UPDATE chess_arena_rooms SET game = ?, started_game = ?, started_at = ?, elapsed_ms = ?,
        paused = ?, updated_at = ?, revision = revision + 1 WHERE room = ? AND revision = ?`)
      .bind(...values, room, row.revision).run()
    : await db.prepare(`INSERT INTO chess_arena_rooms (room, revision, game, started_game, started_at, elapsed_ms, paused, updated_at)
        SELECT ?, 1, ?, ?, ?, ?, ?, ? WHERE ? = 'arena' OR (SELECT COUNT(*) FROM chess_arena_rooms) < ?
        ON CONFLICT(room) DO NOTHING`).bind(room, ...values, room, ROOM_LIMIT).run();
  if (!result.meta.changes) return json({ error: 'game_changed' }, 409);
  return json({ ...arenaPosition({ ...state, revision: position.revision + 1 }, now), owner });
}
