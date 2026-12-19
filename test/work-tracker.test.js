import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';
import worker from '../src/index.js';
import legacyUi from '../src/legacy-ui.js';
import { createSession } from '../src/auth/session.js';

const date = new Date().toISOString().slice(0, 10);
async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  for (const name of ['0001_secure_foundation.sql','0002_account_resume.sql','0003_beta_invites.sql','0004_work_tracker.sql']) {
    db.exec(await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  }
  const env = { WORK_TRACKER_ENABLED: 'true', DB: { prepare(sql) {
    const query = db.prepare(sql); let args = [];
    const values = () => args.length ? [Object.fromEntries(args.map((v,i) => [`?${i+1}`,v]))] : [];
    const statement = { bind(...v){args=v;return statement;}, async first(column){const row=query.get(...values());return row?(column?row[column]:row):null;}, async all(){return {results:query.all(...values())};},async run(){return query.run(...values());} };
    return statement;
  } } };
  const tokens = {};
  for (const id of ['a','b','incomplete']) {
    db.prepare(`INSERT INTO users (id,provider,provider_subject,email,email_verified,created_at,updated_at,onboarding_completed_at)
      VALUES (?,'google',?,?,1,?,?,?)`).run(id,id,`${id}@example.test`,date,date,id==='incomplete'?null:date);
    tokens[id]=(await createSession(env,id)).token;
  }
  function request(path, owner, method='GET', body, origin='https://example.test') {
    const headers = new Headers({Origin:origin}); if(owner)headers.set('Cookie',`landingnl_session=${tokens[owner]??owner}`);
    if(body!==undefined)headers.set('Content-Type','application/json');
    return worker.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
  }
  const get = async id => (await (await request('/api/work?month='+date.slice(0,7),id)).json());
  return {db,env,request,get};
}

test('work is disabled by default; enabled pages and APIs require a verified, onboarded session', async t => {
  const {env,request} = await fixture(t);
  env.WORK_TRACKER_ENABLED = 'false';
  assert.equal((await request('/work','a')).status,404);
  assert.equal((await request('/api/work','a')).status,404);
  const baseline = await (await legacyUi.fetch(new Request('https://example.test/dashboard'),env)).text();
  assert.doesNotMatch(baseline,/href="\/work"/);
  env.WORK_TRACKER_ENABLED='true';
  assert.equal((await request('/work',null)).status,303);
  assert.equal((await request('/work','incomplete')).headers.get('location'),'https://example.test/onboarding');
  assert.equal((await request('/api/work',null)).status,401);
  assert.equal((await request('/api/work','incomplete')).status,403);
  const page = await request('/work','a'); assert.equal(page.status,200);
  const html=await page.text(); assert.match(html,/My work records/); assert.match(html,/not verified employment evidence/);
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1]; new vm.Script(script); assert.doesNotMatch(script,/\.innerHTML\s*=/);
  assert.match(await (await request('/dashboard','a')).text(),/href="\/work"/);
});

test('application lifecycle is persistent and session scoped, including guessed IDs', async t => {
  const {request,get,db} = await fixture(t);
  const created=await request('/api/work/applications','a','POST',{employer:'Example shop',role:'Assistant',status:'applied',user_id:'b'});
  assert.equal(created.status,201); const {id}=await created.json();
  assert.equal((await get('a')).applications[0].id,id); assert.equal((await get('b')).applications.length,0);
  assert.equal((await request('/api/work/applications','b','PATCH',{id,status:'offer'})).status,404);
  assert.equal((await request('/api/work/applications','b','DELETE',{id})).status,404);
  assert.equal((await request('/api/work/applications','a','PATCH',{id,status:'interview'})).status,200);
  assert.equal((await get('a')).applications[0].status,'interview');
  assert.equal((await request('/api/work/applications','a','DELETE',{id})).status,200);
  assert.equal((await get('a')).applications.length,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM work_applications').get().n,0);
});

test('application cap is enforced per owner and account deletion cascades', async t => {
  const {db,request,get}=await fixture(t);
  const insert=db.prepare(`INSERT INTO work_applications (id,user_id,employer,role,status,created_at,updated_at)
    VALUES (?,?,'Example','Role','closed',?,?)`);
  for(let i=0;i<100;i++)insert.run('test-'+i,'a',date,date);
  const body={employer:'Example',role:'Role',status:'planned'};
  assert.equal((await request('/api/work/applications','a','POST',body)).status,409);
  assert.equal((await request('/api/work/applications','b','POST',body)).status,201);
  assert.equal((await get('a')).applications.length,100);
  db.prepare('DELETE FROM users WHERE id=?').run('a');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM work_applications').get().n,1);
  assert.equal((await get('b')).applications.length,1);
});

test('daily totals replace previous time for one user and cannot modify the other user', async t => {
  const {request,get,db}=await fixture(t);
  assert.equal((await request('/api/work/hours','a','PUT',{date,minutes:120,user_id:'b'})).status,200);
  assert.equal((await request('/api/work/hours','a','PUT',{date,minutes:180})).status,200);
  assert.equal((await request('/api/work/hours','b','PUT',{date,minutes:45})).status,200);
  assert.equal((await get('a')).totalMinutes,180); assert.equal((await get('b')).totalMinutes,45);
  assert.equal((await get('a')).days.length,1);
  assert.equal((await request('/api/work/hours','b','DELETE',{date,user_id:'a'})).status,200);
  assert.equal((await get('a')).totalMinutes,180); assert.equal((await get('b')).totalMinutes,0);
  db.prepare('DELETE FROM users WHERE id=?').run('a');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM work_daily_hours').get().n,0);
});

test('invalid, oversized and cross-origin changes fail closed', async t => {
  const {request,get}=await fixture(t);
  const valid={employer:'Example',role:'Role',status:'planned'};
  for(const body of [{...valid,employer:' '},{...valid,role:'x'.repeat(121)},{...valid,status:'approved'},null,[]]) {
    assert.equal((await request('/api/work/applications','a','POST',body)).status,400);
  }
  for(const body of [{date:'2026-02-31',minutes:1},{date:'9999-01-01',minutes:1},{date,minutes:0},{date,minutes:1441},{date,minutes:1.5},{date,minutes:'60'}]) {
    assert.equal((await request('/api/work/hours','a','PUT',body)).status,400);
  }
  assert.equal((await request('/api/work/hours','a','PUT',{date,minutes:60},'https://other.test')).status,403);
  assert.equal((await request('/api/work/applications','a','POST',{...valid,extra:'x'.repeat(5000)})).status,413);
  assert.equal((await request('/api/work?month=invalid','a')).status,400);
  assert.equal((await get('a')).applications.length,0); assert.equal((await get('a')).totalMinutes,0);
});
