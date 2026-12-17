const PLAYER_PATH = '/api/players';
const playerNamePattern = /^[a-z0-9][a-z0-9_-]{2,31}$/u;
const chessStart = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const playerModes = { blitz: [300000, 3000], rapid: [600000, 5000], classical: [900000, 10000] };
const playerTag = (name, expires) => arenaEncoder.encode('inkwork:player:' + name + ':' + expires);

async function createPlayerSession(name, env) {
  if (!env.INKWORK_ARENA_SIGNING_KEY) return null;
  const expires = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const signed = await crypto.subtle.sign('HMAC', await arenaKey(env), playerTag(name, expires));
  const signature = Array.from(new Uint8Array(signed), byte => byte.toString(16).padStart(2, '0')).join('');
  return expires + '.' + name + '.' + signature;
}

async function playerIdentity(request, env) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\d{13})\.([a-z0-9][a-z0-9_-]{2,31})\.([0-9a-f]{64})$/u);
  if (!token || Number(token[1]) <= Date.now() || !env.INKWORK_ARENA_SIGNING_KEY) return null;
  const signature = Uint8Array.from(token[3].match(/../gu), byte => parseInt(byte, 16));
  return await crypto.subtle.verify('HMAC', await arenaKey(env), signature, playerTag(token[2], token[1])) ? token[2] : null;
}

const playerError = (error, status = 400) => json({ error }, status);
const opposite = side => side === 'w' ? 'b' : 'w';
const playerColor = (row, player) => row.white === player ? 'w' : 'b';
const gameTurn = row => row.fen.split(' ')[1];
const liveClocks = (row, now) => {
  const clock = { w: row.white_ms, b: row.black_ms };
  if (row.state === 'playing') {
    const turn = gameTurn(row);
    clock[turn] = Math.max(0, clock[turn] - Math.max(0, now - row.turn_at));
  }
  return clock;
};

function playerGame(row, now, detailed = false) {
  const game = {
    id: row.id, sender: row.sender, recipient: row.recipient, white: row.white, black: row.black,
    state: row.state, revision: row.revision, mode: row.mode, result: row.result,
    reason: row.reason, updatedAt: row.updated_at
  };
  if (detailed) Object.assign(game, {
    fen: row.fen, history: JSON.parse(row.history), clocks: liveClocks(row, now),
    drawOffer: row.draw_offer, turn: gameTurn(row)
  });
  return game;
}

async function writePlayerGame(db, row, next, now) {
  const saved = await db.prepare(`UPDATE chess_player_games SET state = ?, revision = revision + 1,
      fen = ?, history = ?, white_ms = ?, black_ms = ?, turn_at = ?, draw_offer = ?,
      result = ?, reason = ?, updated_at = ? WHERE id = ? AND revision = ? RETURNING *`)
    .bind(next.state, next.fen, next.history, next.white_ms, next.black_ms, next.turn_at, next.draw_offer,
      next.result, next.reason, now, row.id, row.revision).first();
  return saved;
}

async function readPlayerGame(db, id, player, now) {
  let row = await db.prepare('SELECT * FROM chess_player_games WHERE id = ? AND (sender = ? OR recipient = ?)')
    .bind(id, player, player).first();
  if (row?.state === 'playing') {
    const clocks = liveClocks(row, now);
    const turn = gameTurn(row);
    if (!clocks[turn]) {
      const saved = await writePlayerGame(db, row, { ...row, state: 'finished', white_ms: clocks.w, black_ms: clocks.b,
        result: opposite(turn), reason: 'Time expired', draw_offer: null }, now);
      row = saved || await db.prepare('SELECT * FROM chess_player_games WHERE id = ?').bind(id).first();
    }
  }
  return row;
}

async function playerLobby(db, name, now) {
  const contacts = await db.prepare(`SELECT f.sender, f.accepted, CASE WHEN f.low = ? THEN f.high ELSE f.low END AS player, p.seen_at
    FROM chess_friends AS f LEFT JOIN chess_player_presence AS p ON p.username = CASE WHEN f.low = ? THEN f.high ELSE f.low END
    WHERE f.low = ? OR f.high = ? ORDER BY f.accepted DESC, player LIMIT 150`).bind(name, name, name, name).all();
  const games = await db.prepare(`SELECT id, sender, recipient, white, black, state, revision, mode, result, reason, updated_at
    FROM chess_player_games WHERE (sender = ? OR recipient = ?)
    AND state IN ('pending','playing','finished') ORDER BY
    CASE WHEN state = 'playing' THEN 0 WHEN state = 'pending' THEN 1 ELSE 2 END, updated_at DESC LIMIT 25`)
    .bind(name, name).all();
  return json({ username: name, friends: contacts.results.map(contact => ({
    name: contact.player, status: contact.accepted ? 'friend' : contact.sender === name ? 'sent' : 'received',
    online: !!contact.accepted && now - (contact.seen_at || 0) < 65000
  })), matches: games.results.map(row => playerGame(row, now)) });
}

async function playerContact(db, me, them, action) {
  const [low, high] = [me, them].sort();
  let result;
  if (action === 'friend-request') {
    result = await db.prepare(`INSERT INTO chess_friends(low, high, sender)
      SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM chess_friends WHERE low = ? OR high = ?) < 150
      ON CONFLICT(low,high) DO UPDATE SET accepted = 1 WHERE chess_friends.sender <> excluded.sender AND accepted = 0`)
      .bind(low, high, me, me, me).run();
    if (!result.meta.changes) return playerError('request_exists', 409);
  } else if (action === 'friend-accept') {
    result = await db.prepare('UPDATE chess_friends SET accepted = 1 WHERE low = ? AND high = ? AND sender <> ? AND accepted = 0')
      .bind(low, high, me).run();
    if (!result.meta.changes) return playerError('request_changed', 409);
  } else {
    await db.prepare('DELETE FROM chess_friends WHERE low = ? AND high = ?').bind(low, high).run();
  }
  return json({ ok: true });
}

async function playerChallenge(db, name, other, mode, now, prior = null) {
  if (!Object.hasOwn(playerModes, mode)) return playerError('invalid_time_control');
  const id = crypto.randomUUID();
  const [white, black] = prior ? [prior.black, prior.white] : crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? [name, other] : [other, name];
  const duration = playerModes[mode][0];
  const saved = await db.prepare(`INSERT INTO chess_player_games
      (id,sender,recipient,white,black,state,mode,fen,white_ms,black_ms,updated_at)
    SELECT ?,?,?,?,?,'pending',?,?,?,?,? WHERE
      (SELECT COUNT(*) FROM chess_player_games WHERE sender = ? AND state = 'pending') < 10
      AND (SELECT COUNT(*) FROM chess_player_games WHERE recipient = ? AND state = 'pending') < 20
      AND NOT EXISTS (SELECT 1 FROM chess_player_games WHERE state IN ('pending','playing')
        AND ((sender = ? AND recipient = ?) OR (sender = ? AND recipient = ?))) RETURNING *`)
    .bind(id, name, other, white, black, mode, chessStart, duration, duration, now,
      name, other, name, other, other, name).first();
  return saved ? json({ match: playerGame(saved, now) }, 201) : playerError('challenge_exists', 409);
}

function playHumanMove(row, body, player, now) {
  const turn = gameTurn(row);
  if (playerColor(row, player) !== turn) return null;
  if (!/^[a-h][1-8]$/u.test(body.from || '') || !/^[a-h][1-8]$/u.test(body.to || '') ||
      (body.promotion && !/^[qrbn]$/u.test(body.promotion))) return null;
  const chess = new globalThis.__CC_Chess(row.fen);
  const piece = chess.get(body.from);
  if (piece?.type === 'p' && (body.to[1] === '8' || body.to[1] === '1') && !body.promotion) return null;
  let move;
  try { move = chess.move({ from: body.from, to: body.to, promotion: body.promotion }); } catch { return null; }
  if (!move) return null;
  const history = JSON.parse(row.history);
  const fen = chess.fen();
  history.push({ from: move.from, to: move.to, promotion: move.promotion, san: move.san, fen });
  const key = value => value.split(' ').slice(0, 4).join(' ');
  const target = key(fen);
  const repetitions = (key(chessStart) === target ? 1 : 0) + history.filter(entry => key(entry.fen) === target).length;
  const clocks = liveClocks(row, now);
  clocks[turn] += playerModes[row.mode][1];
  let result = null;
  let reason = null;
  if (chess.isCheckmate()) { result = turn; reason = 'Checkmate'; }
  else if (chess.isDraw() || repetitions >= 3) { result = 'draw'; reason = repetitions >= 3 ? 'Threefold repetition' : 'Draw by position'; }
  return { ...row, state: result ? 'finished' : 'playing', fen, history: JSON.stringify(history),
    white_ms: clocks.w, black_ms: clocks.b, turn_at: now, draw_offer: result || row.draw_offer !== player ? null : player, result, reason };
}

async function playerMatchCommand(db, id, body, name, now) {
  const row = await readPlayerGame(db, id, name, now);
  if (!row) return playerError('unknown_game', 404);
  const action = body.action;
  let next;
  if (row.state === 'pending') {
    if (action === 'accept' && name === row.recipient) next = { ...row, state: 'playing', turn_at: now };
    if (action === 'decline' && name === row.recipient) next = { ...row, state: 'declined' };
    if (action === 'cancel' && name === row.sender) next = { ...row, state: 'cancelled' };
  } else if (row.state === 'playing') {
    if (body.revision !== row.revision) return playerError('position_changed', 409);
    if (action === 'move') {
      next = playHumanMove(row, body, name, now);
      if (!next) return playerError('illegal_move', 422);
    }
    if (action === 'offer-draw' && !row.draw_offer) next = { ...row, draw_offer: name };
    if (action === 'decline-draw' && row.draw_offer) next = { ...row, draw_offer: null };
    if (action === 'resign' || (action === 'accept-draw' && row.draw_offer && row.draw_offer !== name)) {
      const clocks = liveClocks(row, now);
      next = { ...row, white_ms: clocks.w, black_ms: clocks.b, state: 'finished', draw_offer: null,
        result: action === 'resign' ? opposite(playerColor(row, name)) : 'draw',
        reason: action === 'resign' ? 'Resignation' : 'Draw agreed' };
    }
  }
  if (!next) return playerError('game_changed', 409);
  const saved = await writePlayerGame(db, row, next, now);
  return saved ? json({ match: playerGame(saved, now, true) }) : playerError('position_changed', 409);
}

async function playerBackup(db, name, cursor, now) {
  if (cursor && !/^[a-f0-9-]{36}$/u.test(cursor)) return playerError('invalid_request');
  const games = await db.prepare(`SELECT * FROM chess_player_games
    WHERE (sender = ? OR recipient = ?) AND id > ? ORDER BY id LIMIT 41`).bind(name, name, cursor).all();
  const visible = games.results.slice(0, 40);
  const friends = cursor ? null : await db.prepare(`SELECT low, high, sender, accepted FROM chess_friends
    WHERE low = ? OR high = ?`).bind(name, name).all();
  return json({ games: visible.map(row => playerGame(row, now, true)), friends: friends?.results,
    cursor: games.results.length > 40 ? visible.at(-1).id : null });
}

async function players(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!['GET', 'POST'].includes(request.method)) return playerError('method', 405);
  const name = await playerIdentity(request, env);
  if (!name) return playerError('sign_in', 401);
  const db = env.DB;
  const now = Date.now();
  const query = new URL(request.url).searchParams;
  const id = query.get('game');
  if (request.method === 'GET' && query.get('backup') === '1') return playerBackup(db, name, query.get('cursor') || '', now);
  if (id && !/^[a-f0-9-]{36}$/u.test(id)) return playerError('unknown_game', 404);
  await db.prepare(`INSERT INTO chess_player_presence VALUES (?,?)
    ON CONFLICT(username) DO UPDATE SET seen_at = excluded.seen_at WHERE seen_at < ?`).bind(name, now, now - 17000).run();
  if (request.method === 'GET') {
    if (!id) return playerLobby(db, name, now);
    const match = await readPlayerGame(db, id, name, now);
    return match ? json({ match: playerGame(match, now, true), username: name }) : playerError('unknown_game', 404);
  }
  const body = await readEnvelope(request);
  if (!body) return playerError('invalid_request');
  if (id && body.action === 'rematch') {
    const prior = await db.prepare(`SELECT * FROM chess_player_games
      WHERE id = ? AND state = 'finished' AND (white = ? OR black = ?)`).bind(id, name, name).first();
    if (!prior) return playerError('unknown_game', 404);
    const opponent = prior.white === name ? prior.black : prior.white;
    return playerChallenge(db, name, opponent, prior.mode, now, prior);
  }
  if (id) return playerMatchCommand(db, id, body, name, now);
  const other = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!playerNamePattern.test(other) || other === name) return playerError('invalid_username');
  const exists = await db.prepare('SELECT 1 FROM inkwork_accounts WHERE username = ?').bind(other).first();
  if (!exists) return playerError('unknown_username', 404);
  if (body.action === 'challenge') return playerChallenge(db, name, other, body.mode, now);
  if (['friend-request','friend-accept','friend-remove'].includes(body.action)) return playerContact(db, name, other, body.action);
  return playerError('invalid_action');
}
