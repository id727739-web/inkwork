import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const bundle = await fs.readFile(new URL('dist/server/index.js', root), 'utf8');
const { default: worker, createArenaSession, createPlayerSession } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle + '\nexport {createArenaSession,createPlayerSession};').toString('base64'));
const database = new DatabaseSync(':memory:');
database.exec('PRAGMA foreign_keys=ON');
for (const name of (await fs.readdir(root)).filter(name => /^\d{4}_.+\.sql$/u.test(name)).sort()) {
  database.exec(await fs.readFile(new URL(name, root), 'utf8'));
}
const env = { INKWORK_ARENA_SIGNING_KEY: 'phone-qa-fixture-signing-key-only', DB: {
  prepare(sql) {
    const statement = database.prepare(sql);
    const bind = (...args) => ({
      first: field => { const row = statement.get(...args); return field ? row?.[field] : row; },
      all: () => ({ results: statement.all(...args) }),
      run: () => ({ meta: statement.run(...args) })
    });
    return { ...bind(), bind };
  },
  batch(statements) {
    database.exec('BEGIN');
    try {
      const result = statements.map(statement => statement.run());
      database.exec('COMMIT');
      return result;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
} };
const owner = await createArenaSession('jameshimself', true, env);
const other = await createPlayerSession('test-player', env);
const url = 'http://127.0.0.1:8898';
async function req(path, auth, body) {
  return worker.fetch(new Request(url + '/api/phones' + path, {
    method: body ? 'POST' : 'GET',
    headers: auth ? { Authorization: 'Bearer ' + auth } : {},
    body: body && JSON.stringify(body)
  }), env);
}
async function pair(label) {
  const invite = await (await req('/invite', owner, { label })).json();
  const response = await req('/pair', null, { code: invite.code });
  assert.equal(response.status, 201);
  assert.equal((await req('/pair', null, { code: invite.code })).status, 404);
  return response.json();
}
assert.equal((await req('', null)).status, 401);
assert.equal((await req('', other)).status, 401);
assert.equal((await req('/command', null, { target: 'all', action: 'open', value: 'chess' })).status, 401);
assert.equal((await req('/register', null, { deviceId: 'nobody' })).status, 404);
assert.equal((await req('/command', owner, { target: 'all', action: 'evalJs', value: 'unsupported' })).status, 400);
assert.equal((await req('/command', owner, { target: 'all', action: 'open', value: 'https://example.com' })).status, 400);
const one = await pair('QA One');
const two = await pair('QA Two');
assert.equal((await req('', one.credential)).status, 401);
assert.equal((await req('/poll', owner, {})).status, 401);
assert.equal((await req('/command', owner, { target: one.id, action: 'open', value: 'chess' })).status, 202);
const inbox = (await (await req('/poll', one.credential, {})).json()).commands;
assert.equal(inbox.length, 1);
const [task] = inbox;
assert.equal(task.value, 'chess');
const wrong = await (await req('/poll', two.credential, { acks: [{ id: task.id, ok: true }] })).json();
assert.equal(wrong.commands.length, 0);
assert.equal((await (await req('/poll', one.credential, {})).json()).commands.length, 1);
assert.equal((await (await req('/poll', one.credential, { acks: [{ id: task.id, ok: true }] })).json()).commands.length, 0);
assert.equal((await (await req('/command', owner, { target: 'all', action: 'speak', value: 'Hello' })).json()).queuedCount, 2);
assert.equal((await req('/revoke', owner, { deviceId: one.id })).status, 200);
assert.equal((await req('/poll', one.credential, {})).status, 401);
assert.equal(database.prepare('SELECT COUNT(*) AS count FROM inkwork_phone_tasks WHERE device_id = ?').get(one.id).count, 2);
assert.equal((await req('/backup', one.credential)).status, 401);
const backup = await (await req('/backup', owner)).json();
assert.ok(backup.devices.some(device => device.id === one.id && device.status === 'removed'));
assert.ok(backup.commands.some(command => command.id === task.id && command.delivered === 1));
assert.ok(!JSON.stringify(backup).includes(one.credential));
const created = Date.now() - 10;
const add = database.prepare(`INSERT INTO inkwork_phone_tasks
  (id,device_id,action,value,created_at,expires_at) VALUES (?,?,'open','chess',?,?)`);
for (let i = 0; i < 110; i++) add.run(i.toString(16).padStart(32, '0'), two.id, created, created + 90000);
const firstPage = await (await req('/backup', owner)).json();
assert.equal(firstPage.commands.length, 100);
const nextPage = await (await req('/backup?cutoff=' + firstPage.cutoff + '&cursor=' + firstPage.cursor, owner)).json();
assert.equal(firstPage.commands.length + nextPage.commands.length, 113);
assert.equal(new Set(firstPage.commands.concat(nextPage.commands).map(command => command.id)).size, 113);
assert.equal(nextPage.cursor, null);
const expiring = await (await req('/invite', owner, { label: 'Expiry test' })).json();
database.prepare('UPDATE inkwork_phone_devices SET pairing_expires = 0 WHERE label = ?').run('Expiry test');
assert.equal((await req('/pair', null, { code: expiring.code })).status, 404);
console.log('PASS pairing, isolation, acknowledgement, broadcast, revocation, expired invites and rejection of unauthenticated control');
database.exec('DELETE FROM inkwork_phone_devices');
