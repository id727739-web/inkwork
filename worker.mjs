// The build prepends the app's static assets to this Worker.
const PROFILE_PATH = '/api/handwriting';
const ACCOUNT_PATH = '/api/account';
const MAX_BODY_BYTES = 1_850_000;
const MAX_PROFILES = 128;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

function json(body, status = 200) {
  return Response.json(body, { status, headers: cors });
}

async function readEnvelope(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  }
}

function validEnvelope(envelope) {
  return envelope?.version === 1 && typeof envelope.gzip === 'boolean' &&
    typeof envelope.iv === 'string' && /^[A-Za-z0-9_-]{16}$/u.test(envelope.iv) &&
    typeof envelope.data === 'string' && /^[A-Za-z0-9_-]+$/u.test(envelope.data) && envelope.data.length >= 24;
}

async function hashBearer(request) {
  const auth = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/u);
  if (!auth) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(auth[1]));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomSalt() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function account(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!['GET', 'PUT', 'POST'].includes(request.method)) return json({ error: 'method' }, 405);
  const name = new URL(request.url).searchParams.get('username');
  if (!name || !/^[a-z0-9][a-z0-9_-]{2,31}$/u.test(name)) return json({ error: 'invalid_username' }, 400);
  const db = env.DB;
  if (request.method === 'GET') {
    const salt = await db.prepare('SELECT salt FROM inkwork_accounts WHERE username = ?').bind(name).first('salt');
    return json({ salt: salt || randomSalt() });
  }
  const verifier = await hashBearer(request);
  if (!verifier) return json({ error: 'authorization' }, 401);
  if (request.method === 'POST') {
    const saved = await db.prepare('SELECT wrapped_key, arena_owner FROM inkwork_accounts WHERE username = ? AND verifier = ?')
      .bind(name, verifier).first();
    if (!saved) return json({ error: 'authorization' }, 401);
    let authorized = !!saved.arena_owner;
    if (!authorized && name === ARENA_OWNER) {
      const { ownerCode } = await readEnvelope(request) || {};
      if (ownerCode) {
        authorized = await acceptsOwnerCode(ownerCode, env);
        if (!authorized) return json({ error: 'owner_code' }, 403);
        await db.prepare('UPDATE inkwork_accounts SET arena_owner = 1 WHERE username = ? AND verifier = ?').bind(name, verifier).run();
      }
    }
    return json({ wrapped: JSON.parse(saved.wrapped_key), arenaSession: await createArenaSession(name, authorized, env),
      playerSession: await createPlayerSession(name, env) });
  }
  const body = await readEnvelope(request);
  if (!body || typeof body.salt !== 'string' || !/^[A-Za-z0-9_-]{22}$/u.test(body.salt) ||
      !validEnvelope(body.wrapped) || body.wrapped.data.length > 200) return json({ error: 'invalid_account' }, 400);
  const owner = name === ARENA_OWNER && await acceptsOwnerCode(body.ownerCode, env);
  if (name === ARENA_OWNER && !owner) return json({ error: 'owner_code' }, 403);
  const result = await db.prepare(`INSERT INTO inkwork_accounts (username, salt, verifier, wrapped_key, arena_owner)
    SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM inkwork_accounts) < ?
    ON CONFLICT(username) DO NOTHING`).bind(name, body.salt, verifier, JSON.stringify(body.wrapped), Number(owner), MAX_PROFILES).run();
  if (result.meta.changes) return json({ username: name, arenaSession: await createArenaSession(name, owner, env),
    playerSession: await createPlayerSession(name, env) }, 201);
  const exists = await db.prepare('SELECT 1 FROM inkwork_accounts WHERE username = ?').bind(name).first();
  return exists ? json({ error: 'name_taken' }, 409) : json({ error: 'capacity' }, 503);
}

async function syncProfile(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!['GET', 'PUT'].includes(request.method)) return json({ error: 'method' }, 405);
  const key = await hashBearer(request);
  if (!key) return json({ error: 'authorization' }, 401);
  const db = env.DB;

  if (request.method === 'GET') {
    const since = new URL(request.url).searchParams.get('since');
    const version = await db.prepare('SELECT revision FROM handwriting_profiles WHERE profile_key = ?').bind(key).first('revision');
    if (!version) return json({ revision: 0 });
    if (String(version) === since) return json({ revision: version });
    const profile = await db.prepare('SELECT revision, envelope FROM handwriting_profiles WHERE profile_key = ?').bind(key).first();
    return json({ revision: profile.revision, envelope: JSON.parse(profile.envelope) });
  }

  const body = await readEnvelope(request);
  const { revision, envelope } = body || {};
  const valid = Number.isSafeInteger(revision) && revision >= 0 && revision < Number.MAX_SAFE_INTEGER &&
    validEnvelope(envelope);
  if (!valid) return json({ error: 'invalid_profile' }, 400);
  const encrypted = JSON.stringify({ version: 1, gzip: envelope.gzip, iv: envelope.iv, data: envelope.data });
  let result;
  if (revision === 0) {
    result = await db.prepare(`INSERT INTO handwriting_profiles (profile_key, revision, envelope)
      SELECT ?, 1, ? WHERE (SELECT COUNT(*) FROM handwriting_profiles) < ?
      ON CONFLICT(profile_key) DO NOTHING`).bind(key, encrypted, MAX_PROFILES).run();
    if (!result.meta.changes) {
      const exists = await db.prepare('SELECT 1 FROM handwriting_profiles WHERE profile_key = ?').bind(key).first();
      if (!exists) return json({ error: 'capacity' }, 503);
    }
  } else {
    result = await db.prepare(`UPDATE handwriting_profiles SET envelope = ?, revision = revision + 1
      WHERE profile_key = ? AND revision = ?`).bind(encrypted, key, revision).run();
  }
  if (!result.meta.changes) return json({ error: 'conflict' }, 409);
  return json({ revision: revision + 1 });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === FLEET_PATH || path.startsWith(FLEET_PATH + '/')) {
      try {
        return await phoneFleet(request, env);
      } catch {
        return json({ error: 'unavailable' }, 503);
      }
    }
    if (path === PROFILE_PATH || path === ACCOUNT_PATH || path === ARENA_PATH || path === PLAYER_PATH) {
      try {
        if (path === ARENA_PATH) return await arena(request, env);
        if (path === PLAYER_PATH) return await players(request, env);
        return await (path === PROFILE_PATH ? syncProfile(request, env) : account(request, env));
      } catch {
        return json({ error: 'unavailable' }, 503);
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!Object.hasOwn(assets, file)) {
      if (file.startsWith('assist/') || file.startsWith('kitt-tower/') || file.startsWith('kitt_trading_tower/reports/')) {
        return fetch('https://id727739-web.github.io/inkwork/' + file, { method: request.method });
      }
      return new Response('Not found', { status: 404 });
    }
    const [contentType, content, binary] = assets[file];
    return new Response(request.method === 'HEAD' ? null : binary ? Uint8Array.from(atob(content), char => char.charCodeAt(0)) : content, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }
};
