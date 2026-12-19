import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';
import { createSession } from '../src/auth/session.js';

// Execute the real Worker routes, session code and parameterized SQL against
// the actual repository migrations in an isolated in-memory SQLite database.
// This is a regression test, not a substitute for the Cloudflare D1 staging smoke.
async function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const migration of ['0001_secure_foundation.sql', '0002_account_resume.sql', '0003_beta_invites.sql']) {
    sqlite.exec(await readFile(new URL(`../migrations/${migration}`, import.meta.url), 'utf8'));
  }
  const env = { DB: {
    prepare(sql) {
      const query = sqlite.prepare(sql);
      let args = [];
      const statement = {
        bind(...values) { args = values; return statement; },
        async first(column) {
          // Numbered placeholders are named parameters in Node's SQLite API.
          const row = query.get(...(args.length ? [Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]))] : []));
          return row ? (column ? row[column] : row) : null;
        },
        async all() { return { results: query.all(...(args.length ? [Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]))] : [])) }; },
        async run() { return query.run(...(args.length ? [Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v]))] : [])); },
      };
      return statement;
    },
  } };
  const now = new Date().toISOString();
  for (const id of ['student-a', 'student-b']) {
    sqlite.prepare(`INSERT INTO users (id,provider,provider_subject,email,email_verified,created_at,updated_at)
                    VALUES (?, 'google', ?, ?, 1, ?, ?)`).run(id, id, `${id}@example.test`, now, now);
  }
  const tokens = {};
  for (const id of ['student-a', 'student-b']) tokens[id] = (await createSession(env, id)).token;
  const request = (path, id, method = 'GET', body, origin = 'https://example.test') => {
    const headers = new Headers({ Origin: origin });
    if (id) headers.set('Cookie', `landingnl_session=${tokens[id] ?? id}`);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    return worker.fetch(new Request(`https://example.test${path}`, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);
  };
  return { request, sqlite };
}

test('two sessions cannot read or overwrite each other’s stored journey state', async t => {
  const { request, sqlite } = await fixture(t);
  for (const [id, city] of [['student-a', 'Amsterdam'], ['student-b', 'Utrecht']]) {
    const r = await request('/api/state', id, 'PATCH', { city });
    assert.equal(r.status, 200);
  }
  const attack = await request('/api/state?userId=student-b', 'student-a', 'PATCH', {
    userId: 'student-b', user_id: 'student-b', city: 'Rotterdam',
  });
  assert.equal(attack.status, 200);
  assert.deepEqual((await attack.json()).state, { city: 'Rotterdam' });
  for (const [id, city] of [['student-a', 'Rotterdam'], ['student-b', 'Utrecht']]) {
    const r = await request('/api/state?userId=other', id);
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).state, { city });
    assert.deepEqual(JSON.parse(sqlite.prepare('SELECT payload_json FROM user_state WHERE user_id = ?').get(id).payload_json), { city });
  }
  assert.equal((await request('/api/state', null)).status, 401);
  assert.equal((await request('/api/state', 'invalid-token', 'PATCH', { city: 'Unknown' })).status, 401);
  assert.equal((await request('/api/state', 'student-b', 'PATCH', { city: 'Unknown' }, 'https://untrusted.test')).status, 403);
  assert.deepEqual((await (await request('/api/state', 'student-b')).json()).state, { city: 'Utrecht' });
});

test('onboarding completion and logout remain scoped to the verified session owner', async t => {
  const { request, sqlite } = await fixture(t);
  const r = await request('/api/onboarding/complete?userId=student-b', 'student-a', 'PUT', {
    user_id: 'student-b', age: '18', status: 'eu', city: 'Amsterdam', program: 'Example programme', housing: 'yes',
  });
  assert.equal(r.status, 200);
  assert.ok(sqlite.prepare('SELECT onboarding_completed_at FROM users WHERE id = ?').get('student-a').onboarding_completed_at);
  assert.equal(sqlite.prepare('SELECT onboarding_completed_at FROM users WHERE id = ?').get('student-b').onboarding_completed_at, null);
  assert.deepEqual((await (await request('/api/state', 'student-b')).json()).state, {});
  const logout = await request('/api/auth/logout', 'student-a', 'POST', {});
  assert.equal(logout.status, 200);
  assert.equal((await request('/api/state', 'student-a')).status, 401);
  assert.equal((await request('/api/state', 'student-b')).status, 200);
});
