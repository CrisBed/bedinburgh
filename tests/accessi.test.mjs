import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes, randomInt, scryptSync, createHmac, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const entry = new URL('../server/index.js', import.meta.url);
const hex = n => randomBytes(n).toString('hex');
const hash = (value, salt = hex(16)) => salt + ':' + scryptSync(value, salt, 32).toString('hex');
const pin = () => String(randomInt(10000)).padStart(4, '0');

test('Configurazione e distribuzione dei file statici', async () => {
  const src = await readFile(entry, 'utf8');
  assert.equal(/[0-9a-f]{32}:[0-9a-f]{64}/i.test(src), false);
  assert.equal(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(src), false);
  const config = await readFile(new URL('../_config.yml', import.meta.url), 'utf8');
  for (const dir of ['server','tests','MEMORY.md','PRD.md','TODO.md']) assert.ok(config.includes('  - '+dir));
  const html = await readFile(new URL('../carte/index.html', import.meta.url), 'utf8');
  const version = (await readFile(new URL('../carte/versione.txt', import.meta.url), 'utf8')).trim();
  assert.ok(html.includes('const VER="'+version+'"'));
  assert.ok(html.includes('https://bedinburgh.net'));
});

test('API con PostgreSQL effimero isolato', {timeout: 30000}, async t => {
  const db = await PGlite.create();
  const socket = new PGLiteSocketServer({db, host:'127.0.0.1', port:0, maxConnections:10});
  await socket.start();
  let child;
  async function stop() {
    if (child && child.exitCode === null && !child.signalCode) {
      const closed = once(child, 'close');
      child.kill();
      await closed;
    }
  }
  t.after(async () => { await stop(); await socket.stop(); await db.close(); });
  const a = hex(16), g = pin(), f = pin();
  const env = {
    PATH:process.env.PATH, TMPDIR:process.env.TMPDIR, PORT:'0', RAILWAY_SERVICE_ID:'test', CARTE_BIND:'127.0.0.1',
    DATABASE_URL:'postgres://postgres@'+socket.getServerConn()+'/postgres',
    APP_PASSWORD:hex(32), SESSION_SECRET:hex(32), ADMIN_EMAIL:'a@example.invalid',
    GABRIEL_EMAIL:'b@example.invalid', ADMIN_HASH:hash(a), GABRIEL_HASH:hash(g)
  };
  if (process.env.NODE_OPTIONS) env.NODE_OPTIONS = process.env.NODE_OPTIONS;
  function run(args=[], overrides={}) {
    child = spawn(process.execPath,[entry.pathname,...args],{env:{...env,...overrides},stdio:['ignore','pipe','pipe']});
    child.stderr.on('data', data => { if (!Object.keys(overrides).length) process.stderr.write(data); });
    return child;
  }
  let base;
  async function start() {
    const p = run();
    const port = await new Promise((resolve,reject) => {
      p.once('exit', () => reject(new Error('Avvio fallito')));
      p.stdout.on('data', chunk => {
        const match = /porta (\d+)/.exec(chunk.toString());
        if (match) resolve(match[1]);
      });
    });
    base = 'http://127.0.0.1:'+port;
  }
  async function req(path, expected, opts={}) {
    const {token, body, headers={}, method=body?'POST':'GET'} = opts;
    const r = await fetch(base+path,{method,headers:{'Content-Type':'application/json',...headers,...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
    assert.equal(r.status,expected,path);
    if (!path.startsWith('/api/pubblica') && path!='/health') assert.equal(r.headers.get('cache-control'),'no-store');
    return r.json();
  }
  async function login(email,codice) {return (await req('/api/login',200,{body:{email,codice}})).token;}
  await t.test('Avvio negato se manca un segreto o un valore è invalido', async () => {
    for (const k of ['SESSION_SECRET','ADMIN_HASH','GABRIEL_HASH','ADMIN_EMAIL','GABRIEL_EMAIL','APP_PASSWORD','DATABASE_URL']) {
      const [code] = await once(run([], {[k]:''}), 'exit'); assert.notEqual(code,0,k);
    }
    const [code] = await once(run([], {SESSION_SECRET:'x'}), 'exit'); assert.notEqual(code,0);
  });
  const [code] = await once(run(['--schema']), 'exit'); assert.equal(code,0);
  await db.exec("insert into immagini(id,im) values ('prova',NULL); create index utenti_chiave on utenti(chiave);");
  await db.query("insert into utenti (id,nome,email,codice,stato) values ('amico','Test','c@example.invalid',$1,'attivo')", [hash(f)]);
  await start();
  await t.test('Avvio senza modifiche a indice, cache o movimenti', async () => {
    await req('/health',200);
    const result = await db.query("select (select count(*)::int from immagini) as cache,(select count(*)::int from movimenti) as mov,to_regclass('utenti_chiave') is not null as indice");
    assert.deepEqual(result.rows[0],{cache:1,mov:0,indice:true});
  });
  const admin = await login(env.ADMIN_EMAIL,a);
  const owner = await login(env.GABRIEL_EMAIL,g);
  const friend = await login('c@example.invalid',f);
  await t.test('Accesso con mail e password, ruoli separati', async () => {
    assert.equal((await req('/api/me',200,{token:admin})).admin,true);
    assert.equal((await req('/api/me',200,{token:owner})).owner,true);
    assert.equal((await req('/api/me',200,{token:friend})).admin,false);
    await req('/api/stato',200,{token:owner});
    for (const path of ['/api/admin/utenti','/api/admin/richieste','/api/admin/suggerimenti']) {
      await req(path,401);
      await req(path,403,{token:owner});
      await req(path,403,{token:friend});
      await req(path,200,{token:admin});
    }
    await req('/api/stato',401);
    await req('/api/me',401,{token:admin+'x'});
  });
  await t.test('Scintille salvate sul server, solo famiglia, vince la versione più nuova', async () => {
    const zero = (await req('/api/scintille',200,{token:owner})).dati;
    assert.equal(zero.tot,0); assert.ok(zero.ver > 1e12);
    await req('/api/scintille',401,{});
    await req('/api/scintille',403,{token:friend});
    await req('/api/scintille',400,{token:owner,method:'PUT',body:{dati:{tot:-5,ver:1}}});
    const d = {tot:42,ver:zero.ver+3,fatti:{'verbi|go':1},record:{},medaglie:[],storia:[]};
    assert.equal((await req('/api/scintille',200,{token:owner,method:'PUT',body:{dati:d}})).ok,true);
    assert.equal((await req('/api/scintille',200,{token:admin})).dati.tot,42);
    const vecchia = await req('/api/scintille',200,{token:admin,method:'PUT',body:{dati:{...d,tot:1,ver:zero.ver+2}}});
    assert.equal(vecchia.ok,false); assert.equal(vecchia.dati.tot,42);
    assert.equal((await req('/api/scintille',200,{token:admin,method:'PUT',body:{dati:{...d,tot:40,ver:zero.ver+4}}})).dati.tot,40);
  });
  await t.test('Accessi obsoleti chiusi e CORS ristretto', async () => {
    for (const body of [{admin:a},{password:env.APP_PASSWORD},{nome:'amico',codice:f}]) await req('/api/login',401,{body});
    await req('/api/me',403,{token:admin,headers:{Origin:'https://example.invalid'}});
    await req('/api/me',200,{token:admin,headers:{Origin:'https://bedinburgh.net'}});
  });
  const oldSalt = createHash('sha256').update('carte|'+env.APP_PASSWORD+'|'+env.DATABASE_URL).digest();
  const legacy = x => createHmac('sha256',oldSalt).update(x).digest('base64url');
  const exp = Date.now()+60000;
  await t.test('Vecchie firme respinte, identificativi pubblici invariati', async () => {
    await req('/api/me',401,{token:exp+'.'+legacy(String(exp))});
    await req('/api/me',401,{token:'admin.'+exp+'.'+legacy('admin|'+exp)});
    const {raccolte} = await req('/api/pubblica/elenco',200);
    assert.equal(raccolte[0].k,legacy('pub|gabriel').slice(0,12));
    assert.deepEqual(Object.keys(raccolte[0]).sort(),['k','sigla']);
    await req('/api/pubblica',200);
  });
  await t.test('Limite dei tentativi basato sulla mail anche da più indirizzi',async () => {
    for (let i=0;i<5;i++) {
      await req('/api/login',401,{headers:{'X-Real-IP':'192.0.2.'+(i+1)},body:{email:'d@example.invalid',codice:'errato'}});
    }
    await req('/api/login',429,{headers:{'X-Real-IP':'192.0.2.9'},body:{email:'D@example.invalid',codice:'errato'}});
  });
  await t.test('Limite per indirizzo, indipendente dalle mail e da X-Forwarded-For',async () => {
    for (let i=0;i<11;i++) {
      const headers = {'X-Real-IP':'192.0.2.21','X-Forwarded-For':'192.0.2.'+(i+1)};
      await req('/api/login',i<10?401:429,{headers,body:{email:'test'+i+'@example.invalid',codice:'errato'}});
    }
  });
  await t.test('Rotazione e revoca delle sessioni',async () => {
    await stop();
    env.SESSION_SECRET = hex(32);
    await start();
    for (const token of [admin,owner,friend]) await req('/api/me',401,{token});
    const newFriend = await login('c@example.invalid',f);
    await db.query("update utenti set codice=$1 where id='amico'",[hash(pin())]);
    await req('/api/me',401,{token:newFriend});
    await req('/api/me',200,{token:await login(env.ADMIN_EMAIL,a)});
  });
});
