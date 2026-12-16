// The build prepends the app's static assets to this Worker.
const PROFILE_PATH = '/api/handwriting';
const MAX_BODY_BYTES = 1_850_000;
const MAX_PROFILES = 128;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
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

async function syncProfile(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!['GET', 'PUT'].includes(request.method)) return json({ error: 'method' }, 405);
  const auth = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/u);
  if (!auth) return json({ error: 'authorization' }, 401);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(auth[1]));
  const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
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
    envelope?.version === 1 && typeof envelope.gzip === 'boolean' &&
    typeof envelope.iv === 'string' && /^[A-Za-z0-9_-]{16}$/u.test(envelope.iv) &&
    typeof envelope.data === 'string' && /^[A-Za-z0-9_-]+$/u.test(envelope.data) && envelope.data.length >= 24;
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
    if (path === PROFILE_PATH) {
      try {
        return await syncProfile(request, env);
      } catch {
        return json({ error: 'unavailable' }, 503);
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!Object.hasOwn(assets, file)) return new Response('Not found', { status: 404 });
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
