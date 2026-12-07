// API dell'app Carte di Gabriel (bedinburgh.net/carte). Railway, progetto CARTE-GABRIEL.
// Variabili: DATABASE_URL, APP_PASSWORD, ANTHROPIC_API_KEY, MODEL, ALLOWED_ORIGINS, PORT.
import express from "express";
import pg from "pg";
import crypto from "crypto";

const PORT = Number(process.env.PORT || 8080);
const ORIGINS = (process.env.ALLOWED_ORIGINS || "https://bedinburgh.net,https://www.bedinburgh.net").split(",").map(s => s.trim());
const MODEL = process.env.MODEL || "claude-sonnet-5-5";
const PASS = process.env.APP_PASSWORD || "";
const SECRET = crypto.createHash("sha256").update("carte|" + PASS + "|" + (process.env.DATABASE_URL || "")).digest();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function init() {
  await pool.query(`create table if not exists movimenti (id text primary key, data jsonb not null, creato timestamptz not null default now())`);
  await pool.query(`create table if not exists desideri (card text primary key, d text not null)`);
  await pool.query(`create table if not exists assegna (card text primary key, set_id text not null)`);
  await pool.query(`create table if not exists set_extra (id text primary key, data jsonb not null, creato timestamptz default now())`);
  await pool.query(`create table if not exists carte (id text primary key, data jsonb not null, creato timestamptz default now())`);
  await pool.query(`create table if not exists importazioni (nome text primary key, esito jsonb, creato timestamptz default now())`);
  await importa();
}

// importazioni una tantum dai file seed-*.json: ogni file gira una volta sola.
// Porta ogni carta e variante almeno al numero di copie del file, contando cio che e gia registrato:
// cosi una carta gia inserita a mano non viene contata due volte.
async function importa() {
  const fs = await import("fs");
  const files = fs.readdirSync(new URL(".", import.meta.url)).filter(f => /^seed-.*\.json$/.test(f)).sort();
  for (const f of files) {
    const s = JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
    const gia = await pool.query("select 1 from importazioni where nome = $1", [s.nome]);
    if (gia.rowCount) continue;
    const m = await pool.query("select data from movimenti");
    const st = {};
    for (const r of m.rows) { const d = r.data; if (!d.card) continue; const k = d.card + "|" + (d.v || "N"); st[k] = (st[k] || 0) + (d.t === "entrata" ? 1 : -1) * (d.q || 1); }
    let aggiunte = 0, gia_presenti = 0;
    const client = await pool.connect();
    try {
      await client.query("begin");
      for (const c of s.carte) {
        const ora = Math.max(0, st[c.card + "|" + c.v] || 0), manca = c.q - ora;
        gia_presenti += Math.min(ora, c.q);
        if (manca <= 0) continue;
        const data = { t: "entrata", d: s.d, e: 0, card: c.card, v: c.v, q: manca, o: "Busta", note: s.note };
        await client.query("insert into movimenti (id, data) values ($1, $2)", [crypto.randomUUID(), data]);
        aggiunte += manca;
      }
      const esito = { aggiunte, gia_presenti, voci: s.carte.length };
      await client.query("insert into importazioni (nome, esito) values ($1, $2)", [s.nome, esito]);
      await client.query("commit");
      console.log("importazione", s.nome, JSON.stringify(esito));
    } catch (err) { await client.query("rollback"); console.error("importazione", s.nome, err.message); }
    finally { client.release(); }
  }
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "8mb" }));
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && ORIGINS.includes(o)) {
    res.set("Access-Control-Allow-Origin", o);
    res.set("Vary", "Origin");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// limiti semplici per indirizzo
const hits = new Map();
function limit(key, max, ms) {
  const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < ms);
  h.push(now); hits.set(key, h);
  return h.length > max;
}
const ip = req => (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();

// token firmato, valido 180 giorni
function sign(exp) { return crypto.createHmac("sha256", SECRET).update(String(exp)).digest("base64url"); }
function token() { const exp = Date.now() + 180 * 864e5; return exp + "." + sign(exp); }
function valid(t) {
  const [exp, s] = String(t || "").split(".");
  if (!exp || !s || Number(exp) < Date.now()) return false;
  const a = Buffer.from(s), b = Buffer.from(sign(exp));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function auth(req, res, next) {
  if (!PASS) return res.status(503).json({ errore: "password non impostata" });
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!valid(t)) return res.status(401).json({ errore: "accesso richiesto" });
  next();
}

app.get("/health", (req, res) => res.json({ ok: true }));

app.post("/api/login", (req, res) => {
  if (limit("login:" + ip(req), 10, 15 * 60e3)) return res.status(429).json({ errore: "troppi tentativi, riprova tra 15 minuti" });
  if (!PASS) return res.status(503).json({ errore: "password non impostata" });
  const a = crypto.createHash("sha256").update(String(req.body?.password || "")).digest();
  const b = crypto.createHash("sha256").update(PASS).digest();
  if (!crypto.timingSafeEqual(a, b)) return res.status(401).json({ errore: "password sbagliata" });
  res.json({ token: token() });
});

app.get("/api/stato", auth, async (req, res) => {
  const m = await pool.query("select id, data from movimenti order by creato");
  const w = await pool.query("select card from desideri");
  const k = await pool.query("select data from carte");
  const x = await pool.query("select data from set_extra");
  const a = await pool.query("select card, set_id from assegna");
  res.json({ movimenti: m.rows.map(r => ({ ...r.data, _id: r.id })), desideri: w.rows.map(r => r.card), carte: k.rows.map(r => r.data), sets: x.rows.map(r => r.data), assegna: Object.fromEntries(a.rows.map(r => [r.card, r.set_id])) });
});

// vista pubblica, senza password: solo quali carte ha Gabriel e quante copie.
// Niente euro, niente spese, niente note, foto o date: solo id carta, copie e i dati stampati della carta.
app.get("/api/pubblica", async (req, res) => {
  if (limit("pub:" + ip(req), 120, 60e3)) return res.status(429).json({ errore: "troppe richieste" });
  try {
    const m = await pool.query("select data from movimenti");
    const st = {};
    for (const r of m.rows) { const d = r.data; if (!d.card) continue; st[d.card] = (st[d.card] || 0) + (d.t === "entrata" ? 1 : -1) * (d.q || 1); }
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

const str = (v, n) => typeof v === "string" ? v.slice(0, n) : undefined;
function pulisci(b) {
  const t = ["entrata", "uscita", "spesa"].includes(b?.t) ? b.t : null;
  if (!t) return null;
  const m = { t, d: /^\d{4}-\d\d-\d\d$/.test(b.d) ? b.d : new Date().toISOString().slice(0, 10) };
  const e = Number(b.e); m.e = Number.isFinite(e) && e >= 0 && e <= 100000 ? Math.round(e * 100) / 100 : 0;
  if (t !== "spesa") {
    m.card = str(b.card, 40); if (!m.card) return null;
    m.v = ["N", "R", "H"].includes(b.v) ? b.v : "N";
    const q = Number(b.q); m.q = Number.isInteger(q) && q >= 1 && q <= 99 ? q : 1;
    m.o = ["Busta", "Acquisto", "Scambio", "Regalo", "Trovata", "Vendita", "Correzione"].includes(b.o) ? b.o : "Busta";
  }
  if (b.note) m.note = str(b.note, 120);
  if (typeof b.foto === "string" && b.foto.startsWith("data:image/jpeg;base64,") && b.foto.length < 80000) m.foto = b.foto;
  return m;
}

app.post("/api/movimenti", auth, async (req, res) => {
  const m = pulisci(req.body);
  if (!m) return res.status(400).json({ errore: "dati non validi" });
  const id = crypto.randomUUID();
  await pool.query("insert into movimenti (id, data) values ($1, $2)", [id, m]);
  res.json({ id });
});

app.put("/api/movimenti/:id", auth, async (req, res) => {
  const id = String(req.params.id).slice(0, 60);
  const old = await pool.query("select data from movimenti where id = $1", [id]);
  if (!old.rowCount) return res.status(404).json({ errore: "movimento non trovato" });
  const m = pulisci(req.body);
  if (!m) return res.status(400).json({ errore: "dati non validi" });
  if (!m.foto && old.rows[0].data.foto) m.foto = old.rows[0].data.foto;
  await pool.query("update movimenti set data = $2 where id = $1", [id, m]);
  res.json({ ok: true });
});

app.delete("/api/movimenti/:id", auth, async (req, res) => {
  await pool.query("delete from movimenti where id = $1", [String(req.params.id).slice(0, 60)]);
  res.json({ ok: true });
});

// carte trovate fuori dal catalogo (altri set): scheda e set salvati per tutti i dispositivi
app.post("/api/carte", auth, async (req, res) => {
  const c = req.body?.c, set = req.body?.set;
  if (!c || typeof c.i !== "string" || !c.i || c.i.length > 40 || !set || typeof set.id !== "string")
    return res.status(400).json({ errore: "carta non valida" });
  const data = { c, set };
  if (JSON.stringify(data).length > 20000) return res.status(400).json({ errore: "carta troppo grande" });
  await pool.query("insert into carte (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data", [c.i, data]);
  res.json({ ok: true });
});

// catalogo completo di un altro set, scaricato da TCGdex una volta e tenuto sul server
const TCG = "https://api.tcgdex.net/v2/";
async function tcg(path) { const r = await fetch(TCG + path); if (!r.ok) throw new Error("tcgdex " + r.status); return r.json(); }
function conv(d) {
  const cm = (d.pricing || {}).cardmarket || {}, v = d.variants || {};
  const c = { i: d.id, s: d.set.id, n: d.localId, nm: d.name, c: d.category, r: d.rarity, ext: 1 };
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
  return c;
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
    let lang = "it", st;
    try { st = await tcg("it/sets/" + encodeURIComponent(id)); } catch {}
    if (!st || !(st.cards || []).length) { lang = "en"; st = await tcg("en/sets/" + encodeURIComponent(id)); }
    const lista = st.cards || [], carte = [];
    for (let i = 0; i < lista.length; i += 8) {
      const parte = await Promise.all(lista.slice(i, i + 8).map(x => tcg(lang + "/cards/" + encodeURIComponent(x.id)).then(conv).catch(() => ({ i: x.id, s: id, n: x.localId, nm: x.name, ext: 1 }))));
      carte.push(...parte);
    }
    carte.sort((a, b) => String(a.n).localeCompare(String(b.n), undefined, { numeric: true }));
    const cc = st.cardCount || {};
    const data = { set: { id, name: st.name, official: cc.official, total: cc.total || carte.length, releaseDate: st.releaseDate, ext: 1, full: 1 }, carte };
    await pool.query("insert into set_extra (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data", [id, data]);
    res.json({ ok: true, carte: carte.length });
  } catch (err) {
    console.error("set", id, err.message);
    res.status(502).json({ errore: "set non scaricato" });
  } finally { inCorso.delete(id); }
});

// promo assegnate a un set (es. promo di Fiamme Spettrali): scelta di Gabriel
app.put("/api/assegna/:card", auth, async (req, res) => {
  const card = String(req.params.card).slice(0, 40), set = String(req.body?.set || "").slice(0, 40);
  if (!set) { await pool.query("delete from assegna where card = $1", [card]); return res.json({ ok: true }); }
  if (!/^[A-Za-z0-9.\-]+$/.test(set)) return res.status(400).json({ errore: "set non valido" });
  await pool.query("insert into assegna (card, set_id) values ($1, $2) on conflict (card) do update set set_id = excluded.set_id", [card, set]);
  res.json({ ok: true });
});

app.put("/api/desideri/:card", auth, async (req, res) => {
  await pool.query("insert into desideri (card, d) values ($1, $2) on conflict (card) do nothing", [String(req.params.card).slice(0, 40), new Date().toISOString().slice(0, 10)]);
  res.json({ ok: true });
});
app.delete("/api/desideri/:card", auth, async (req, res) => {
  await pool.query("delete from desideri where card = $1", [String(req.params.card).slice(0, 40)]);
  res.json({ ok: true });
});

const PROMPT = `Questa e la foto di una carta del gioco di carte Pokemon, di qualsiasi set e lingua.
Leggi solo cio che e stampato, con attenzione al numero piccolo in basso a sinistra: se non lo leggi con certezza lascialo vuoto, non indovinarlo.
Rispondi subito e soltanto con un oggetto JSON, senza spiegazioni prima o dopo:
{"nome":"nome della carta come stampato, per esempio Charizard-ex","pv":"punti vita stampati in alto a destra, solo il numero","numero":"numero in basso, per esempio 013","totale":"numero dopo la barra, per esempio 094","sigla":"sigla del set stampata vicino al numero, per esempio PFL","variante":"normale o reverse o olografica"}
Se non e una carta Pokemon rispondi {"errore":"non e una carta"}.`;

app.post("/api/scan", auth, async (req, res) => {
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ errore: "chiave Claude non impostata" });
  if (limit("scan", 120, 60 * 60e3)) return res.status(429).json({ errore: "troppe scansioni in un'ora" });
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
    res.json(out);
  } catch (err) {
    console.error("scan", err.message);
    res.status(502).json({ errore: "riconoscimento non riuscito" });
  }
});

init().then(() => app.listen(PORT, () => console.log("carte-gabriel api su porta " + PORT)))
  .catch(err => { console.error("avvio", err.message); process.exit(1); });
