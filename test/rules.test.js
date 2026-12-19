import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { getPublishedRules } from '../src/repositories/rules.js';
import worker from '../src/index.js';

const today = '2026-12-19';
const base = { version: 1, source_url: 'https://example.test/rule', value_json: '42',
  valid_from: '2026-01-01', valid_until: '2026-12-31', last_reviewed: '2026-11-30' };

async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(await readFile(new URL('../migrations/0001_secure_foundation.sql', import.meta.url), 'utf8'));
  function add(key, overrides = {}) {
    const row = { ...base, ...overrides };
    db.prepare(`INSERT INTO regulatory_rules (rule_key, version, locale, value_json, source_url,
      valid_from, valid_until, last_reviewed, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      key, row.version, row.locale ?? 'tr-NL', row.value_json, row.source_url,
      row.valid_from, row.valid_until, row.last_reviewed, row.published ?? 1);
  }
  const env = { DB: { prepare(sql) {
    const statement = db.prepare(sql);
    return { bind(locale, date) { return { async all() { return { results: statement.all({ '?1': locale, '?2': date }) }; } }; } };
  } } };
  return { add, env };
}

test('D1 query returns only the latest published, in-window, matching-locale synthetic rule', async t => {
  const { add, env } = await fixture(t);
  add('valid'); add('valid', { version: 2, value_json: '43' });
  add('draft', { published: 0 }); add('expired', { valid_until: '2026-12-18' });
  add('future', { valid_from: '2026-12-20' }); add('other-locale', { locale: 'en-NL' });
  add('open-ended', { valid_until: null });
  const rules = await getPublishedRules(env, today);
  assert.deepEqual(Object.keys(rules), ['open-ended', 'valid']);
  assert.equal(rules.valid.value, 43);
  assert.equal(rules.valid.version, 2);
  assert.equal(rules.valid.last_reviewed, base.last_reviewed);
  assert.equal('value_json' in rules.valid, false);
});

test('incomplete, future, malformed or unsafe evidence is omitted without reviving a superseded version', async t => {
  const { add, env } = await fixture(t);
  add('valid'); add('bad-json', { value_json: '{' }); add('null-value', { value_json: 'null' });
  add('unsafe-source', { source_url: 'javascript:alert(1)' }); add('credential-source', { source_url: 'https://user:pass@example.test' });
  add('future-review', { last_reviewed: '2026-12-20' }); add('bad-date', { last_reviewed: '2026-02-31' });
  add('no-review', { last_reviewed: '' }); add('bad-version', { version: 0 });
  add('unverified-revision'); add('unverified-revision', { version: 2, source_url: '' });
  add('__proto__', { value_json: 'false' }); add('constructor'); add('prototype');
  const rules = await getPublishedRules(env, today);
  assert.deepEqual(Object.keys(rules), ['valid']);
  assert.equal(Object.getPrototypeOf(rules), null);
  assert.equal(rules.__proto__, undefined);
  assert.equal(rules.valid.value, 42);
});

test('rules endpoint refuses guests before reading the database', async () => {
  const response = await worker.fetch(new Request('https://example.test/api/rules'), { DB: {} });
  assert.equal(response.status, 401);
});
