const FLEET_PATH = '/api/phones';
const fleetEncoder = new TextEncoder();
const fleetViews = new Set(['workspace', 'samples', 'chess', 'freefall', 'assist']);
const fleetIdPattern = /^[a-f0-9]{32}$/u;
const fleetPairPattern = /^[a-f0-9]{48}$/u;
const fleetDevicePattern = /^[a-f0-9]{64}$/u;
const fleetOnlineMs = 18000;
const fleetTaskMs = 90000;

function fleetRandom(size) {
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function fleetHash(value) {
  const digest = await crypto.subtle.digest('SHA-256', fleetEncoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function fleetDevices(db, now) {
  const { results } = await db.prepare(`SELECT d.id, d.label, d.last_seen AS lastSeen,
    (SELECT COUNT(*) FROM inkwork_phone_tasks t
      WHERE t.device_id = d.id AND t.acknowledged IS NULL AND t.expires_at > ?) AS pending,
    (SELECT MAX(acknowledged) FROM inkwork_phone_tasks t WHERE t.device_id = d.id AND t.delivered = 1) AS lastDelivery
    FROM inkwork_phone_devices d WHERE d.credential_hash IS NOT NULL OR d.pairing_expires > ?
    ORDER BY d.label COLLATE NOCASE`).bind(now, now).all();
  return results.map(device => ({ ...device, online: device.lastSeen !== null && now - device.lastSeen < fleetOnlineMs }));
}

async function fleetBackup(db, query, now) {
  const cutoff = Number(query.get('cutoff') || now);
  const cursor = query.get('cursor') || '';
  const position = cursor.match(/^(\d{13})\.([a-f0-9]{32})$/u);
  if (!Number.isSafeInteger(cutoff) || cutoff <= 0 || cutoff > now || (cursor && !position)) {
    return json({ error: 'invalid_cursor' }, 400);
  }
  const timestamp = position ? Number(position[1]) : 0;
  const lastId = position?.[2] || '';
  const tasks = await db.prepare(`SELECT t.id, t.device_id AS deviceId, d.label AS deviceLabel,
    t.action, t.value, t.created_at AS createdAt, t.expires_at AS expiresAt,
    t.acknowledged AS acknowledgedAt, t.delivered FROM inkwork_phone_tasks t
    JOIN inkwork_phone_devices d ON d.id = t.device_id
    WHERE (t.created_at, t.id) > (?, ?) AND t.created_at <= ?
    ORDER BY t.created_at, t.id LIMIT 101`).bind(timestamp, lastId, cutoff).all();
  const devices = cursor ? null : await db.prepare(`SELECT id, label, last_seen AS lastSeen,
    CASE WHEN credential_hash IS NOT NULL THEN 'paired' ELSE 'removed' END AS status
    FROM inkwork_phone_devices WHERE credential_hash IS NOT NULL OR last_seen IS NOT NULL ORDER BY label,id`).all();
  const visible = tasks.results.slice(0, 100);
  const last = visible.at(-1);
  return json({ cutoff, devices: devices?.results, commands: visible,
    cursor: tasks.results.length > 100 ? last.createdAt + '.' + last.id : null });
}

async function fleetController(request, env, action, now) {
  if (!await hasArenaSession(request, env)) return json({ error: 'sign_in' }, 401);
  const db = env.DB;
  if (action === '' && request.method === 'GET') return json({ devices: await fleetDevices(db, now) });
  if (action === 'backup' && request.method === 'GET') return fleetBackup(db, new URL(request.url).searchParams, now);
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await readEnvelope(request);
  if (!body) return json({ error: 'invalid_request' }, 400);
  if (action === 'invite') {
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    if (!label || label.length > 40 || /[\x00-\x1f]/u.test(label)) return json({ error: 'invalid_label' }, 400);
    const code = fleetRandom(24);
    const expiresAt = now + 5 * 60000;
    await db.prepare('DELETE FROM inkwork_phone_devices WHERE pairing_hash IS NOT NULL AND pairing_expires <= ?').bind(now).run();
    const saved = await db.prepare(`INSERT INTO inkwork_phone_devices (id,label,pairing_hash,pairing_expires)
      SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM inkwork_phone_devices WHERE pairing_hash IS NOT NULL OR credential_hash IS NOT NULL) < 12`)
      .bind(fleetRandom(16), label, await fleetHash(code), expiresAt).run();
    return saved.meta.changes ? json({ code, expiresAt }, 201) : json({ error: 'fleet_full' }, 409);
  }
  if (action === 'revoke') {
    if (!fleetIdPattern.test(body.deviceId)) return json({ error: 'invalid_device' }, 400);
    await db.prepare('UPDATE inkwork_phone_devices SET credential_hash = NULL, pairing_hash = NULL, pairing_expires = 0 WHERE id = ?').bind(body.deviceId).run();
    return json({ ok: true });
  }
  if (action === 'command') {
    const { target, action: kind } = body;
    const value = typeof body.value === 'string' ? body.value.trim() : '';
    if (!(target === 'all' || fleetIdPattern.test(target))) return json({ error: 'invalid_device' }, 400);
    if (!((kind === 'open' && fleetViews.has(value)) || (kind === 'speak' && value.length > 0 && value.length <= 280))) {
      return json({ error: 'invalid_action' }, 400);
    }
    const created = await db.prepare(`INSERT INTO inkwork_phone_tasks (id,device_id,action,value,created_at,expires_at)
      SELECT lower(hex(randomblob(16))), d.id, ?,?,?,? FROM inkwork_phone_devices d
      WHERE (? = 'all' OR d.id = ?) AND d.credential_hash IS NOT NULL AND d.last_seen > ?
        AND (SELECT COUNT(*) FROM inkwork_phone_tasks t WHERE t.device_id = d.id
          AND t.acknowledged IS NULL AND t.expires_at > ?) < 8`)
      .bind(kind, value, now, now + fleetTaskMs, target, target, now - fleetOnlineMs, now).run();
    return created.meta.changes ? json({ queuedCount: created.meta.changes }, 202) : json({ error: 'no_available_device' }, 409);
  }
  return json({ error: 'not_found' }, 404);
}

async function phoneFleet(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const action = new URL(request.url).pathname.slice(FLEET_PATH.length).replace(/^\//u, '');
  const now = Date.now();
  if (['', 'invite', 'command', 'revoke', 'backup'].includes(action)) return fleetController(request, env, action, now);
  const db = env.DB;
  if (action === 'pair' && request.method === 'POST') {
    const body = await readEnvelope(request);
    if (!body || !fleetPairPattern.test(body.code)) return json({ error: 'invalid_pairing' }, 400);
    const credential = fleetRandom(32);
    const device = await db.prepare(`UPDATE inkwork_phone_devices SET credential_hash = ?, pairing_hash = NULL, last_seen = ?
      WHERE pairing_hash = ? AND credential_hash IS NULL AND pairing_expires > ? RETURNING id,label`)
      .bind(await fleetHash(credential), now, await fleetHash(body.code), now).first();
    return device ? json({ ...device, credential }, 201) : json({ error: 'invalid_pairing' }, 404);
  }
  if (action === 'offline' && request.method === 'POST') {
    const credential = request.headers.get('Authorization')?.slice(7);
    if (!request.headers.get('Authorization')?.startsWith('Bearer ') || !fleetDevicePattern.test(credential)) {
      return json({ error: 'invalid_device' }, 401);
    }
    const result = await db.prepare('UPDATE inkwork_phone_devices SET last_seen = 0 WHERE credential_hash = ?')
      .bind(await fleetHash(credential)).run();
    return result.meta.changes ? json({ ok: true }) : json({ error: 'invalid_device' }, 401);
  }
  if (action !== 'poll' || request.method !== 'POST') return json({ error: 'not_found' }, 404);
  const credential = request.headers.get('Authorization')?.slice(7);
  if (!request.headers.get('Authorization')?.startsWith('Bearer ') || !fleetDevicePattern.test(credential)) {
    return json({ error: 'invalid_device' }, 401);
  }
  const device = await db.prepare('SELECT id, label, last_seen AS lastSeen FROM inkwork_phone_devices WHERE credential_hash = ?')
    .bind(await fleetHash(credential)).first();
  if (!device) return json({ error: 'invalid_device' }, 401);
  const body = await readEnvelope(request);
  const acks = Array.isArray(body?.acks) ? body.acks.slice(0, 8).filter(ack =>
    fleetIdPattern.test(ack?.id) && typeof ack.ok === 'boolean') : [];
  const writes = acks.map(ack => db.prepare(`UPDATE inkwork_phone_tasks SET acknowledged = ?, delivered = ?
    WHERE id = ? AND device_id = ? AND acknowledged IS NULL`).bind(now, Number(ack.ok), ack.id, device.id));
  if (now - device.lastSeen > 9000) {
    writes.push(db.prepare('UPDATE inkwork_phone_devices SET last_seen = ? WHERE id = ? AND last_seen < ?')
      .bind(now, device.id, now - 9000));
  }
  if (writes.length) await db.batch(writes);
  const { results } = await db.prepare(`SELECT id, action, value FROM inkwork_phone_tasks
    WHERE device_id = ? AND acknowledged IS NULL AND expires_at > ? ORDER BY created_at,id LIMIT 8`)
    .bind(device.id, now).all();
  return json({ commands: results });
}
