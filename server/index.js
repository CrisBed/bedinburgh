// API dell'app Carte di Gabriel (bedinburgh.net/carte). Railway, progetto CARTE-GABRIEL.
// Configurazione obbligatoria lato server. Nessun valore di riserva per gli accessi.
import { isIP } from "node:net";
import { promisify } from "node:util";
import express from "express";
import pg from "pg";
import crypto from "crypto";

const PORT = Number(process.env.PORT || 8080);
const ORIGINS = (process.env.ALLOWED_ORIGINS || "https://bedinburgh.net,https://www.bedinburgh.net").split(",").map(s => s.trim());
// La Scuola vive su skooling.bedinburgh.net dal 18/12/2026 (dominio futuro skooling.net): sempre ammessa
for (const o of ["https://skooling.bedinburgh.net", "https://skooling.net", "https://www.skooling.net", "https://skooling-prova-production.up.railway.app"]) if (!ORIGINS.includes(o)) ORIGINS.push(o);
const MODEL = process.env.MODEL || "claude-sonnet-5-5";
const required = (name, pattern) => {
  const value = process.env[name];
  if (!value || !value.trim() || (pattern && !pattern.test(value))) throw new Error("Configurazione non valida: " + name);
  return value;
};
const emailFormat = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const hashFormat = /^[a-f0-9]{32}:[a-f0-9]{64}$/;
const ADMIN_EMAIL = required("ADMIN_EMAIL", emailFormat).toLowerCase();
const GABRIEL_EMAIL = required("GABRIEL_EMAIL", emailFormat).toLowerCase();
const ADMIN_HASH = required("ADMIN_HASH", hashFormat);
const GABRIEL_HASH = required("GABRIEL_HASH", hashFormat);
if (ADMIN_EMAIL === GABRIEL_EMAIL || ADMIN_HASH === GABRIEL_HASH) throw new Error("Utenze non distinte");
const SESSION_SECRET = Buffer.from(required("SESSION_SECRET", /^[a-f0-9]{64}$/i), "hex");
const dbUrl = required("DATABASE_URL");
// Conserva gli identificativi della vetrina senza usare il sale per autenticarsi.
const PUBLIC_SALT = crypto.createHash("sha256").update("carte|" + required("APP_PASSWORD") + "|" + dbUrl).digest();
const pool = new pg.Pool({ connectionString: dbUrl });

async function schema() {
  await pool.query(`create table if not exists movimenti (id text primary key, owner text not null default 'gabriel', data jsonb not null, creato timestamptz not null default now())`);
  await pool.query(`create table if not exists desideri (card text not null, d text not null, owner text not null default 'gabriel', primary key (owner, card))`);
  await pool.query(`create table if not exists assegna (card text not null, set_id text not null, owner text not null default 'gabriel', primary key (owner, card))`);
  await pool.query(`create table if not exists set_extra (id text primary key, data jsonb not null, creato timestamptz default now())`);
  await pool.query(`create table if not exists carte (id text primary key, data jsonb not null, creato timestamptz default now())`);
  await pool.query(`create table if not exists utenti (id text primary key, nome text not null, codice text not null, email text not null, stato text not null default 'attesa', scansioni int not null default 0, creato timestamptz not null default now())`);
  await pool.query(`alter table utenti add column if not exists chiave text`);
  await pool.query(`alter table utenti add column if not exists consenso_at timestamptz`);
  await pool.query(`alter table utenti add column if not exists privacy_ver text`);
  await pool.query(`create table if not exists dadecidere (id text primary key, owner text not null, data jsonb not null, creato timestamptz not null default now())`);
  await pool.query(`create table if not exists immagini (id text primary key, im text, creato timestamptz default now())`);
  await pool.query(`create table if not exists prezzi (id text primary key, data jsonb, creato timestamptz default now())`);
  await pool.query(`create table if not exists proposte (id text primary key, da text not null, a text not null, stato text not null default 'attesa', data jsonb not null, creato timestamptz not null default now(), aggiornato timestamptz not null default now())`);
  await pool.query(`create table if not exists suggerimenti (id text primary key, da text not null, testo text not null, creato timestamptz not null default now())`);
  await pool.query(`create table if not exists richieste (id text primary key, email text not null, creato timestamptz not null default now())`);
  await pool.query(`create table if not exists importazioni (nome text primary key, esito jsonb, creato timestamptz default now())`);
  await tabellaScintille();
}

// Scintille della Scuola: una riga sola, di Gabriel. Tabella nuova e separata, non tocca le Carte.
let scintillePronte = false;
const AZZERAMENTO = "2026-12-16T21:00:00+01:00";
async function tabellaScintille() {
  if (scintillePronte) return;
  await pool.query(`create table if not exists scintille (owner text primary key, dati jsonb not null, aggiornato timestamptz not null default now())`);
  // Azzeramento chiesto da papà: una volta sola per ogni data qui sotto. Tiene medaglie e record.
  // La versione alta fa vincere il conteggio azzerato su ogni copia rimasta nei browser.
  const ver = Date.parse(AZZERAMENTO);
  await pool.query(
    `insert into scintille (owner, dati) values ($1, $2)
     on conflict (owner) do update set dati = scintille.dati || $3::jsonb, aggiornato = now()
     where scintille.dati->>'azzerato' is distinct from $4`,
    [OWNER, { tot: 0, fatti: {}, record: {}, medaglie: [], storia: [], ver, azzerato: AZZERAMENTO },
     { tot: 0, fatti: {}, storia: [], ver, azzerato: AZZERAMENTO }, AZZERAMENTO]);
  scintillePronte = true;
}

// importazioni una tantum dai file seed-*.json: ogni file gira una volta sola.
// Porta ogni carta e variante almeno al numero di copie del file, contando cio che e gia registrato:
// cosi una carta gia inserita a mano non viene contata due volte.
// Con "somma": true nel file le copie si aggiungono sempre (buste nuove).
async function importa() {
  const fs = await import("fs");
  const files = fs.readdirSync(new URL(".", import.meta.url)).filter(f => /^seed-.*\.json$/.test(f)).sort();
  for (const f of files) {
    const s = JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
    const gia = await pool.query("select 1 from importazioni where nome = $1", [s.nome]);
    if (gia.rowCount) continue;
    // set non in catalogo (es. sv09): si scarica prima, cosi le carte hanno la loro scheda
    for (const sid of s.set_extra || []) {
      const ce = await pool.query("select 1 from set_extra where id = $1", [sid]);
      if (!ce.rowCount) { try { console.log("set scaricato", sid, await scaricaSet(sid)); } catch (err) { console.error("set", sid, err.message); } }
    }
    const m = await pool.query("select data from movimenti where owner = 'gabriel'");
    const st = {};
    for (const r of m.rows) { const d = r.data; if (!d.card) continue; const k = d.card + "|" + (d.v || "N"); st[k] = (st[k] || 0) + (d.t === "entrata" ? 1 : -1) * (d.q || 1); }
    let aggiunte = 0, gia_presenti = 0;
    const client = await pool.connect();
    try {
      await client.query("begin");
      for (const c of s.carte) {
        // somma: true = carte nuove (sbustamenti), si aggiungono tutte anche se Gabriel ne ha gia copie
        const ora = s.somma ? 0 : Math.max(0, st[c.card + "|" + c.v] || 0), manca = c.q - ora;
        gia_presenti += Math.min(ora, c.q);
        if (manca <= 0) continue;
        const data = { t: "entrata", d: s.d, e: 0, card: c.card, v: c.v, q: manca, o: c.o || "Busta", note: c.note || s.note };
        await client.query("insert into movimenti (id, data) values ($1, $2)", [crypto.randomUUID(), data]);
        aggiunte += manca;
      }
      let corrette = 0;
      for (const c of s.correzioni || []) {
        const r = await client.query("update movimenti set data = data || $2::jsonb where owner = 'gabriel' and data->>'card' = $1 and data->>'t' = 'entrata'", [c.card, JSON.stringify(c.dati)]);
        corrette += r.rowCount;
      }
      const esito = { aggiunte, gia_presenti, voci: s.carte.length, corrette };
      await client.query("insert into importazioni (nome, esito) values ($1, $2)", [s.nome, esito]);
      await client.query("commit");
      console.log("importazione", s.nome, JSON.stringify(esito));
    } catch (err) { await client.query("rollback"); console.error("importazione", s.nome, err.message); }
    finally { client.release(); }
  }
}

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const o = req.headers.origin;
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  res.vary("Origin");
  if (o && !ORIGINS.includes(o)) return res.status(403).json({ errore: "origine non consentita" });
  if (o) {
    res.set("Access-Control-Allow-Origin", o);
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use("/api/login", express.json({ limit: "4kb" }));
app.use(express.json({ limit: "8mb" }));
app.use((err, req, res, next) => {
  res.status(err.status === 413 ? 413 : 400).json({ errore: "dati non validi" });
});

// Memoria limitata anche in caso di richieste ripetute. Le richieste bloccate non estendono il fermo.
const hits = new Map();
function limit(key, max, ms) {
  const now = Date.now(), previous = hits.get(key);
  if (!previous && hits.size >= 10000) return true;
  const times = previous ? previous.times.filter(t => t > now - ms) : [];
  if (times.length >= max) return true;
  times.push(now);
  hits.set(key, { times, until: now + ms });
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [k,v] of hits) if (v.until <= now) hits.delete(k);
}, 60000).unref();
// Railway imposta X-Real-IP. Fuori da Railway conta solo l'indirizzo della connessione.
function ip(req) {
  const address = req.headers["x-real-ip"];
  return process.env.RAILWAY_SERVICE_ID && isIP(address) ? address : req.socket.remoteAddress;
}

const OWNER = "gabriel", ADMIN = "admin";
const FREE_SCANS = Number(process.env.FREE_SCANS || 250);
function firma(u, exp, hash) {
  return crypto.createHmac("sha256", SESSION_SECRET).update("v2|" + u + "|" + exp + "|" + hash).digest("base64url");
}
function token(u, hash) {
  const exp = Date.now() + (u === ADMIN ? 12 * 3600e3 : 30 * 864e5);
  return ["v2", u, exp, firma(u,exp,hash)].join(".");
}
function eq(a, b) { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && crypto.timingSafeEqual(a, b); }
async function auth(req, res, next) {
  const deny = () => res.status(401).json({ errore: "accesso richiesto" });
  const parsed = /^Bearer v2\.([a-z0-9-]{1,30})\.(\d{13})\.([a-zA-Z0-9_-]{43})$/.exec(req.headers.authorization || "");
  if (!parsed || Number(parsed[2]) <= Date.now()) return deny();
  const [,u,exp,sig] = parsed;
  try {
    let hash = u === ADMIN ? ADMIN_HASH : GABRIEL_HASH;
    if (u !== ADMIN && u !== OWNER) {
      const r = await pool.query("select nome, stato, scansioni, codice from utenti where id = $1", [u]);
      if (!r.rowCount || r.rows[0].stato !== "attivo") return deny();
      const { codice, ...utente } = r.rows[0];
      hash = codice;
      req.utente = utente;
    }
    if (!eq(sig, firma(u,exp,hash))) return deny();
    req.u = u; req.admin = u === ADMIN; req.owner = u === OWNER;
    next();
  } catch { res.status(503).json({ errore: "accesso temporaneamente non disponibile" }); }
}
function raccolta(req, res, next) { if (req.admin) return res.status(400).json({ errore: "l'amministratore non ha una raccolta" }); next(); }
function admin(req, res, next) { if (!req.admin) return res.status(403).json({ errore: "solo per l'amministratore" }); next(); }
const slug = n => String(n || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
function hashCodice(codice, salt = crypto.randomBytes(16).toString("hex")) { return salt + ":" + crypto.scryptSync(String(codice), salt, 32).toString("hex"); }
function okCodice(codice, h) {
  if (!hashFormat.test(h)) return false;
  const [salt,x] = h.split(":");
  return eq(crypto.scryptSync(String(codice), salt, 32).toString("hex"), x);
}
const scrypt = promisify(crypto.scrypt);
async function verifica(codice, hash) {
  if (!hashFormat.test(hash)) return false;
  const [salt, x] = hash.split(":");
  return eq(await scrypt(codice, salt, 32), Buffer.from(x, "hex"));
}

app.get("/health", (req, res) => res.json({ ok: true }));

app.post("/api/login", async (req, res) => {
  const deny = () => res.status(401).json({ errore: "mail o password sbagliata" });
  const throttle = () => res.set("Retry-After", "900").status(429).json({ errore: "troppi tentativi, riprova tra 15 minuti" });
  if (limit("login:" + ip(req), 10, 15 * 60e3)) return throttle();
  const mail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const pw = req.body?.codice;
  if (!emailFormat.test(mail) || mail.length > 120 || typeof pw !== "string" || !pw.length || pw.length > 256) return deny();
  const account = "account:" + crypto.createHmac("sha256", SESSION_SECRET).update(mail).digest("hex");
  if (limit(account, 5, 15 * 60e3)) return throttle();
  const grant = (u, hash) => {
    hits.delete(account);
    return res.json({ token: token(u, hash) });
  };
  try {
    if (mail === ADMIN_EMAIL) return await verifica(pw, ADMIN_HASH) ? grant(ADMIN, ADMIN_HASH) : deny();
    if (mail === GABRIEL_EMAIL) return await verifica(pw, GABRIEL_HASH) ? grant(OWNER, GABRIEL_HASH) : deny();
    // Una mail di famiglia può essere condivisa da più iscritti.
    const r = await pool.query("select id, codice, stato from utenti where email = $1", [mail]);
    if (!r.rowCount) await verifica(pw, ADMIN_HASH);
    for (const u of r.rows) {
      if (u.id === OWNER || u.id === ADMIN || !await verifica(pw,u.codice)) continue;
      if (u.stato === "attesa") return res.status(403).json({ errore: "iscrizione in attesa: deve ancora essere approvata" });
      if (u.stato !== "attivo") return res.status(403).json({ errore: "accesso non attivo" });
      return grant(u.id, u.codice);
    }
    return deny();
  } catch { res.status(503).json({ errore: "accesso temporaneamente non disponibile" }); }
});

// iscrizione di un amico: resta in attesa finche Gabriel non la approva
const PRIVACY_VER = "2026-12-13d";
// cancella tutti i dati di un amico: raccolta, desideri, assegnazioni, carte da decidere e account
async function cancellaUtente(id) {
  for (const t of ["movimenti", "desideri", "assegna", "dadecidere"]) await pool.query(`delete from ${t} where owner = $1`, [id]);
  await pool.query("delete from proposte where (da = $1 or a = $1) and stato = 'attesa'", [id]);
  await pool.query("delete from suggerimenti where da = $1", [id]);
  await pool.query("delete from utenti where id = $1", [id]);
  console.log("account cancellato", id);
}
app.delete("/api/me", auth, async (req, res) => {
  if (req.admin || req.owner) return res.status(400).json({ errore: "questo account non si cancella da qui" });
  const r = await pool.query("select codice from utenti where id = $1", [req.u]);
  if (!r.rows[0] || !okCodice(String(req.body?.codice || ""), r.rows[0].codice)) return res.status(403).json({ errore: "numeri sbagliati" });
  await cancellaUtente(req.u);
  res.json({ ok: true });
});
app.delete("/api/admin/utenti/:id", auth, admin, async (req, res) => {
  const id = String(req.params.id).slice(0, 40);
  if (id === OWNER || id === ADMIN) return res.status(400).json({ errore: "no" });
  await cancellaUtente(id);
  res.json({ ok: true });
});

app.post("/api/iscrizione", async (req, res) => {
  if (limit("iscr:" + ip(req), 5, 60 * 60e3)) return res.status(429).json({ errore: "troppe iscrizioni, riprova piu tardi" });
  const nome = String(req.body?.nome || "").trim().slice(0, 30), id = slug(nome), codice = String(req.body?.codice || ""), email = String(req.body?.email || "").trim().toLowerCase().slice(0, 120);
  if (!id || id === OWNER || id === ADMIN || nome.length < 2) return res.status(400).json({ errore: "nome non valido" });
  if (!/^\d{4}$/.test(codice)) return res.status(400).json({ errore: "il codice deve essere di 4 cifre" });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email === ADMIN_EMAIL || email === GABRIEL_EMAIL) return res.status(400).json({ errore: "mail non valida" });
  if (req.body?.consenso !== true) return res.status(400).json({ errore: "serve il consenso del genitore" });
  const stessi = await pool.query("select codice from utenti where email = $1", [email]);
  if (stessi.rows.some(x => okCodice(codice, x.codice))) return res.status(409).json({ errore: "con questa mail c'e gia un account con questi numeri: scegline altri" });
  const r = await pool.query("insert into utenti (id, nome, codice, email, consenso_at, privacy_ver) values ($1, $2, $3, $4, now(), $5) on conflict (id) do nothing", [id, nome, hashCodice(codice), email, PRIVACY_VER]);
  if (!r.rowCount) return res.status(409).json({ errore: "questo nome c'e gia: scegline un altro, per esempio con l'iniziale del cognome" });
  console.log("iscrizione nuova", id);
  res.json({ ok: true });
});

app.get("/api/me", auth, (req, res) => res.json({ u: req.u, nome: req.admin ? "Amministratore" : req.owner ? "Gabriel" : req.utente.nome, admin: req.admin, owner: req.owner, scansioni: req.utente ? req.utente.scansioni : null, limite: req.utente ? FREE_SCANS : null }));

// Scintille della Scuola: Gabriel e papà vedono e salvano lo stesso conteggio. Vince la versione più nuova.
function soloFamiglia(req, res, next) { if (!req.admin && !req.owner) return res.status(403).json({ errore: "solo per Gabriel e papà" }); next(); }
app.get("/api/scintille", auth, soloFamiglia, async (req, res) => {
  try {
    await tabellaScintille();
    const r = await pool.query("select dati from scintille where owner = $1", [OWNER]);
    res.json({ dati: r.rowCount ? r.rows[0].dati : null });
  } catch { res.status(503).json({ errore: "scintille non disponibili" }); }
});
app.put("/api/scintille", auth, soloFamiglia, async (req, res) => {
  const d = req.body?.dati;
  if (!d || typeof d !== "object" || Array.isArray(d)) return res.status(400).json({ errore: "dati non validi" });
  const ver = Number(d.ver), tot = Number(d.tot);
  if (!Number.isInteger(ver) || ver < 0 || !Number.isFinite(tot) || tot < 0 || tot > 1e7) return res.status(400).json({ errore: "dati non validi" });
  if (JSON.stringify(d).length > 200000) return res.status(413).json({ errore: "troppi dati" });
  try {
    await tabellaScintille();
    // si scrive solo se la versione è più nuova di quella salvata; altrimenti si rimanda indietro quella del server
    const r = await pool.query(
      `insert into scintille (owner, dati) values ($1, $2)
       on conflict (owner) do update set dati = excluded.dati, aggiornato = now()
       where (scintille.dati->>'ver')::bigint < (excluded.dati->>'ver')::bigint
       returning dati`, [OWNER, d]);
    if (r.rowCount) return res.json({ ok: true, dati: r.rows[0].dati });
    const c = await pool.query("select dati from scintille where owner = $1", [OWNER]);
    res.json({ ok: false, dati: c.rows[0]?.dati || null });
  } catch { res.status(503).json({ errore: "scintille non disponibili" }); }
});

app.get("/api/admin/utenti", auth, admin, async (req, res) => {
  const r = await pool.query("select id, nome, email, stato, scansioni, creato from utenti order by creato desc");
  res.json({ utenti: r.rows, limite: FREE_SCANS });
});
// numeri dimenticati: il ragazzo scrive la mail, la richiesta arriva all'amministratore, che gli da un codice nuovo.
// La risposta e sempre la stessa, cosi non si scopre se una mail e iscritta.
app.post("/api/numeri-dimenticati", async (req, res) => {
  if (limit("dim:" + ip(req), 5, 60 * 60e3)) return res.status(429).json({ errore: "troppe richieste, riprova piu tardi" });
  const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ errore: "scrivi una mail valida" });
  const u = await pool.query("select 1 from utenti where email = $1", [email]);
  const gia = await pool.query("select 1 from richieste where email = $1", [email]);
  if (u.rowCount && !gia.rowCount) await pool.query("insert into richieste (id, email) values ($1, $2)", [crypto.randomUUID(), email]);
  res.json({ ok: true });
});
app.get("/api/admin/richieste", auth, admin, async (req, res) => {
  const r = await pool.query("select id, email, creato from richieste order by creato");
  const out = [];
  for (const x of r.rows) { const u = await pool.query("select id, nome from utenti where email = $1", [x.email]); out.push({ ...x, utenti: u.rows }); }
  res.json({ richieste: out });
});
app.delete("/api/admin/richieste/:id", auth, admin, async (req, res) => {
  await pool.query("delete from richieste where id = $1", [String(req.params.id).slice(0, 60)]);
  res.json({ ok: true });
});
app.post("/api/admin/utenti/:id/numeri", auth, admin, async (req, res) => {
  const n = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  const r = await pool.query("update utenti set codice = $2 where id = $1 returning email", [String(req.params.id).slice(0, 30), hashCodice(n)]);
  if (!r.rowCount) return res.status(404).json({ errore: "utente non trovato" });
  await pool.query("delete from richieste where email = $1", [r.rows[0].email]);
  res.json({ numeri: n });
});
app.put("/api/admin/utenti/:id", auth, admin, async (req, res) => {
  const stato = String(req.body?.stato || "");
  if (!["attivo", "rifiutato", "sospeso"].includes(stato)) return res.status(400).json({ errore: "stato non valido" });
  await pool.query("update utenti set stato = $2" + (req.body?.azzera ? ", scansioni = 0" : "") + " where id = $1", [String(req.params.id).slice(0, 30), stato]);
  res.json({ ok: true });
});

// amici: per ogni altro collezionista attivo, la sua raccolta intera, i suoi doppioni e le carte che cerca
async function scorte(owner) {
  const m = await pool.query("select data from movimenti where owner = $1", [owner]), st = {};
  for (const r of m.rows) { const d = r.data; if (!d.card) continue; st[d.card] = (st[d.card] || 0) + (d.t === "entrata" ? 1 : -1) * (d.q || 1); }
  return st;
}
// raccolta di un amico per la sezione Amici: per ogni carta copie, versioni e data del primo inserimento nell'app.
// Solo questo: niente euro, provenienza, note o foto.
async function album(owner) {
  const m = await pool.query("select data, creato from movimenti where owner = $1 order by creato", [owner]), c = {};
  for (const r of m.rows) {
    const d = r.data; if (!d.card) continue;
    const x = c[d.card] = c[d.card] || { v: {}, dal: null, f: {} }, k = d.v || "N", n = d.q || 1;
    x.v[k] = (x.v[k] || 0) + (d.t === "entrata" ? 1 : -1) * n;
    // condizione: coda per versione, chi esce toglie per prime le carte inserite prima
    const f = x.f[k] = x.f[k] || [];
    if (d.t === "entrata") { for (let i = 0; i < n; i++) f.push(COND.includes(d.cs) ? d.cs : ""); }
    else f.splice(0, n);
    if (d.t === "entrata" && !x.dal) x.dal = r.creato;
  }
  const out = [];
  for (const [card, x] of Object.entries(c)) {
    const v = Object.fromEntries(Object.entries(x.v).filter(([, q]) => q > 0)), q = Object.values(v).reduce((a, b) => a + b, 0);
    const cs = {}; for (const k in v) for (const z of (x.f[k] || []).slice(-v[k])) cs[z || "-"] = (cs[z || "-"] || 0) + 1;
    if (q > 0) out.push({ card, q, v, dal: x.dal, cs });
  }
  return out;
}
app.get("/api/amici", auth, async (req, res) => {
  const u = await pool.query("select id, nome from utenti where stato = 'attivo'");
  const tutti = [{ id: OWNER, nome: "Gabriel" }, ...u.rows].filter(x => x.id !== req.u);
  const out = [];
  for (const a of tutti) {
    const st = await scorte(a.id), w = await pool.query("select card from desideri where owner = $1", [a.id]);
    // dal 13/12/2026 ognuno vede la raccolta intera degli altri: solo carte e copie, mai euro, spese o note
    out.push({ id: a.id, nome: a.nome, raccolta: await album(a.id), doppi: Object.entries(st).filter(([, q]) => q >= 2).map(([card, q]) => ({ card, q: q - 1 })), cerca: w.rows.map(r => r.card).filter(c => !(st[c] > 0)) });
  }
  res.json({ amici: out });
});

// proposte tra collezionisti: scambio, vendita, acquisto, regalo. Niente testo libero: solo frasi pronte.
// Le vedono solo i due ragazzi coinvolti; l'amministratore le vede tutte se serve.
// Quando una proposta e accettata, le raccolte di tutti e due si aggiornano da sole.
const FRASI = ["Ciao! Ti va?", "Mi serve per completare il set", "Ci vediamo a scuola per lo scambio?", "Ci vediamo all'allenamento?", "Ci penso e ti rispondo", "Affare fatto, grazie!", "No grazie, per ora la tengo", "Il prezzo va bene?"];
const TIPI = ["scambio", "vendita", "acquisto", "regalo"];
async function nomi() {
  const r = await pool.query("select id, nome from utenti");
  return { [OWNER]: "Gabriel", ...Object.fromEntries(r.rows.map(x => [x.id, x.nome])) };
}
async function attivo(id) {
  if (id === OWNER) return true;
  const r = await pool.query("select 1 from utenti where id = $1 and stato = 'attivo'", [id]);
  return r.rowCount > 0;
}
const carteOk = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && /^[A-Za-z0-9.\-]{1,40}$/.test(x)))].slice(0, 12) : [];
app.get("/api/proposte", auth, async (req, res) => {
  const r = req.admin ? await pool.query("select * from proposte order by aggiornato desc limit 300")
    : await pool.query("select * from proposte where da = $1 or a = $1 order by aggiornato desc limit 300", [req.u]);
  const n = await nomi();
  res.json({ frasi: FRASI, proposte: r.rows.map(p => ({ id: p.id, da: p.da, a: p.a, daNome: n[p.da] || p.da, aNome: n[p.a] || p.a, stato: p.stato, creato: p.creato, aggiornato: p.aggiornato, ...p.data })) });
});
app.post("/api/proposte", auth, async (req, res) => {
  if (req.admin) return res.status(400).json({ errore: "l'amministratore non fa proposte" });
  if (limit("prop:" + req.u, 40, 60 * 60e3)) return res.status(429).json({ errore: "troppe proposte in un'ora" });
  const b = req.body || {}, a = String(b.a || "").slice(0, 30), tipo = TIPI.includes(b.tipo) ? b.tipo : null;
  if (!tipo || !a || a === req.u || a === ADMIN || !(await attivo(a))) return res.status(400).json({ errore: "proposta non valida" });
  const offro = tipo === "acquisto" ? [] : carteOk(b.offro), chiedo = tipo === "vendita" || tipo === "regalo" ? [] : carteOk(b.chiedo);
  const euro = tipo === "vendita" || tipo === "acquisto" ? Math.round(Math.min(Math.max(Number(b.euro) || 0, 0), 10000) * 100) / 100 : 0;
  if ((tipo !== "acquisto" && !offro.length) || ((tipo === "scambio" || tipo === "acquisto") && !chiedo.length)) return res.status(400).json({ errore: "scegli le carte" });
  if ((tipo === "vendita" || tipo === "acquisto") && !euro) return res.status(400).json({ errore: "scrivi il prezzo" });
  const mie = await scorte(req.u), sue = await scorte(a);
  if (offro.some(c => !(mie[c] > 0))) return res.status(400).json({ errore: "una delle carte che offri non ce l'hai piu" });
  if (chiedo.some(c => !(sue[c] > 0))) return res.status(400).json({ errore: "una delle carte che chiedi non ce l'ha piu" });
  const frase = Number.isInteger(b.frase) && b.frase >= 0 && b.frase < FRASI.length ? b.frase : 0;
  const rif = typeof b.risponde_a === "string" ? b.risponde_a.slice(0, 60) : null;
  if (rif) {
    const o = await pool.query("select da, a, stato from proposte where id = $1", [rif]);
    if (!o.rowCount || o.rows[0].a !== req.u || o.rows[0].da !== a || o.rows[0].stato !== "attesa") return res.status(400).json({ errore: "proposta da cambiare non trovata" });
    await pool.query("update proposte set stato = 'controproposta', aggiornato = now(), data = data || jsonb_build_object('chiusa', now()) where id = $1", [rif]);
  }
  const id = crypto.randomUUID(), data = { tipo, offro, chiedo, euro, frase, risponde_a: rif, storia: [{ chi: req.u, cosa: "proposta", frase, quando: new Date().toISOString() }] };
  await pool.query("insert into proposte (id, da, a, data) values ($1, $2, $3, $4)", [id, req.u, a, data]);
  res.json({ id });
});
// copie per carta e versione di un collezionista, dentro la transazione
async function scorteV(client, owner) {
  const m = await client.query("select data from movimenti where owner = $1", [owner]), st = {};
  for (const r of m.rows) { const d = r.data; if (!d.card) continue; const v = d.v || "N"; (st[d.card] = st[d.card] || {})[v] = (st[d.card]?.[v] || 0) + (d.t === "entrata" ? 1 : -1) * (d.q || 1); }
  return st;
}
const versione = (st, card) => Object.entries(st[card] || {}).filter(([, q]) => q > 0).sort((x, y) => (y[0] === "N") - (x[0] === "N") || y[1] - x[1])[0]?.[0];
app.post("/api/proposte/:id/azione", auth, async (req, res) => {
  const id = String(req.params.id).slice(0, 60), azione = String(req.body?.azione || "");
  const frase = Number.isInteger(req.body?.frase) && req.body.frase >= 0 && req.body.frase < FRASI.length ? req.body.frase : null;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const r = await client.query("select * from proposte where id = $1 for update", [id]);
    const p = r.rows[0];
    if (!p || p.stato !== "attesa") { await client.query("rollback"); return res.status(409).json({ errore: "questa proposta non e piu aperta" }); }
    const giusto = (azione === "annulla" && p.da === req.u) || ((azione === "accetta" || azione === "rifiuta") && p.a === req.u);
    if (!giusto) { await client.query("rollback"); return res.status(403).json({ errore: "non puoi farlo" }); }
    const d = p.data, n = await nomi();
    if (azione === "accetta") {
      const sDa = await scorteV(client, p.da), sA = await scorteV(client, p.a), mov = [];
      const oggi = new Date().toISOString().slice(0, 10), note = who => `Proposta accettata con ${n[who] || who}`;
      const o1 = d.tipo === "vendita" ? "Vendita" : d.tipo === "regalo" ? "Regalo" : "Scambio", o2 = d.tipo === "vendita" ? "Acquisto" : d.tipo === "regalo" ? "Regalo" : "Scambio";
      const c1 = d.tipo === "acquisto" ? "Acquisto" : "Scambio", c2 = d.tipo === "acquisto" ? "Vendita" : "Scambio";
      for (const [i, card] of d.offro.entries()) {
        const v = versione(sDa, card); if (!v) { await client.query("rollback"); return res.status(409).json({ errore: `${n[p.da] || p.da} non ha piu una carta della proposta` }); }
        const e = d.tipo === "vendita" && i === 0 ? d.euro : 0;
        mov.push([p.da, { t: "uscita", d: oggi, e, card, v, q: 1, o: o1, note: note(p.a) }], [p.a, { t: "entrata", d: oggi, e, card, v, q: 1, o: o2, note: note(p.da) }]);
      }
      for (const [i, card] of d.chiedo.entries()) {
        const v = versione(sA, card); if (!v) { await client.query("rollback"); return res.status(409).json({ errore: `${n[p.a] || p.a} non ha piu una carta della proposta` }); }
        const e = d.tipo === "acquisto" && i === 0 ? d.euro : 0;
        mov.push([p.a, { t: "uscita", d: oggi, e, card, v, q: 1, o: c2, note: note(p.da) }], [p.da, { t: "entrata", d: oggi, e, card, v, q: 1, o: c1, note: note(p.a) }]);
      }
      for (const [owner, m] of mov) await client.query("insert into movimenti (id, data, owner) values ($1, $2, $3)", [crypto.randomUUID(), m, owner]);
    }
    const stato = azione === "accetta" ? "accettata" : azione === "rifiuta" ? "rifiutata" : "annullata";
    const passo = { chi: req.u, cosa: stato, frase, quando: new Date().toISOString() };
    await client.query("update proposte set stato = $2, aggiornato = now(), data = jsonb_set(data, '{storia}', (data->'storia') || $3::jsonb) where id = $1", [id, stato, JSON.stringify([passo])]);
    await client.query("commit");
    res.json({ ok: true, stato });
  } catch (err) { await client.query("rollback").catch(() => {}); console.error("proposta", err.message); res.status(500).json({ errore: "non riuscito, riprova" }); }
  finally { client.release(); }
});
// suggerimenti dei ragazzi: li legge solo l'amministratore
app.post("/api/suggerimenti", auth, async (req, res) => {
  if (req.admin) return res.status(400).json({ errore: "no" });
  if (limit("sugg:" + req.u, 10, 24 * 60 * 60e3)) return res.status(429).json({ errore: "hai gia mandato tante idee oggi, grazie!" });
  const testo = String(req.body?.testo || "").trim().slice(0, 500);
  if (testo.length < 3) return res.status(400).json({ errore: "scrivi la tua idea" });
  await pool.query("insert into suggerimenti (id, da, testo) values ($1, $2, $3)", [crypto.randomUUID(), req.u, testo]);
  res.json({ ok: true });
});
app.get("/api/admin/suggerimenti", auth, admin, async (req, res) => {
  const r = await pool.query("select id, da, testo, creato from suggerimenti order by creato desc limit 200"), n = await nomi();
  res.json({ suggerimenti: r.rows.map(x => ({ ...x, daNome: n[x.da] || x.da })) });
});
app.delete("/api/admin/suggerimenti/:id", auth, admin, async (req, res) => {
  await pool.query("delete from suggerimenti where id = $1", [String(req.params.id).slice(0, 60)]);
  res.json({ ok: true });
});

app.get("/api/stato", auth, async (req, res) => {
  const m = await pool.query("select id, data from movimenti where owner = $1 order by creato", [req.u]);
  const w = await pool.query("select card from desideri where owner = $1", [req.u]);
  const k = await pool.query("select data from carte");
  const x = await pool.query("select data from set_extra");
  const a = await pool.query("select card, set_id from assegna where owner = $1", [req.u]);
  const dd = await pool.query("select id, data from dadecidere where owner = $1 order by creato", [req.u]);
  res.json({ dadecidere: dd.rows.map(r => ({ ...r.data, _id: r.id })), movimenti: m.rows.map(r => ({ ...r.data, _id: r.id })), desideri: w.rows.map(r => r.card), carte: k.rows.map(r => r.data), sets: x.rows.map(r => r.data), assegna: Object.fromEntries(a.rows.map(r => [r.card, r.set_id])) });
});

// vista pubblica delle raccolte, senza nomi: solo le iniziali (Gabriel = G.B.). Decisione di Cristian del 13/12/2026.
const chiavePub = id => crypto.createHmac("sha256", PUBLIC_SALT).update("pub|" + id).digest("base64url").slice(0, 12);
function sigla(nome) { return String(nome).trim().split(/\s+/).filter(Boolean).map(w => w[0].toUpperCase() + ".").join(""); }
async function elencoPub() {
  const u = await pool.query("select id, nome from utenti where stato = 'attivo' order by creato");
  const tutti = [{ id: OWNER, s: "G.B." }, ...u.rows.map(x => ({ id: x.id, s: sigla(x.nome) || "?" }))], conta = {};
  return tutti.map(x => { conta[x.s] = (conta[x.s] || 0) + 1; return { id: x.id, k: chiavePub(x.id), sigla: conta[x.s] > 1 ? x.s + " " + conta[x.s] : x.s }; });
}
app.get("/api/pubblica/elenco", async (req, res) => {
  if (limit("pub:" + ip(req), 120, 60e3)) return res.status(429).json({ errore: "troppe richieste" });
  res.set("Cache-Control", "public, max-age=60");
  res.json({ raccolte: (await elencoPub()).map(({ k, sigla }) => ({ k, sigla })) });
});
// vista pubblica, senza password: solo quali carte ha un collezionista e quante copie.
// Niente euro, niente spese, niente note, foto o date: solo id carta, copie e i dati stampati della carta.
app.get("/api/pubblica", async (req, res) => {
  if (limit("pub:" + ip(req), 120, 60e3)) return res.status(429).json({ errore: "troppe richieste" });
  try {
    const chi = typeof req.query.chi === "string" ? (await elencoPub()).find(x => x.k === req.query.chi) : null;
    if (req.query.chi && !chi) return res.status(404).json({ errore: "raccolta non trovata" });
    const st = await scorte(chi ? chi.id : OWNER);
    const ids = Object.keys(st).filter(k => st[k] > 0);
    const info = {}, sets = {};
    const base = c => ({ nm: c.nm, n: c.n, s: c.s });
    const k = await pool.query("select data from carte");
    for (const r of k.rows) { const c = r.data.c, s = r.data.set; if (c && st[c.i] > 0) { info[c.i] = base(c); if (s) sets[s.id] = { name: s.name, official: s.official }; } }
    const x = await pool.query("select data from set_extra");
    for (const r of x.rows) { const s = r.data.set; for (const c of r.data.carte || []) if (st[c.i] > 0) { info[c.i] = base(c); sets[s.id] = { name: s.name, official: s.official }; } }
    res.set("Cache-Control", "public, max-age=60");
    res.json({ carte: ids.map(i => ({ i, q: st[i], ...(info[i] || {}) })), sets });
  } catch (err) { console.error("pubblica", err.message); res.status(500).json({ errore: "non disponibile" }); }
});

// condizione della carta: Perfetta, Ottima, Buona, Rovinata, Molto rovinata (decisione del 13/12/2026)
const COND = ["NM", "EX", "GD", "PL", "PO"];
const str = (v, n) => typeof v === "string" ? v.slice(0, n) : undefined;
function pulisci(b) {
  const t = ["entrata", "uscita", "spesa", "incasso"].includes(b?.t) ? b.t : null;
  if (!t) return null;
  const m = { t, d: /^\d{4}-\d\d-\d\d$/.test(b.d) ? b.d : new Date().toISOString().slice(0, 10) };
  const e = Number(b.e); m.e = Number.isFinite(e) && e >= 0 && e <= 100000 ? Math.round(e * 100) / 100 : 0;
  if (t !== "spesa" && t !== "incasso") {
    m.card = str(b.card, 40); if (!m.card) return null;
    m.v = /^[NRH](\.[a-z0-9]{2,20})?$/.test(String(b.v || "")) ? b.v : "N";
    const q = Number(b.q); m.q = Number.isInteger(q) && q >= 1 && q <= 99 ? q : 1;
    m.o = ["Busta", "Acquisto", "Scambio", "Regalo", "Trovata", "Vendita", "Correzione"].includes(b.o) ? b.o : "Busta";
  }
  if (t === "entrata" && COND.includes(b.cs)) m.cs = b.cs;
  if (b.note) m.note = str(b.note, 120);
  if (typeof b.foto === "string" && b.foto.startsWith("data:image/jpeg;base64,") && b.foto.length < 80000) m.foto = b.foto;
  return m;
}

app.post("/api/movimenti", auth, raccolta, async (req, res) => {
  const m = pulisci(req.body);
  if (!m) return res.status(400).json({ errore: "dati non validi" });
  const id = crypto.randomUUID();
  await pool.query("insert into movimenti (id, data, owner) values ($1, $2, $3)", [id, m, req.u]);
  res.json({ id });
});

app.put("/api/movimenti/:id", auth, raccolta, async (req, res) => {
  const id = String(req.params.id).slice(0, 60);
  const old = await pool.query("select data from movimenti where id = $1 and owner = $2", [id, req.u]);
  if (!old.rowCount) return res.status(404).json({ errore: "movimento non trovato" });
  const m = pulisci(req.body);
  if (!m) return res.status(400).json({ errore: "dati non validi" });
  if (!m.foto && old.rows[0].data.foto) m.foto = old.rows[0].data.foto;
  await pool.query("update movimenti set data = $2 where id = $1 and owner = $3", [id, m, req.u]);
  res.json({ ok: true });
});

app.delete("/api/movimenti/:id", auth, raccolta, async (req, res) => {
  await pool.query("delete from movimenti where id = $1 and owner = $2", [String(req.params.id).slice(0, 60), req.u]);
  res.json({ ok: true });
});

// carte "da decidere": foto con le carte possibili, sceglie Gabriel
app.post("/api/dadecidere", auth, raccolta, async (req, res) => {
  const b = req.body || {}, cand = Array.isArray(b.cand) ? b.cand.slice(0, 8).filter(x => x && typeof x.card === "string").map(x => ({ card: x.card.slice(0, 40), v: /^[NRH](\.[a-z0-9]{2,20})?$/.test(String(x.v || "")) ? x.v : undefined })) : [];
  const data = { nota: str(b.nota, 200) || "", letta: str(b.letta, 120) || "", cand };
  if (typeof b.foto === "string" && b.foto.startsWith("data:image/jpeg;base64,") && b.foto.length < 80000) data.foto = b.foto;
  const id = crypto.randomUUID();
  await pool.query("insert into dadecidere (id, owner, data) values ($1, $2, $3)", [id, req.u, data]);
  res.json({ ok: true, id });
});
app.delete("/api/dadecidere/:id", auth, raccolta, async (req, res) => {
  await pool.query("delete from dadecidere where id = $1 and owner = $2", [String(req.params.id).slice(0, 60), req.u]);
  res.json({ ok: true });
});

// carte trovate fuori dal catalogo (altri set): scheda e set salvati per tutti i dispositivi
app.post("/api/carte", auth, async (req, res) => {
  const c = req.body?.c, set = req.body?.set;
  if (!c || typeof c.i !== "string" || !c.i || c.i.length > 40 || !set || typeof set.id !== "string")
    return res.status(400).json({ errore: "carta non valida" });
  const data = { c, set, vv: 2 };
  if (JSON.stringify(data).length > 20000) return res.status(400).json({ errore: "carta troppo grande" });
  await pool.query("insert into carte (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data", [c.i, data]);
  res.json({ ok: true });
});

// catalogo completo di un altro set, scaricato da TCGdex una volta e tenuto sul server
const TCG = "https://api.tcgdex.net/v2/";
async function tcg(path) { const r = await fetch(TCG + path); if (!r.ok) throw new Error("tcgdex " + r.status); return r.json(); }
const LIM_URL = "https://limitlesstcg.nyc3.digitaloceanspaces.com/";
const LIM = { mee: "MEE", mep: "MEP", svp: "SVP", smp: "SMP", "swsh4.5": "SHF", "swsh4.5sv": "SHF", swsh9: "BRS", swsh9tg: "BRS", swsh10: "ASR", swsh10tg: "ASR", swsh11: "LOR", swsh11tg: "LOR", swsh12: "SIT", swsh12tg: "SIT", cel25: "CEL", "swsh12.5": "CRZ", "swsh12.5gg": "CRZ", swshp: "SWSHP", me01: "MEG", me02: "PFL", "me02.5": "ASC", me03: "POR", me04: "CRI", me05: "PBL", me06: "DLR",
  sv01: "SVI", sv02: "PAL", sv03: "OBF", "sv03.5": "MEW", sv04: "PAR", "sv04.5": "PAF", sv05: "TEF", sv06: "TWM", "sv06.5": "SFA", sv07: "SCR", sv08: "SSP", "sv08.5": "PRE", sv09: "JTG", sv10: "DRI", "sv10.5b": "BLK", "sv10.5w": "WHT" };
// 30th Classic Collection: numero TCGdex -> numero Limitless (CC), abbinati per nome il 18/12/2026
const C30 = { "001": "CC2", "002": "CC8", "003": "CC11", "004": "CC20", "005": "CC3", "006": "CC9", "007": "CC5", "008": "CC25", "009": "CC22", "010": "CC13", "011": "CC14", "012": "CC27", "013": "CC24", "014": "CC1", "015": "CC4", "016": "CC19", "017": "CC23", "018": "CC15", "019": "CC16", "020": "CC17", "021": "CC18", "022": "CC12", "023": "CC21", "024": "CC6", "025": "CC10", "026": "CC28", "027": "CC29", "028": "CC26", "029": "CC7", "030": "CC30" };
// pokemontcg.io: codici set diversi da TCGdex
const PTCG_URL = "https://images.pokemontcg.io/";
const PTCG = { "swsh4.5": "swsh45", "swsh4.5sv": "swsh45sv", "swsh12.5": "swsh12pt5", "swsh12.5gg": "swsh12pt5gg", "sv03.5": "sv3pt5", "sv04.5": "sv4pt5", "sv06.5": "sv6pt5", "sv08.5": "sv8pt5", "sm11.5": "sm115", "sm3.5": "sm35", "sm7.5": "sm75" };
// serie e logo dei set, per la pagina Set: da TCGdex, tenuti in memoria. Dati pubblici, niente dati personali.
const SETINFO = new Map();
async function infoSet(id) {
  if (SETINFO.has(id)) return SETINFO.get(id);
  const pm = /^(ja|ko|zh-tw|zh-cn|fr|de|es|pt)\.(.+)$/.exec(id), sid = pm ? pm[2] : id, langs = pm ? [pm[1], "en"] : ["it", "en"];
  const out = { serie: null, serieNome: null, logo: null, uscita: null };
  for (const l of langs) {
    try {
      const st = await tcg(l + "/sets/" + encodeURIComponent(sid));
      if (!out.serie && st.serie) { out.serie = st.serie.id; out.serieNome = st.serie.name; }
      if (!out.uscita && st.releaseDate) out.uscita = st.releaseDate;
      if (!out.logo && st.logo) out.logo = st.logo + ".png";
    } catch {}
    if (out.serie && out.logo) break;
  }
  // alcuni set hanno il logo sul server delle immagini anche se il catalogo non lo dice (es. 30th)
  if (!out.logo && out.serie && !pm) for (const l of ["it", "en"]) {
    const u = `https://assets.tcgdex.net/${l}/${out.serie}/${sid}/logo.png`;
    try { const r = await fetch(u, { method: "HEAD" }); if (r.ok) { out.logo = u; break; } } catch {}
  }
  if (pm) { const LG = { ja: "giapponesi", ko: "coreani", "zh-tw": "cinesi", "zh-cn": "cinesi", fr: "francesi", de: "tedeschi", es: "spagnoli", pt: "portoghesi" }; out.serie = "lingua-" + pm[1].slice(0, 2); out.serieNome = "Set " + LG[pm[1]]; }
  SETINFO.set(id, out); setTimeout(() => SETINFO.delete(id), 24 * 3600e3).unref?.();
  return out;
}
app.get("/api/setinfo", async (req, res) => {
  if (limit("si:" + ip(req), 60, 60e3)) return res.status(429).json({ errore: "troppe richieste" });
  const ids = String(req.query.ids || "").split(",").map(x => x.trim()).filter(x => /^[A-Za-z0-9.\-]{1,40}$/.test(x)).slice(0, 80);
  const out = {};
  for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(async id => { out[id] = await infoSet(id); }));
  res.set("Cache-Control", "public, max-age=3600");
  res.json(out);
});
// immagine di una carta che nel catalogo non ce l'ha: si cerca su TCGdex nella sua lingua, poi in inglese, giapponese e italiano.
// Il risultato (anche "nessuna") resta salvato, cosi TCGdex si interroga una volta sola per carta.
const daRitentare = new Date();
app.get("/api/immagine/:id", auth, async (req, res) => {
  const id = String(req.params.id).slice(0, 80);
  if (!/^[A-Za-z0-9.\-]+$/.test(id)) return res.status(400).json({ errore: "id non valido" });
  const gia = await pool.query("select im from immagini where id = $1 and (im is not null or creato >= $2)", [id, daRitentare]);
  if (gia.rowCount) return res.json({ im: gia.rows[0].im });
  const m = /^(ja|ko|zh-tw|zh-cn|fr|de|es|pt)\.(.+)$/.exec(id), lang = m ? m[1] : "it", tid = m ? m[2] : id;
  let im = null;
  for (const l of [...new Set([lang, "en", "ja", "it"])]) {
    try {
      const d = await tcg(l + "/cards/" + encodeURIComponent(tid));
      // TCGdex a volte indica un'immagine che non esiste: si controlla che il file ci sia davvero
      if (d && d.image && (await fetch(d.image + "/low.webp", { method: "HEAD" })).ok) { im = String(d.image).replace("https://assets.tcgdex.net/", ""); break; }
    } catch {}
  }
  // seconda fonte: archivio immagini di Limitless (carte inglesi), con il codice inglese del set
  if (!im && !m) {
    const k = /^([a-z0-9.]+)-([A-Za-z]*)(\d+)$/.exec(tid), cod = k && LIM[k[1]];
    if (cod) {
      // Limitless numera in modi diversi secondo il set: si provano le forme possibili
      const n = String(Number(k[3])), forme = k[2] ? [k[2] + k[3], k[2] + n, n.padStart(3, "0"), n] : [n.padStart(3, "0"), n];
      for (const f of [...new Set(forme)]) {
        const path = `tpci/${cod}/${cod}_${f}_R_EN_LG.png`;
        try { const r = await fetch(LIM_URL + path, { method: "HEAD" }); if (r.ok) { im = "lim:" + path; break; } } catch {}
      }
    }
  }
  // 30th Celebration (inglese): Limitless 30C, Mew B/G/R e Classic Collection con numeri CC propri
  if (!im && !m) {
    const c30 = /^30th-([A-Z])$/.exec(tid) ? tid.slice(5) : /^30th-c-(\d{3})$/.exec(tid) ? C30[tid.slice(7)] : null;
    if (c30) { const path = `tpci/30C/30C_${c30}_R_EN_LG.png`; try { const r = await fetch(LIM_URL + path, { method: "HEAD" }); if (r.ok) im = "lim:" + path; } catch {} }
  }
  // carte giapponesi: archivio Limitless (tpc), con il codice del set giapponese (es. SV8)
  if (!im && m && lang === "ja") {
    const k = /^([A-Za-z0-9]+)-(\d+)$/.exec(tid);
    if (k) for (const f of [...new Set([k[2].padStart(3, "0"), String(Number(k[2]))])]) {
      const path = `tpc/${k[1]}/${k[1]}_${f}_R_JP_LG.png`;
      try { const r = await fetch(LIM_URL + path, { method: "HEAD" }); if (r.ok) { im = "lim:" + path; break; } } catch {}
    }
  }
  // terza fonte, carte inglesi: archivio immagini di pokemontcg.io (promo, Trainer Gallery, Shiny Vault, Galarian Gallery...)
  if (!im && !m) {
    const k = /^([a-z0-9.]+)-([A-Za-z]*)(\d+)$/.exec(tid);
    if (k) {
      const ps = PTCG[k[1]] || k[1].replace(/^sv0(\d)/, "sv$1").replace(/\.5/, "pt5"), n = String(Number(k[3]));
      for (const f of [...new Set([k[2] + k[3], k[2] + n, n])]) {
        const path = `${ps}/${f}_hires.png`;
        try { const r = await fetch(PTCG_URL + path, { method: "HEAD" }); if (r.ok) { im = "ptcg:" + path; break; } } catch {}
      }
    }
  }
  if (!im) console.log("immagine mancante", id);
  await pool.query("insert into immagini (id, im) values ($1, $2) on conflict (id) do update set im=excluded.im, creato=now() where immagini.im is null", [id, im]);
  res.json({ im });
});
// prezzo di mercato di una carta, solo per curiosita: media delle fonti che lo hanno.
// Cardmarket (euro) e TCGplayer (dollari convertiti in euro col cambio BCE), entrambi letti da TCGdex. Si aggiorna una volta al giorno.
let CAMBIO = { usd: 0.92, giorno: "" };
async function usdEur() {
  const oggi = new Date().toISOString().slice(0, 10);
  if (CAMBIO.giorno !== oggi) { try { const r = await fetch("https://api.frankfurter.dev/v1/latest?from=USD&to=EUR"); const j = await r.json(); if (j.rates?.EUR) CAMBIO = { usd: j.rates.EUR, giorno: oggi }; } catch {} }
  return CAMBIO.usd;
}
function primo(...v) { for (const x of v) if (typeof x === "number" && x > 0) return x; return null; }
app.get("/api/prezzo/:id", auth, async (req, res) => {
  const id = String(req.params.id).slice(0, 80);
  if (!/^[A-Za-z0-9.\-]+$/.test(id)) return res.status(400).json({ errore: "id non valido" });
  const gia = await pool.query("select data from prezzi where id = $1 and creato > now() - interval '24 hours'", [id]);
  if (gia.rowCount) return res.json(gia.rows[0].data);
  const m = /^(ja|ko|zh-tw|zh-cn|fr|de|es|pt)\.(.+)$/.exec(id), tid = m ? m[2] : id, fonti = [];
  for (const l of [...new Set([m ? m[1] : "it", "en"])]) {
    let d; try { d = await tcg(l + "/cards/" + encodeURIComponent(tid)); } catch { continue; }
    const cm = d.pricing?.cardmarket, tp = d.pricing?.tcgplayer;
    const e = cm && primo(cm.trend, cm["trend-holo"], cm.avg30, cm["avg30-holo"], cm.avg, cm["avg-holo"]);
    if (e && !fonti.some(f => f.n === "Cardmarket")) fonti.push({ n: "Cardmarket", eur: e });
    if (tp && !fonti.some(f => f.n === "TCGplayer")) {
      const v = ["normal", "holofoil", "reverse-holofoil", "reverseHolofoil", "1stEditionHolofoil", "unlimitedHolofoil"].map(k => tp[k]).find(x => x && primo(x.marketPrice, x.midPrice));
      if (v) fonti.push({ n: "TCGplayer", eur: Math.round(primo(v.marketPrice, v.midPrice) * (await usdEur()) * 100) / 100 });
    }
    if (fonti.length >= 2) break;
  }
  const data = { eur: fonti.length ? Math.round(fonti.reduce((a, f) => a + f.eur, 0) / fonti.length * 100) / 100 : null, fonti, giorno: new Date().toISOString().slice(0, 10) };
  await pool.query("insert into prezzi (id, data, creato) values ($1, $2, now()) on conflict (id) do update set data = $2, creato = now()", [id, data]);
  res.json(data);
});
function conv(d, pre = "") {
  const cm = (d.pricing || {}).cardmarket || {}, v = d.variants || {};
  const c = { i: pre + d.id, s: pre + d.set.id, n: d.localId, nm: d.name, c: d.category, r: d.rarity, ext: 1 };
  if (d.image) c.im = String(d.image).replace("https://assets.tcgdex.net/", "");
  for (const [k, kk] of [["hp","hp"],["st","stage"],["sx","suffix"],["ev","evolveFrom"],["rt","retreat"],["il","illustrator"],["tt","trainerType"],["et","energyType"],["ef","effect"],["rg","regulationMark"]])
    if (d[kk] != null && d[kk] !== "") c[k] = d[kk];
  if (d.types) c.ty = d.types;
  if (d.attacks) c.at = d.attacks.map(a => [a.name, (a.cost || []).map(x => x[0]).join(""), a.damage, a.effect]);
  if (d.abilities) c.ab = d.abilities.map(a => [a.name, a.effect]);
  if (d.weaknesses) c.wk = d.weaknesses.map(w => (w.type + " " + (w.value || "")).trim()).join(", ");
  if (d.resistances) c.rs = d.resistances.map(w => (w.type + " " + (w.value || "")).trim()).join(", ");
  c.va = [["N", v.normal], ["R", v.reverse], ["H", v.holo]].filter(x => x[1]).map(x => x[0]).join("");
  if (cm.avg != null || cm.trend != null) c.p = [cm.avg, cm.low, cm.trend, cm.avg30, cm["trend-holo"] || null, cm.idProduct];
  const vx = variantiExtra(d); if (vx.length) c.vx = vx;
  return c;
}
function variantiExtra(d){const out=[],seen={};for(const x of d.variants_detailed||[]){if(!x.foil)continue;const t=String(x.type||"").toLowerCase(),b=/reverse/.test(t)?"R":/holo|olograf/.test(t)?"H":/norm/.test(t)?"N":"";if(!b)continue;
    const slug=String(x.foil).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"").slice(0,20),k=b+"."+slug;if(!slug||seen[k])continue;seen[k]=1;
    const cm=(x.pricing||{}).cardmarket||{},pr=cm["trend-holo"]||cm["avg7-holo"]||cm.trend||cm.avg30||cm.low||0;out.push([k,String(x.foil).slice(0,30),pr||0])}return out}
// scarica un set intero da TCGdex e lo salva in set_extra; usato dalla app e dalle importazioni
async function scaricaSet(id) {
    // set di altre lingue: id con prefisso, per esempio ja.SV8a
    const pm = /^(ja|ko|zh-tw|zh-cn|fr|de|es|pt)\.(.+)$/.exec(id), pre = pm ? pm[1] + "." : "", sid = pm ? pm[2] : id;
    let lang = pm ? pm[1] : "it", st;
    if (pm) st = await tcg(lang + "/sets/" + encodeURIComponent(sid));
    else {
      try { st = await tcg("it/sets/" + encodeURIComponent(id)); } catch {}
      if (!st || !(st.cards || []).length) { lang = "en"; st = await tcg("en/sets/" + encodeURIComponent(id)); }
    }
    const lista = st.cards || [], carte = [];
    for (let i = 0; i < lista.length; i += 8) {
      const parte = await Promise.all(lista.slice(i, i + 8).map(x => tcg(lang + "/cards/" + encodeURIComponent(x.id)).then(d => conv(d, pre)).catch(() => ({ i: pre + x.id, s: id, n: x.localId, nm: x.name, ext: 1 }))));
      carte.push(...parte);
    }
    carte.sort((a, b) => String(a.n).localeCompare(String(b.n), undefined, { numeric: true }));
    const cc = st.cardCount || {};
    const data = { set: { id, name: st.name, official: cc.official, total: cc.total || carte.length, releaseDate: st.releaseDate, ext: 1, full: 1 }, carte, vv: 2 };
    await pool.query("insert into set_extra (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data", [id, data]);
    return carte.length;
}
const inCorso = new Set();
app.post("/api/set/:id", auth, async (req, res) => {
  const id = String(req.params.id).slice(0, 40);
  if (!/^[A-Za-z0-9.\-]+$/.test(id)) return res.status(400).json({ errore: "set non valido" });
  const ce = await pool.query("select 1 from set_extra where id = $1", [id]);
  if (ce.rowCount) return res.json({ ok: true, gia: true });
  if (inCorso.has(id)) return res.status(409).json({ errore: "già in preparazione" });
  if (limit("set", 20, 60 * 60e3)) return res.status(429).json({ errore: "troppi set in un'ora" });
  inCorso.add(id);
  try {
    const n = await scaricaSet(id);
    res.json({ ok: true, carte: n });
  } catch (err) {
    console.error("set", id, err.message);
    res.status(502).json({ errore: "set non scaricato" });
  } finally { inCorso.delete(id); }
});

// promo assegnate a un set (es. promo di Fiamme Spettrali): scelta di Gabriel
app.put("/api/assegna/:card", auth, raccolta, async (req, res) => {
  const card = String(req.params.card).slice(0, 40), set = String(req.body?.set || "").slice(0, 40);
  if (!set) { await pool.query("delete from assegna where card = $1 and owner = $2", [card, req.u]); return res.json({ ok: true }); }
  if (!/^[A-Za-z0-9.\-]+$/.test(set)) return res.status(400).json({ errore: "set non valido" });
  await pool.query("insert into assegna (card, set_id, owner) values ($1, $2, $3) on conflict (owner, card) do update set set_id = excluded.set_id", [card, set, req.u]);
  res.json({ ok: true });
});

app.put("/api/desideri/:card", auth, raccolta, async (req, res) => {
  await pool.query("insert into desideri (card, d, owner) values ($1, $2, $3) on conflict (owner, card) do nothing", [String(req.params.card).slice(0, 40), new Date().toISOString().slice(0, 10), req.u]);
  res.json({ ok: true });
});
app.delete("/api/desideri/:card", auth, raccolta, async (req, res) => {
  await pool.query("delete from desideri where card = $1 and owner = $2", [String(req.params.card).slice(0, 40), req.u]);
  res.json({ ok: true });
});

const PROMPT = `Questa e la foto di una carta del gioco di carte Pokemon, di qualsiasi set e lingua.
Leggi solo cio che e stampato, con attenzione al numero piccolo in basso a sinistra: se non lo leggi con certezza lascialo vuoto, non indovinarlo.
Rispondi subito e soltanto con un oggetto JSON, senza spiegazioni prima o dopo:
{"nome":"nome della carta come stampato, per esempio Charizard-ex","pv":"punti vita stampati in alto a destra, solo il numero","numero":"numero in basso, per esempio 013","totale":"numero dopo la barra, per esempio 094","sigla":"sigla del set stampata vicino al numero, per esempio PFL","variante":"normale, reverse o olografica; se lo sfondo lucido ha un motivo ripetuto scrivi anche quale, per esempio reverse poke ball, reverse master ball, reverse love ball, reverse energia, olografica cosmo","lingua":"lingua in cui e stampata la carta: it, en, ja, fr, de, es, pt, zh, ko o altro","nome_it":"solo se la carta non e in italiano o inglese: il nome italiano della carta se lo conosci con certezza, altrimenti vuoto"}
Il nome scrivilo esattamente come stampato, nella sua scrittura originale (per esempio in giapponese con kana e kanji).
Se non e una carta Pokemon rispondi {"errore":"non e una carta"}.`;

app.post("/api/scan", auth, async (req, res) => {
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ errore: "chiave Claude non impostata" });
  if (req.admin) return res.status(400).json({ errore: "l'amministratore non ha una raccolta" });
  if (limit("scan:" + req.u, req.owner ? 120 : 40, 60 * 60e3)) return res.status(429).json({ errore: "troppe scansioni in un'ora" });
  if (!req.owner && req.utente.scansioni >= FREE_SCANS) return res.status(402).json({ errore: "scansioni gratuite finite" });
  const img = String(req.body?.image || "").replace(/^data:image\/jpeg;base64,/, "");
  if (!img || img.length > 7e6) return res.status(400).json({ errore: "foto mancante o troppo grande" });
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1200, messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } },
        { type: "text", text: PROMPT } ] }] }),
    });
    const j = await r.json();
    if (!r.ok) { console.error("anthropic", r.status, j?.error?.type); return res.status(502).json({ errore: "riconoscimento non riuscito" }); }
    const text = (j.content || []).filter(c => c.type === "text").map(c => c.text).join("");
    const s = text.indexOf("{"), e = text.lastIndexOf("}");
    if (s < 0 || e <= s) { console.error("scan senza json", j.stop_reason, text.slice(0, 200).replace(/\s+/g, " ")); return res.json({ errore: "illeggibile" }); }
    const out = JSON.parse(text.slice(s, e + 1));
    console.log("scan", JSON.stringify({ nome: out.nome, pv: out.pv, numero: out.numero, totale: out.totale, sigla: out.sigla }));
    if (!req.owner) await pool.query("update utenti set scansioni = scansioni + 1 where id = $1", [req.u]);
    res.json(out);
  } catch (err) {
    console.error("scan", err.message);
    res.status(502).json({ errore: "riconoscimento non riuscito" });
  }
});

// una volta: aggiorna set e carte gia salvati con le varianti speciali (Poke Ball, Master Ball...)
async function rinnova() {
  const pause = ms => new Promise(r => setTimeout(r, ms));
  try {
    const sets = await pool.query("select id, data from set_extra where coalesce((data->>'vv')::int, 0) < 2");
    for (const row of sets.rows) {
      const id = row.id, pm = /^(ja|ko|zh-tw|zh-cn|fr|de|es|pt)\.(.+)$/.exec(id), pre = pm ? pm[1] + "." : "", sid = pm ? pm[2] : id;
      const old = row.data.carte || [], lang = pm ? pm[1] : (String((old.find(c => c.im) || {}).im || "it/").slice(0, 2));
      const carte = [];
      for (let i = 0; i < old.length; i += 6) {
        carte.push(...await Promise.all(old.slice(i, i + 6).map(c => tcg(lang + "/cards/" + encodeURIComponent(String(c.i).slice(pre.length))).then(d => conv(d, pre)).catch(() => c))));
        await pause(200);
      }
      await pool.query("update set_extra set data = $2 where id = $1", [id, { ...row.data, carte, vv: 2 }]);
      console.log("rinnovato set", id, carte.filter(c => c.vx).length, "con varianti speciali");
    }
    const cs = await pool.query("select id, data from carte where coalesce((data->>'vv')::int, 0) < 2");
    for (const row of cs.rows) {
      const c = row.data.c || {}, pm = /^(ja|ko|zh-tw|zh-cn|fr|de|es|pt)\.(.+)$/.exec(c.i || ""), pre = pm ? pm[1] + "." : "";
      const lang = pm ? pm[1] : String(c.im || "it/").slice(0, 2);
      try { const n = conv(await tcg(lang + "/cards/" + encodeURIComponent(String(c.i).slice(pre.length))), pre); if (c.nl) n.nl = c.nl;
        await pool.query("update carte set data = $2 where id = $1", [row.id, { ...row.data, c: n, vv: 2 }]); } catch {}
      await pause(150);
    }
    console.log("rinnovo varianti finito");
  } catch (err) { console.error("rinnova", err.message); }
}
// Il processo web esegue soltanto letture alla partenza. Operazioni di manutenzione esplicite.
async function avvia() {
  const operazione = process.argv[2];
  if (operazione) {
    if (operazione === "--schema") await schema();
    else if (operazione === "--importa") await importa();
    else if (operazione === "--rinnova") await rinnova();
    else throw new Error("operazione non riconosciuta");
    await pool.end();
    return;
  }
  await pool.query("select id, stato, email, codice from utenti limit 0");
  const server = app.listen(PORT, process.env.CARTE_BIND || "0.0.0.0", () => {
    console.log("carte-gabriel api su porta " + server.address().port);
  });
}
avvia().catch(() => { console.error("Avvio o manutenzione non riusciti"); process.exit(1); });
