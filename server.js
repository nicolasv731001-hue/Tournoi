'use strict';
/* Tournoi Pro — serveur temps réel (Node ≥ 18, aucune dépendance).
   - Stocke chaque tournoi (JSON) et le diffuse en direct (SSE) aux écrans / spectateurs.
   - L'écran de contrôle est la source de vérité : il envoie l'état complet, le serveur diffuse seulement les différences. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const ASSETS = typeof __ASSETS !== 'undefined' ? __ASSETS : null; // rempli par build-single.js
const PORT = +process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || __dirname;
const PUB = __dirname;
const NOT_PUBLIC = new Set(['server.js', 'server-unique.js', 'build-single.js', 'engine.test.js', 'server.test.js', 'e2e.test.js', 'check.js']);
const CTRL_PART = /^control\.\d+-[A-Za-z0-9-]+\.js$/; // sources de control.js (assemblées à la volée)
const ctrlParts = () => { try { return fs.readdirSync(PUB).filter((f) => CTRL_PART.test(f)).sort((a, b) => parseInt(a.split('.')[1], 10) - parseInt(b.split('.')[1], 10)); } catch (e) { return []; } };
const PUBLIC_RE = /^[A-Za-z0-9_-]+\.(html|css|js|webmanifest)$/;
const MAX_BODY = 3 * 1024 * 1024;
const KEEP_DAYS = +process.env.KEEP_DAYS || 90;

function loadEngine() {
  if (ASSETS) { const m = { exports: {} }; new Function('module', 'exports', ASSETS['engine.js'])(m, m.exports); return m.exports; }
  return require('./engine.js');
}
const TP = loadEngine();

try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) { console.warn('Dossier de données indisponible :', e.message); }

/* ---------- Sauvegarde automatique vers un dépôt GitHub PRIVÉ (optionnelle) ----------
   Variables : BACKUP_GITHUB_REPO=compte/depot  BACKUP_GITHUB_TOKEN=…  (BACKUP_BRANCH=main, BACKUP_DIR=sauvegardes, BACKUP_MIN_SEC=20)
   Les fichiers contiennent les clés d'accès des tournois : le dépôt DOIT être privé (l'envoi est refusé s'il est public). */
const BK = { repo: process.env.BACKUP_GITHUB_REPO || '', token: process.env.BACKUP_GITHUB_TOKEN || '', branch: process.env.BACKUP_BRANCH || 'main',
  dir: (process.env.BACKUP_DIR || 'sauvegardes').replace(/^\/+|\/+$/g, ''), api: process.env.BACKUP_API || 'https://api.github.com',
  every: Math.max(1, +process.env.BACKUP_EVERY_MIN || 5), minGap: Math.max(5, +process.env.BACKUP_MIN_SEC || 20) * 1000, lastRun: 0, last: 0, err: '', sent: 0, sha: new Map(), hash: new Map(), dirty: new Set(), del: new Set(), priv: null, privAt: 0, busy: false };
BK.on = !!(BK.repo && BK.token && /^[\w.-]+\/[\w.-]+$/.test(BK.repo));
const BK_FILE = /^(tournoi|evenement)_[A-Za-z0-9]+\.json$|^(vapid|clubs_perso)\.json$/;
function ghReq(method, urlPath, body, raw) {
  return new Promise((resolve, reject) => {
    const u = new URL(BK.api.replace(/\/+$/, '') + urlPath), lib = u.protocol === 'http:' ? http : require('https');
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const r = lib.request({ method, hostname: u.hostname, port: u.port || (u.protocol === 'http:' ? 80 : 443), path: u.pathname + u.search, timeout: 20000,
      headers: Object.assign({ Authorization: 'Bearer ' + BK.token, 'User-Agent': 'tournoi-pro-backup', Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) }, (res) => {
      const ch = []; res.on('data', (c) => ch.push(c)); res.on('end', () => { const b = Buffer.concat(ch); resolve({ status: res.statusCode, body: raw && res.statusCode === 200 ? b : (() => { try { return JSON.parse(b.toString('utf8') || 'null'); } catch (e) { return null; } })() }); });
    });
    r.on('timeout', () => r.destroy(new Error('délai dépassé'))); r.on('error', reject);
    if (data) r.write(data); r.end();
  });
}
const gitSha = (buf) => crypto.createHash('sha1').update('blob ' + buf.length + '\0').update(buf).digest('hex');
const bkPath = (f) => '/repos/' + BK.repo + '/contents/' + BK.dir + '/' + f;
async function bkIsPrivate() {
  if (BK.priv !== null && Date.now() - BK.privAt < 600e3) return BK.priv;
  const r = await ghReq('GET', '/repos/' + BK.repo);
  if (r.status !== 200 || !r.body) throw new Error(r.status === 404 ? 'dépôt introuvable ou jeton sans accès' : r.status === 401 ? 'jeton refusé' : 'GitHub a répondu ' + r.status);
  BK.priv = r.body.private === true; BK.privAt = Date.now(); return BK.priv;
}
async function bkList() {
  const r = await ghReq('GET', bkPath('').replace(/\/$/, '') + '?ref=' + encodeURIComponent(BK.branch));
  if (r.status === 404) return [];
  if (r.status !== 200 || !Array.isArray(r.body)) throw new Error('liste impossible (' + r.status + ')');
  return r.body.filter((x) => x.type === 'file' && BK_FILE.test(x.name));
}
function bkSoon(ms) {
  if (!BK.on) return; clearTimeout(BK.tm);
  const wait = ms != null ? ms : Math.max(2500, BK.minGap - (Date.now() - BK.lastRun));
  BK.tm = setTimeout(bkFlush, wait); if (BK.tm.unref) BK.tm.unref();
}
function bkMark(file) { if (BK.on && BK_FILE.test(file)) { BK.dirty.add(file); BK.del.delete(file); bkSoon(); } }
function bkRemove(file) { if (BK.on && BK_FILE.test(file)) { BK.del.add(file); BK.dirty.delete(file); } }
async function bkPut(file) {
  const fp = path.join(DATA_DIR, file); let buf; try { buf = fs.readFileSync(fp); } catch (e) { return; }
  const h = gitSha(buf); if (BK.sha.get(file) === h) return;
  const put = async (sha) => ghReq('PUT', bkPath(file), Object.assign({ message: 'Sauvegarde ' + file, content: buf.toString('base64'), branch: BK.branch }, sha ? { sha } : {}));
  let r = await put(BK.sha.get(file));
  if (r.status === 409 || r.status === 422) { const g = await ghReq('GET', bkPath(file) + '?ref=' + encodeURIComponent(BK.branch)); r = await put(g.status === 200 && g.body ? g.body.sha : undefined); }
  if (r.status !== 200 && r.status !== 201) throw new Error('envoi de ' + file + ' refusé (' + r.status + ')');
  BK.sha.set(file, r.body && r.body.content ? r.body.content.sha : h); BK.sent++;
}
async function bkDelete(file) {
  let sha = BK.sha.get(file);
  if (!sha) { const g = await ghReq('GET', bkPath(file) + '?ref=' + encodeURIComponent(BK.branch)); if (g.status !== 200 || !g.body) return; sha = g.body.sha; }
  const r = await ghReq('DELETE', bkPath(file), { message: 'Suppression ' + file, sha, branch: BK.branch });
  if (r.status !== 200 && r.status !== 404) throw new Error('suppression refusée (' + r.status + ')');
  BK.sha.delete(file);
}
async function bkFlush() {
  if (!BK.on || BK.busy) return; BK.busy = true; BK.lastRun = Date.now();
  try {
    if (!BK.sha.size && !BK.listed) { for (const x of await bkList()) BK.sha.set(x.name, x.sha); BK.listed = true; }
    if (!(await bkIsPrivate())) { BK.err = 'Le dépôt de sauvegarde est PUBLIC : passez-le en privé (les clés d’accès y sont enregistrées). Aucun envoi.'; return; }
    for (const f of [...BK.dirty]) { BK.dirty.delete(f); try { await bkPut(f); } catch (e) { BK.dirty.add(f); throw e; } }
    for (const f of [...BK.del]) { BK.del.delete(f); try { await bkDelete(f); } catch (e) { BK.del.add(f); throw e; } }
    BK.last = Date.now(); BK.err = '';
  } catch (e) { BK.err = e.message || String(e); } finally { BK.busy = false; if (BK.dirty.size || BK.del.size) bkSoon(BK.err ? 60000 : undefined); }
}
/* Restauration au démarrage (disque vide) : exécutée dans un processus séparé pour rester synchrone avant le chargement des tournois */
function bkRestoreMain() {
  const https = require('https'), http = require('http'), fs = require('fs'), path = require('path'), E = process.env;
  const repo = E.BACKUP_GITHUB_REPO, token = E.BACKUP_GITHUB_TOKEN, br = E.BACKUP_BRANCH || 'main', dir = (E.BACKUP_DIR || 'sauvegardes').replace(/^\/+|\/+$/g, ''), api = (E.BACKUP_API || 'https://api.github.com').replace(/\/+$/, ''), dd = E.DATA_DIR;
  const get = (p, raw) => new Promise((res, rej) => { const u = new URL(api + p); const q = (u.protocol === 'http:' ? http : https).request({ hostname: u.hostname, port: u.port || (u.protocol === 'http:' ? 80 : 443), path: u.pathname + u.search, timeout: 20000, headers: { Authorization: 'Bearer ' + token, 'User-Agent': 'tournoi-pro-backup', Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => res({ s: r.statusCode, b: Buffer.concat(c) })); }); q.on('timeout', () => q.destroy(new Error('délai'))); q.on('error', rej); q.end(); });
  (async () => {
    const l = await get('/repos/' + repo + '/contents/' + dir + '?ref=' + encodeURIComponent(br));
    if (l.s !== 200) { console.log('Restauration GitHub : rien à restaurer (' + l.s + ')'); return; }
    let n = 0;
    for (const x of JSON.parse(l.b.toString('utf8'))) {
      if (x.type !== 'file' || !/^(tournoi|evenement)_[A-Za-z0-9]+\.json$|^(vapid|clubs_perso)\.json$/.test(x.name)) continue;
      const f = path.join(dd, x.name); if (fs.existsSync(f)) continue;
      const g = await get('/repos/' + repo + '/contents/' + dir + '/' + x.name + '?ref=' + encodeURIComponent(br), true);
      if (g.s === 200) { fs.writeFileSync(f, g.b); n++; }
    }
    console.log('Restauration GitHub : ' + n + ' fichier(s) remis en place');
  })().then(() => process.exit(0)).catch((e) => { console.log('Restauration GitHub impossible : ' + e.message); process.exit(0); });
}
if (BK.on) {
  let empty = true; try { empty = !fs.readdirSync(DATA_DIR).some((f) => /^tournoi_[A-Za-z0-9]+\.json$/.test(f)); } catch (e) { /* */ }
  if (empty) { try { require('child_process').execFileSync(process.execPath, ['-e', '(' + bkRestoreMain.toString() + ')()'], { env: Object.assign({}, process.env, { DATA_DIR }), stdio: 'inherit', timeout: 60000 }); } catch (e) { console.log('Restauration GitHub interrompue :', e.message); } }
}

// Instantanés récents (révision → JSON) : sert de base à la fusion quand deux animateurs enregistrent en même temps
const SNAP_MAX = 30, SNAP_BYTES = 6e6;
function snapRev(t) {
  if (!t.snaps) t.snaps = new Map();
  const js = JSON.stringify(t.state); t.snaps.set(t.rev, js);
  let total = 0; for (const v of t.snaps.values()) total += v.length;
  for (const k of t.snaps.keys()) { if (t.snaps.size <= SNAP_MAX && total <= SNAP_BYTES) break; if (t.snaps.size <= 2) break; total -= t.snaps.get(k).length; t.snaps.delete(k); }
}

/* ---------- Maintien éveillé pendant un tournoi ----------
   L'offre gratuite de Render endort le serveur après ~15 min sans visite. Tant qu'un tournoi est EN COURS (démarré, ni terminé ni clôturé,
   modifié depuis moins de 14 h), le serveur s'appelle lui-même toutes les 5 minutes sur son adresse publique. Il s'arrête tout seul à la fin. */
const KA = { url: (process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, ''), every: Math.max(1, +process.env.KEEPALIVE_MIN || 5), last: 0, count: 0, err: '', active: false };
function kaActive() {
  const now = Date.now();
  for (const t of T.values()) { const st = t.state || {}; if (st.phase && st.phase !== 'setup' && st.phase !== 'done' && !(st.meta && st.meta.closed) && now - (t.updated || 0) < 14 * 3600e3) return true; }
  return false;
}
async function kaTick(force) {
  KA.active = kaActive();
  if ((!KA.active && !force) || !KA.url) return;
  try {
    const r = await fetch(KA.url + '/api/health?ka=1', { headers: { 'User-Agent': 'tournoi-pro-keepalive' }, signal: AbortSignal.timeout(20000) });
    KA.last = Date.now(); KA.count++; KA.err = r.ok ? '' : 'réponse ' + r.status;
  } catch (e) { KA.err = String(e.message || e).slice(0, 120); }
}

/* ---------- Stockage ---------- */
// t.keys : clés d'animateurs / arbitres · t.inbox : inscriptions · t.reports : scores saisis par les capitaines · t.social : pronostics, votes, photos
function mkT(id, token, state, rev, o) {
  o = o || {};
  const t = { id, token, state, rev: rev || 1, updated: o.updated || Date.now(), clients: new Set(), timer: null,
    keys: o.keys || [], inbox: o.inbox || [], reports: o.reports || {}, social: o.social || { preds: {}, votes: {}, photos: [] }, push: o.push || {}, log: o.log || [], pin: o.pin || '', lastEv: (state && state.event && state.event.id) || '' };
  ensureCodes(t); if (state) snapRev(t); return t;
}
const T = new Map(); // id -> { id, token, state, rev, clients:Set, updated, timer }
const CODE_ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans I, L, O, 0, 1 (confusions)
const mkCode = (n) => Array.from(crypto.randomBytes(n), (b) => CODE_ALPHA[b % CODE_ALPHA.length]).join('');
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const capCode = (t, teamId) => Array.from(crypto.createHmac('sha256', t.token).update('capcode:' + teamId).digest().subarray(0, 5), (b) => CODE_ALPHA[b % CODE_ALPHA.length]).join('');
function ensureCodes(t) {
  if (!/^[A-Z2-9]{8}$/.test(t.pin || '')) t.pin = mkCode(8);
  const used = new Set();
  (t.keys || []).forEach((k) => { if (!/^[A-Z2-9]{5}$/.test(k.code || '') || used.has(k.code)) { do { k.code = mkCode(5); } while (used.has(k.code)); } used.add(k.code); });
}
const ID_RE = /^[A-Za-z0-9]{4,12}$/;
const TOKEN_RE = /^[A-Za-z0-9]{10,64}$/;

(function loadAll() {
  let n = 0;
  try {
    for (const f of fs.readdirSync(DATA_DIR)) {
      if (!/^tournoi_[A-Za-z0-9]+\.json$/.test(f)) continue;
      try {
        const o = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
        if (!o.id || !o.state) continue;
        if (Date.now() - (o.updated || 0) > KEEP_DAYS * 864e5) { fs.unlinkSync(path.join(DATA_DIR, f)); continue; }
        T.set(o.id, mkT(o.id, o.token, o.state, o.rev || 0, o));
        n++;
      } catch (e) { if (process.env.TP_DEBUG) console.error("chargement", f, e.message); /* fichier corrompu : ignoré */ }
    }
  } catch (e) { /* pas de dossier */ }
  console.log(`${n} tournoi(s) rechargé(s)`);
})();

function save(t, now) {
  const write = () => {
    t.timer = null;
    const file = path.join(DATA_DIR, 'tournoi_' + t.id + '.json');
    const tmp = file + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify({ id: t.id, token: t.token, state: t.state, rev: t.rev, updated: t.updated, keys: t.keys, inbox: t.inbox, reports: t.reports, social: t.social, push: t.push, log: t.log, pin: t.pin })); fs.renameSync(tmp, file); bkMark('tournoi_' + t.id + '.json'); } catch (e) { /* disque indisponible : on garde en mémoire */ }
  };
  if (now) { if (t.timer) clearTimeout(t.timer); return write(); }
  if (!t.timer) t.timer = setTimeout(write, 800);
}

const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
function newId() {
  for (;;) {
    let s = '';
    const b = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) s += ALPHA[b[i] % ALPHA.length];
    if (!T.has(s)) return s;
  }
}
const safeEq = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };

/* ---------- Diffusion ---------- */
function send(res, event, data) { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
function broadcast(t, event, data, onlyRole) { for (const c of t.clients) { if (onlyRole && c.role !== onlyRole) continue; try { send(c.res, event, data); } catch (e) { /* client parti */ } } }
function presence(t) {
  const p = { control: 0, display: 0, watch: 0, field: 0, referee: 0 };
  for (const c of t.clients) p[c.role] = (p[c.role] || 0) + 1;
  return p;
}
function schedulePresence(t) {
  if (t.presTimer) return;
  t.presTimer = setTimeout(() => { t.presTimer = null; broadcast(t, 'presence', presence(t)); }, 1200);
}

/* ---------- HTTP utilitaires ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function json(res, obj, code) { const b = JSON.stringify(obj); res.writeHead(code || 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(b); }
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error('trop gros')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('JSON invalide')); } });
    req.on('error', reject);
  });
}
function lanUrls() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const k in ifs) for (const a of ifs[k] || []) if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${PORT}`);
  return out;
}

const ACACHE = new Map(); // fichier statique → { stamp, body, gz, etag }
function sendAsset(res, rel, req) {
  rel = rel.replace(/^\/+/, '');
  if (!PUBLIC_RE.test(rel) || NOT_PUBLIC.has(rel) || CTRL_PART.test(rel)) { res.writeHead(404); return res.end('Introuvable'); }
  const ext = path.extname(rel).toLowerCase();
  let stamp, load;
  if (ASSETS) { if (!(rel in ASSETS)) { res.writeHead(404); return res.end('Introuvable'); } stamp = 'a'; load = () => Buffer.from(ASSETS[rel]); }
  else if (rel === 'control.js' && ctrlParts().length) { // control.js est assemblé depuis control.1-….js, control.2-….js, …
    const ps = ctrlParts().map((f) => path.join(PUB, f));
    try { stamp = ps.map((f) => { const s = fs.statSync(f); return s.mtimeMs + ':' + s.size; }).join('|'); } catch (e) { res.writeHead(404); return res.end('Introuvable'); }
    load = () => Buffer.from(ps.map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
  } else {
    const file = path.normalize(path.join(PUB, rel)); let stt;
    try { stt = fs.statSync(file); } catch (e) { res.writeHead(404); return res.end('Introuvable'); }
    if (!file.startsWith(PUB + path.sep) || stt.isDirectory()) { res.writeHead(404); return res.end('Introuvable'); }
    stamp = stt.mtimeMs + ':' + stt.size; load = () => fs.readFileSync(file);
  }
  let c = ACACHE.get(rel);
  if (!c || c.stamp !== stamp) {
    const body = load(), textual = /\.(html|css|js|webmanifest)$/.test(rel);
    c = { stamp, body, gz: textual && body.length > 600 ? require('zlib').gzipSync(body, { level: 9 }) : null, etag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' };
    ACACHE.set(rel, c);
  }
  const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: c.etag, Vary: 'Accept-Encoding' };
  if (req && req.headers['if-none-match'] === c.etag) { res.writeHead(304, h); return res.end(); }
  if (c.gz && req && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; h['Content-Length'] = c.gz.length; res.writeHead(200, h); return res.end(c.gz); }
  h['Content-Length'] = c.body.length; res.writeHead(200, h); res.end(c.body);
}

const PAGES = { e: 'event.html', c: 'control.html', d: 'display.html', w: 'watch.html', r: 'report.html', a: 'referee.html', k: 'captain.html', i: 'register.html', f: 'field.html', p: 'print.html' };

// Nettoyage : tournois inactifs depuis plus de 120 jours
function purgeOld() {
  const lim = Date.now() - 120 * 864e5;
  for (const [id, t] of T) if ((t.updated || 0) < lim && !t.clients.size) { T.delete(id); try { fs.unlinkSync(path.join(DATA_DIR, 'tournoi_' + id + '.json')); } catch (e) { /* */ } bkRemove('tournoi_' + id + '.json'); }
}
setInterval(purgeOld, 6 * 3600e3).unref(); setTimeout(purgeOld, 5000).unref();
const saneState = (st) => Array.isArray(st.teams || []) && (st.teams || []).length <= 256 && (st.matches || []).length <= 4000 && (st.ties || []).length <= 800 && (st.announcements || []).length <= 200 && (st.feed || []).length <= 200 && (st.history || []).length <= 200 && (st.wall || []).length <= 200;


/* ---------- Événements multi-catégories (U9, U10, U11…) ---------- */
const EV = new Map();
(function () {
  try { for (const f of fs.readdirSync(DATA_DIR)) { if (!/^evenement_[A-Za-z0-9]+\.json$/.test(f)) continue; try { const o = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')); if (o.id) EV.set(o.id, o); } catch (e) { /* */ } } } catch (e) { /* */ }
})();
const saveEv = (e) => { try { const f = path.join(DATA_DIR, 'evenement_' + e.id + '.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(e)); fs.renameSync(f + '.tmp', f); bkMark('evenement_' + e.id + '.json'); } catch (x) { /* */ } };
function addCategory(ev, label, state) {
  const id = newId(), token = crypto.randomBytes(12).toString('hex');
  state.id = id; state.meta = state.meta || {}; state.meta.event = ev.id; state.meta.category = label;
  const t = mkT(id, token, state, 1); T.set(id, t); save(t, true);
  const c = { tid: id, token, label }; ev.cats.push(c); return c;
}
function eventView(ev, admin) {
  return { id: ev.id, name: ev.name, cats: ev.cats.map((c) => {
    const t = T.get(c.tid); if (!t) return null; const S = t.state;
    const ms = S.matches.filter((m) => !m.bye && m.a && m.b);
    const row = (m) => ({ id: m.id, t: m.t, field: m.field, fieldName: TP.fieldName(S, m.field), a: TP.sideName(S, m, 'a'), b: TP.sideName(S, m, 'b'), sc: m.status === 'scheduled' ? null : TP.effScore(m, S) });
    return Object.assign({ tid: c.tid, label: c.label, name: S.meta.name, stage: TP.stage(S), teams: S.teams.length, accent: S.meta.accent, regOpen: !!(S.settings.regOpen && S.phase === 'setup'),
      live: ms.filter((m) => m.status === 'live').map(row), next: ms.filter((m) => m.status === 'scheduled').sort(TP.sortByTime).slice(0, 4).map(row), done: ms.filter((m) => m.status === 'done').length, total: ms.length }, admin ? { token: c.token } : {});
  }).filter(Boolean) };
}
async function eventApi(req, res, u) {
  const p = u.pathname, method = req.method;
  if (p === '/api/event' && method === 'POST') {
    if (!canCreate(req)) return json(res, { error: 'Connexion organisateur requise.', login: true }, 401);
    if (limited(req, 'event', 6, 3600e3)) return json(res, { error: 'Trop de créations, réessayez plus tard.' }, 429);
    if (EV.size >= 500 || T.size >= 2000) return json(res, { error: 'Serveur plein.' }, 503);
    const b = await readBody(req), name = clean(b.name, 60) || 'Mon événement';
    const sts = Array.isArray(b.states) ? b.states.slice(0, 12) : [];
    if (!sts.length || !sts.every((x) => x && typeof x.label === 'string' && x.state && typeof x.state === 'object' && saneState(x.state))) return json(res, { error: 'catégories invalides' }, 400);
    let id; do { id = newId(); } while (EV.has(id) || T.has(id));
    const ev = { id, token: crypto.randomBytes(12).toString('hex'), name, cats: [], created: Date.now() };
    sts.forEach((x) => addCategory(ev, clean(x.label, 30) || 'Catégorie', x.state));
    EV.set(id, ev); saveEv(ev);
    return json(res, { id, token: ev.token, cats: ev.cats });
  }
  const m = /^\/api\/event\/([A-Za-z0-9]+)(?:\/(cat|apply))?$/.exec(p);
  if (!m) return json(res, { error: 'introuvable' }, 404);
  const ev = EV.get(m[1]); if (!ev) return json(res, { error: 'Événement introuvable' }, 404);
  const key = req.headers['x-token'] || '', admin = TOKEN_RE.test(key) && safeEq(ev.token, key);
  if (m[2] === 'apply' && method === 'POST') {
    if (!admin) return json(res, { error: 'clé refusée' }, 403);
    const b = await readBody(req), g = b.settings || {}, mt = b.meta || {}, th = clean(b.theme, 20);
    const hhmm = (v, d) => (/^\d{1,2}:\d{2}$/.test(String(v)) ? String(v) : d);
    const num = (v, lo, hi, d) => { v = parseInt(v, 10); return isNaN(v) ? d : Math.min(hi, Math.max(lo, v)); };
    const fields = Array.isArray(g.fields) ? g.fields.map((x) => clean(x, 30)).filter(Boolean).slice(0, 12) : null;
    let n = 0;
    ev.cats.forEach((c) => {
      const t = T.get(c.tid); if (!t) return;
      commit(t, (S) => {
        if (g.startTime != null) S.settings.startTime = hhmm(g.startTime, S.settings.startTime);
        if (g.lunchStart != null) S.settings.lunchStart = hhmm(g.lunchStart, S.settings.lunchStart);
        if (g.matchMin != null) S.settings.matchMin = num(g.matchMin, 1, 240, S.settings.matchMin);
        if (g.koMin != null) S.settings.koMin = num(g.koMin, 0, 240, S.settings.koMin || 0);
        if (g.finalMin != null) S.settings.finalMin = num(g.finalMin, 0, 240, S.settings.finalMin || 0);
        if (g.periods != null) S.settings.periods = num(g.periods, 1, 10, S.settings.periods || 1);
        if (g.koPer != null) S.settings.koPer = num(g.koPer, 0, 10, S.settings.koPer || 0);
        if (g.finalPer != null) S.settings.finalPer = num(g.finalPer, 0, 10, S.settings.finalPer || 0);
        if (g.breakMin != null) S.settings.breakMin = num(g.breakMin, 0, 120, S.settings.breakMin);
        if (g.lunchMin != null) S.settings.lunchMin = num(g.lunchMin, 0, 240, S.settings.lunchMin);
        if (g.date != null) S.settings.date = clean(g.date, 10);
        if (fields && fields.length) S.settings.fields = fields.slice();
        if (mt.location != null) S.meta.location = clean(mt.location, 60);
        if (mt.organizer != null) S.meta.organizer = clean(mt.organizer, 60);
        if (/^#[0-9a-fA-F]{6}$/.test(mt.accent || '')) S.meta.accent = mt.accent;
        if (th) { S.display.theme = th; S.public.theme = th; }
        if (Array.isArray(b.sponsors)) S.display.sponsors = b.sponsors.map((x) => clean(x, 40000)).filter((x) => x && (!/^(https?:|data:)/.test(x) || TP.safeLogo(x) || !/^(https?:|data:)/.test(x))).slice(0, 30);
        if (b.sponsorBand != null) S.display.sponsorBand = !!b.sponsorBand;
        if (S.phase !== 'setup' && S.matches.some((x) => x.status === 'scheduled')) TP.reschedule(S, TP.parseT(S.settings.startTime));
      }, 'event'); n++;
    });
    return json(res, { ok: true, applied: n });
  }
  if (m[2] === 'cat' && method === 'POST') {
    if (!admin) return json(res, { error: 'clé refusée' }, 403);
    if (ev.cats.length >= 12) return json(res, { error: 'Maximum 12 catégories.' }, 400);
    const b = await readBody(req);
    if (!b.state || !saneState(b.state)) return json(res, { error: 'état invalide' }, 400);
    const c = addCategory(ev, clean(b.label, 30) || 'Catégorie', b.state); saveEv(ev);
    return json(res, { cat: c });
  }
  if (method === 'GET') return json(res, Object.assign({ admin }, eventView(ev, admin)));
  return json(res, { error: 'introuvable' }, 404);
}

/* ---------- Bibliothèque de clubs ----------
   clubs.js : liste livrée avec l'appli (lecture seule). clubs_perso.json : clubs et logos ajoutés par les animateurs, communs à tous les tournois, sauvegardés avec eux. */
const CLUBS_FILE = path.join(DATA_DIR, 'clubs_perso.json'), CLUBS_MAX = 15000, CLUBS_BYTES = 12e6, CLUB_LOGO_MAX = 30000;
const CLUBS = new Map(); let clubsSize = 0, clubsAll = null;
try { JSON.parse(fs.readFileSync(CLUBS_FILE, 'utf8')).forEach((c) => { if (c && c.id && c.nom) { CLUBS.set(c.id, c); clubsSize += JSON.stringify(c).length; } }); } catch (e) { /* aucun ajout */ }
const CLUBS_BASE = (() => { try { const s = ASSETS ? ASSETS['clubs.js'] : fs.readFileSync(path.join(PUB, 'clubs.js'), 'utf8'), i = s.indexOf('['  , s.indexOf('CLUBS_BASE =')); return JSON.parse(s.slice(i, s.lastIndexOf(']') + 1)).map((r) => ({ nom: r[0], dep: r[1], logo: r[4] || '' })); } catch (e) { console.warn('Bibliothèque de clubs illisible :', e.message); return []; } })();
const clubKeyOf = (c) => TP.clubNorm(c.nom) + '|' + TP.clubNorm(c.dep);
const clubLogoOk = (v) => (typeof v === 'string' && v.length <= CLUB_LOGO_MAX && /^data:/.test(v) ? TP.safeLogo(v) : '');
function clubLogo(name, club) {
  if (!clubsAll) { const m = new Map(CLUBS_BASE.map((c) => [clubKeyOf(c), c])); CLUBS.forEach((c) => { const o = m.get(clubKeyOf(c)); m.set(clubKeyOf(c), { nom: c.nom, dep: c.dep, logo: c.logo || (o && o.logo) || '' }); }); clubsAll = [...m.values()]; }
  const c = TP.clubFind(clubsAll, name, club); return c ? c.logo : '';
}
function saveClubs() { clubsAll = null; try { fs.writeFileSync(CLUBS_FILE + '.tmp', JSON.stringify([...CLUBS.values()])); fs.renameSync(CLUBS_FILE + '.tmp', CLUBS_FILE); bkMark('clubs_perso.json'); return true; } catch (e) { console.warn('Bibliothèque de clubs non enregistrée :', e.message); return false; } }
async function clubsApi(req, res, u) {
  const p = u.pathname, lg = /^\/api\/clubs\/logo\/([a-f0-9]{12})$/.exec(p);
  if (lg && req.method === 'GET') {
    const c = CLUBS.get(lg[1]), m = c && /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(c.logo || ''); if (!m) { res.writeHead(404); return res.end(); }
    const b = Buffer.from(m[2], 'base64'); res.writeHead(200, { 'Content-Type': m[1], 'Content-Length': b.length, 'Cache-Control': 'public, max-age=604800' }); return res.end(b);
  }
  if (p === '/api/clubs' && req.method === 'GET') return json(res, { clubs: [...CLUBS.values()].map((c) => ({ id: c.id, nom: c.nom, dep: c.dep, niv: c.niv, ville: c.ville, l: c.logo ? c.ts : 0 })) });
  if (req.method !== 'POST' || (p !== '/api/clubs' && p !== '/api/clubs/del')) return json(res, { error: 'introuvable' }, 404);
  if (!canCreate(req)) return json(res, { error: 'Réservé aux animateurs.' }, 403);
  const b = await readBody(req);
  if (p === '/api/clubs/del') { const c = CLUBS.get(String(b.id)); if (!c) return json(res, { error: 'introuvable' }, 404); clubsSize -= JSON.stringify(c).length; CLUBS.delete(c.id); return json(res, { ok: saveClubs() }); }
  let n = 0, bad = 0, full = false;
  for (const x of (Array.isArray(b.clubs) ? b.clubs : []).slice(0, 2000)) {
    const nom = clean(x && x.nom, 60), dep = clean(x && x.dep, 40); if (nom.length < 2 || !TP.clubNorm(nom)) { bad++; continue; }
    const id = crypto.createHash('sha1').update(clubKeyOf({ nom, dep })).digest('hex').slice(0, 12), old = CLUBS.get(id);
    const c = { id, nom, dep, niv: clean(x.niv, 40) || (old && old.niv) || '', ville: clean(x.ville, 40) || (old && old.ville) || '', logo: clubLogoOk(x.logo) || (old && old.logo) || '', ts: Date.now() };
    if (x.logo && !clubLogoOk(x.logo)) bad++;
    const d = JSON.stringify(c).length - (old ? JSON.stringify(old).length : 0);
    if ((!old && CLUBS.size >= CLUBS_MAX) || clubsSize + d > CLUBS_BYTES) { full = true; break; }
    CLUBS.set(id, c); clubsSize += d; n++;
  }
  if (n && !saveClubs()) return json(res, { error: 'Enregistrement impossible sur le serveur.' }, 500);
  if (full) return json(res, { error: 'La bibliothèque est pleine.', saved: n }, 413);
  return json(res, { ok: true, saved: n, refused: bad });
}

/* ---------- API ---------- */
async function api(req, res, u) {
  const p = u.pathname, method = req.method;
  if (p === '/api/event' || p.startsWith('/api/event/')) return eventApi(req, res, u);
  if (p === '/api/clubs' || p.startsWith('/api/clubs/')) return clubsApi(req, res, u);
  if (p === '/api/health') return json(res, { ok: true, tournaments: T.size, up: Math.round(process.uptime()) });
  if (p === '/api/orga/keepalive' && method === 'POST') { if (!orgaSession(req)) return json(res, { error: 'Connectez-vous d’abord.' }, 401); await kaTick(true); return json(res, { url: KA.url, last: KA.last, count: KA.count, err: KA.err || (KA.url ? '' : 'Adresse publique inconnue (variable RENDER_EXTERNAL_URL ou KEEPALIVE_URL).') }); }
  if (p === '/api/push/key') return json(res, { key: VAPID.pub });
  if (p === '/api/push/pending') {
    const q = pendingPush.get(u.searchParams.get('e') || '') || [];
    const m = q.shift();
    return json(res, m || { title: 'Tournoi', body: 'Nouveau résultat', url: '/' });
  }
  if (p === '/api/info') return json(res, { lan: lanUrls(), port: PORT });


  if (p === '/api/orga' && method === 'GET') return json(res, { mode: ORGA_ENV || ORGA ? 'login' : 'setup', ok: orgaSession(req), user: orgaSession(req) ? orgaUser() : '', env: !!ORGA_ENV });
  if (p === '/api/orga/setup' && method === 'POST') {
    if (ORGA_ENV || ORGA) return json(res, { error: 'Un compte organisateur existe déjà.' }, 403);
    if (limited(req, 'orga', 10, 900e3)) return json(res, { error: 'Trop d’essais, réessayez dans quelques minutes.' }, 429);
    const b = await readBody(req), user = clean(b.user, 40), pass = String(b.pass || '');
    if (user.length < 3) return json(res, { error: 'Identifiant : 3 caractères minimum.' }, 400);
    if (pass.length < 8 || pass.length > 200) return json(res, { error: 'Mot de passe : 8 caractères minimum.' }, 400);
    const salt = crypto.randomBytes(16);
    ORGA = { user, salt: salt.toString('hex'), hash: crypto.scryptSync(pass, salt, 32).toString('hex'), secret: crypto.randomBytes(32).toString('hex'), ts: Date.now() };
    try { fs.writeFileSync(ORGA_FILE, JSON.stringify(ORGA), { mode: 0o600 }); } catch (e) { /* disque en lecture seule : le compte vivra jusqu'au redémarrage */ }
    orgaSetCookie(req, res, true); return json(res, { ok: true, user });
  }
  if (p === '/api/orga/login' && method === 'POST') {
    if (limited(req, 'orga', 10, 900e3)) return json(res, { error: 'Trop d’essais, réessayez dans quelques minutes.' }, 429);
    const b = await readBody(req);
    if (!orgaKey() || !orgaCheck(b.user, b.pass)) { await new Promise((r) => setTimeout(r, 600)); return json(res, { error: 'Identifiant ou mot de passe incorrect.' }, 401); }
    orgaSetCookie(req, res, true); return json(res, { ok: true, user: orgaUser() });
  }
  if (p === '/api/orga/backup') { // état de la sauvegarde GitHub + test réel (écriture d'un fichier-témoin, envoi de tout, relecture)
    if (!orgaSession(req)) return json(res, { error: 'Connectez-vous d’abord.' }, 401);
    const link = BK.on ? 'https://github.com/' + BK.repo + '/tree/' + encodeURIComponent(BK.branch) + '/' + BK.dir : '';
    const base = { configured: BK.on, repo: BK.on ? BK.repo : '', branch: BK.branch, dir: BK.dir, link, last: BK.last, err: BK.err, pending: BK.dirty.size + BK.del.size, sent: BK.sent, tournaments: T.size, hasRepo: !!BK.repo, hasToken: !!BK.token, keep: { url: KA.url, every: KA.every, active: kaActive(), last: KA.last, count: KA.count, err: KA.err } };
    if (method === 'GET') return json(res, base);
    if (method !== 'POST') return json(res, { error: 'méthode' }, 405);
    if (limited(req, 'bktest', 12, 600e3)) return json(res, { error: 'Trop de tests, patientez quelques minutes.' }, 429);
    const steps = [], ok = (t, d) => steps.push({ ok: true, t, d: d || '' }), ko = (t, d) => { steps.push({ ok: false, t, d: d || '' }); return json(res, Object.assign(base, { steps, success: false })); };
    if (!BK.repo || !BK.token) return ko('Variables Render', 'BACKUP_GITHUB_REPO et BACKUP_GITHUB_TOKEN ne sont pas toutes les deux renseignées' + (BK.repo ? '' : ' (dépôt manquant)') + (BK.token ? '' : ' (jeton manquant)') + '.');
    if (!BK.on) return ko('Nom du dépôt', 'BACKUP_GITHUB_REPO doit être de la forme compte/depot (ici : « ' + BK.repo + ' »).');
    ok('Variables Render', 'dépôt ' + BK.repo + ', branche ' + BK.branch);
    try {
      const r = await ghReq('GET', '/repos/' + BK.repo);
      if (r.status === 401) return ko('Jeton GitHub', 'Jeton refusé ou expiré : recréez-le (compte GitHub n° 2) et remplacez BACKUP_GITHUB_TOKEN.');
      if (r.status === 404 || !r.body) return ko('Dépôt GitHub', 'Dépôt introuvable avec ce jeton : vérifiez le nom exact (compte/depot) et que le jeton a bien accès à CE dépôt (Repository access).');
      if (r.status !== 200) return ko('Dépôt GitHub', 'GitHub a répondu ' + r.status + '.');
      ok('Jeton et dépôt', 'accès au dépôt confirmé');
      if (r.body.private !== true) return ko('Dépôt privé', 'Le dépôt est PUBLIC : passez-le en privé (Settings → Danger zone → Change visibility). Les clés d’accès des tournois y sont enregistrées, aucun envoi tant qu’il est public.');
      ok('Dépôt privé', 'oui');
      BK.priv = true; BK.privAt = Date.now();
      const stamp = new Date().toISOString(), file = '_test-connexion.txt', pth = bkPath(file);
      const g = await ghReq('GET', pth + '?ref=' + encodeURIComponent(BK.branch));
      if (g.status === 404 && g.body && /branch/i.test(String(g.body.message || ''))) return ko('Branche', 'La branche « ' + BK.branch + ' » n’existe pas : ajoutez un fichier README au dépôt, ou changez BACKUP_BRANCH.');
      const w = await ghReq('PUT', pth, Object.assign({ message: 'Test de connexion Tournoi Pro', content: Buffer.from('Test de connexion Tournoi Pro : ' + stamp + '\n').toString('base64'), branch: BK.branch }, g.status === 200 && g.body ? { sha: g.body.sha } : {}));
      if (w.status === 403 || w.status === 404) return ko('Écriture', 'Écriture refusée (' + w.status + ') : le jeton doit avoir la permission « Contents : Read and write » sur ce dépôt' + (w.status === 404 ? ', et la branche « ' + BK.branch + ' » doit exister' : '') + '.');
      if (w.status !== 200 && w.status !== 201) return ko('Écriture', 'GitHub a répondu ' + w.status + (w.body && w.body.message ? ' : ' + w.body.message : '') + '.');
      ok('Écriture d’un fichier-témoin', BK.dir + '/' + file);
      for (const f of fs.readdirSync(DATA_DIR)) bkMark(f);
      for (const x of T.values()) save(x, true);
      await bkFlush();
      if (BK.err) return ko('Envoi des tournois', BK.err);
      ok('Envoi des tournois', T.size + ' tournoi(s) sur le serveur');
      const files = await bkList(); BK.sha.clear(); files.forEach((x) => BK.sha.set(x.name, x.sha)); BK.listed = true;
      ok('Relecture sur GitHub', files.length + ' fichier(s) de sauvegarde présent(s) dans le dépôt');
      return json(res, Object.assign(base, { steps, success: true, remoteFiles: files.length, last: BK.last, sent: BK.sent, pending: BK.dirty.size + BK.del.size, testUrl: w.body && w.body.content ? w.body.content.html_url : link }));
    } catch (e) { return ko('Connexion à GitHub', 'Impossible de joindre GitHub : ' + (e.message || e)); }
  }
  if (p === '/api/orga/logout' && method === 'POST') { orgaSetCookie(req, res, false); return json(res, { ok: true }); }
  if (p === '/api/orga/password' && method === 'POST') {
    if (!orgaSession(req)) return json(res, { error: 'Connectez-vous d’abord.' }, 401);
    if (ORGA_ENV) return json(res, { error: 'Le mot de passe est défini par la variable ORGA_MDP du serveur : modifiez-la là-bas.' }, 400);
    const b = await readBody(req), pass = String(b.pass || '');
    if (!orgaCheck(orgaUser(), b.old)) return json(res, { error: 'Ancien mot de passe incorrect.' }, 403);
    if (pass.length < 8 || pass.length > 200) return json(res, { error: 'Nouveau mot de passe : 8 caractères minimum.' }, 400);
    const salt = crypto.randomBytes(16); ORGA.salt = salt.toString('hex'); ORGA.hash = crypto.scryptSync(pass, salt, 32).toString('hex'); ORGA.secret = crypto.randomBytes(32).toString('hex');
    try { fs.writeFileSync(ORGA_FILE, JSON.stringify(ORGA), { mode: 0o600 }); } catch (e) { /* */ }
    orgaSetCookie(req, res, true); return json(res, { ok: true });
  }

  if (p === '/api/create' && method === 'POST') {
    if (!canCreate(req)) return json(res, { error: 'Connexion organisateur requise.', login: true }, 401);
    if (limited(req, 'create', 12, 3600e3)) return json(res, { error: 'Trop de créations, réessayez plus tard.' }, 429);
    if (T.size >= 2000) return json(res, { error: 'Serveur plein.' }, 503);
    const body = await readBody(req);
    if (!body.state || typeof body.state !== 'object') return json(res, { error: 'état manquant' }, 400);
    if (!saneState(body.state)) return json(res, { error: 'état trop volumineux ou invalide' }, 400);
    const id = newId(), token = crypto.randomBytes(12).toString('hex');
    body.state.id = id;
    const t = mkT(id, token, body.state, 1);
    T.set(id, t); save(t, true);
    return json(res, { id, token });
  }

  if (p === '/api/import' && method === 'POST') { // restauration d'une sauvegarde complète (nouveau tournoi, mêmes clés d'accès)
    if (!canCreate(req)) return json(res, { error: 'Connexion organisateur requise.', login: true }, 401);
    if (limited(req, 'create', 12, 3600e3)) return json(res, { error: 'Trop de créations, réessayez plus tard.' }, 429);
    if (T.size >= 2000) return json(res, { error: 'Serveur plein.' }, 503);
    const b = await readBody(req), st = b.format === 'tournoi-pro' ? b.state : b;
    if (!st || typeof st !== 'object' || !Array.isArray(st.matches) || !st.settings || !saneState(st)) return json(res, { error: 'fichier invalide ou trop volumineux' }, 400);
    const id = newId(), token = crypto.randomBytes(12).toString('hex'), full = b.format === 'tournoi-pro';
    st.id = id; st.meta = st.meta || {}; delete st.event; delete st.meta.event;
    const t = mkT(id, token, st, 1, full ? { keys: Array.isArray(b.keys) ? b.keys.filter((k) => k && TOKEN_RE.test(k.key || '') && ['admin', 'ref'].includes(k.role)).slice(0, 200) : [], inbox: Array.isArray(b.inbox) ? b.inbox.slice(0, 500) : [], reports: b.reports && typeof b.reports === 'object' ? b.reports : {}, social: b.social && b.social.preds ? b.social : undefined, log: Array.isArray(b.log) ? b.log.slice(-400) : [] } : {});
    T.set(id, t); save(t, true);
    return json(res, { id, token });
  }

  const sm = /^\/api\/t\/([A-Za-z0-9]+)\/([a-z]+)(?:\.csv)?(?:\/([A-Za-z0-9_.-]+))?$/.exec(p);
  if (sm && sm[2] !== 'stream') {
    const tt = T.get(sm[1]);
    if (!tt) return json(res, { error: 'Tournoi introuvable' }, 404);
    return subApi(req, res, u, tt, sm[2], sm[3]);
  }
  const m = /^\/api\/t\/([A-Za-z0-9]+)(\/stream)?$/.exec(p);
  if (!m) return json(res, { error: 'introuvable' }, 404);
  const id = m[1];
  const t = T.get(id);

  if (m[2]) { // flux temps réel
    if (!t || method !== 'GET') return json(res, { error: 'tournoi introuvable' }, 404);
    if (t.clients.size >= 600) return json(res, { error: 'Trop de connexions' }, 503);
    const role = ['control', 'display', 'watch', 'preview', 'field', 'referee'].includes(u.searchParams.get('role')) ? u.searchParams.get('role') : 'watch';
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    const c = { res, role };
    t.clients.add(c);
    send(res, 'state', { rev: t.rev, state: t.state, serverTime: Date.now(), presence: presence(t) });
    if (t.state.meta.closed && role !== 'control' && role !== 'display') { setTimeout(() => { try { res.end(); } catch (e) { /* */ } t.clients.delete(c); }, 300); return; }
    const hb = setInterval(() => { try { res.write(': ♥\n\n'); } catch (e) { /* fermé */ } }, 15000);
    req.on('close', () => { clearInterval(hb); t.clients.delete(c); schedulePresence(t); });
    schedulePresence(t);
    return;
  }

  if (method === 'GET') {
    if (!t) return json(res, { error: 'Tournoi introuvable' }, 404);
    return json(res, { state: t.state, rev: t.rev, serverTime: Date.now(), presence: presence(t) });
  }

  if (method === 'PUT') {
    if (!ID_RE.test(id)) return json(res, { error: 'identifiant invalide' }, 400);
    const token = req.headers['x-token'] || '';
    if (!TOKEN_RE.test(token)) return json(res, { error: 'clé invalide' }, 401);
    let state = await readBody(req);
    if (!state || typeof state !== 'object' || !Array.isArray(state.matches) || !state.settings || !saneState(state)) return json(res, { error: 'état invalide ou trop volumineux' }, 400);
    state.id = id; state.meta = state.meta || {};
    if (!t) { // recréation (serveur redémarré sans disque persistant) : le contrôle renvoie sa copie locale
      const nt = mkT(id, token, state, 1);
      T.set(id, nt); snapRev(nt); save(nt);
      return json(res, { rev: 1, created: true });
    }
    const who = authOf(t, token);
    if (!who || (who.role !== 'full' && who.role !== 'admin')) return json(res, { error: 'clé refusée' }, 403);
    const wasClosed = !!t.state.meta.closed;
    // Conflit d'édition : l'animateur est parti d'une révision plus ancienne que celle du serveur → fusion à trois voies
    let merged = false, conflicts = 0;
    const baseRev = parseInt(req.headers['x-base-rev'], 10) || 0;
    if (baseRev && baseRev < t.rev) {
      const snap = t.snaps && t.snaps.get(baseRev);
      if (snap) {
        try {
          const r = TP.merge(JSON.parse(snap), state, t.state);
          if (r.state && Array.isArray(r.state.matches) && r.state.settings && saneState(r.state)) { r.state.id = id; r.state.meta = r.state.meta || {}; state = r.state; merged = true; conflicts = r.conflicts; }
        } catch (e) { /* repli : le dernier gagne */ }
      }
    }
    const patch = TP.diff(t.state, state);
    if (!patch) return json(res, { rev: t.rev, merged, conflicts });
    logDiff(t, t.state, state, (who.role === 'full' ? 'Animateur' : 'Co-animateur' + (who.label ? ' ' + who.label : '')) + (merged ? ' (fusion)' : ''));
    const base = t.rev;
    t.rev++; t.state = state; t.updated = Date.now(); snapRev(t);
    // si fusionné, l'émetteur doit aussi recevoir le résultat (by vide) ; sinon il ignore son propre patch
    broadcast(t, 'patch', { base, rev: t.rev, patch, by: merged ? '' : (req.headers['x-client'] || ''), serverTime: Date.now() });
    save(t); pushCheck(t);
    if (!wasClosed && state.meta.closed) { t.push = {}; t.callSent = {}; setTimeout(() => { for (const c of [...t.clients]) if (c.role !== 'control' && c.role !== 'display') { try { c.res.end(); } catch (e) { /* */ } t.clients.delete(c); } schedulePresence(t); }, 900); }
    return json(res, { rev: t.rev, merged, conflicts });
  }

  if (method === 'DELETE') {
    if (!t) return json(res, { ok: true });
    if (!safeEq(t.token, req.headers['x-token'] || '')) return json(res, { error: 'clé refusée' }, 403);
    broadcast(t, 'gone', {});
    for (const c of t.clients) { try { c.res.end(); } catch (e) { /* */ } }
    T.delete(id);
    try { fs.unlinkSync(path.join(DATA_DIR, 'tournoi_' + id + '.json')); } catch (e) { /* */ }
    bkRemove('tournoi_' + id + '.json');
    return json(res, { ok: true });
  }
  return json(res, { error: 'méthode non supportée' }, 405);
}


/* ---------- Notifications push (Web Push, VAPID, sans charge utile) ---------- */
const https = require('https');
let VAPID = null;
(function () {
  const f = path.join(DATA_DIR, 'vapid.json');
  try { VAPID = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { /* */ }
  if (!VAPID) {
    const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const j = kp.publicKey.export({ format: 'jwk' });
    VAPID = { pub: Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url'), priv: kp.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64') };
    try { fs.writeFileSync(f, JSON.stringify(VAPID)); } catch (e) { /* disque en lecture seule : clés régénérées au prochain démarrage */ }
  }
})();
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com'];
const PUSH_OK = (e) => { try { const u = new URL(e); return u.protocol === 'https:' && e.length <= 600 && !u.port && !u.username && PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h)); } catch (x) { return false; } };
const pendingPush = new Map(); // hash -> [{title, body, url}]
function vapidHeader(aud) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = b64({ typ: 'JWT', alg: 'ES256' }) + '.' + b64({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:contact@example.com' });
  const key = crypto.createPrivateKey({ key: Buffer.from(VAPID.priv, 'base64'), format: 'der', type: 'pkcs8' });
  const sig = crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `vapid t=${data}.${sig}, k=${VAPID.pub}`;
}
function sendPush(t, h, p) {
  try {
    const u = new URL(p.sub.endpoint);
    const rq = https.request({ method: 'POST', hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, headers: { Authorization: vapidHeader(u.origin), TTL: '120', Urgency: 'high', 'Content-Length': '0' }, timeout: 8000 }, (r) => {
      r.resume(); if (r.statusCode === 404 || r.statusCode === 410) { delete t.push[h]; save(t); }
    });
    rq.on('error', () => {}); rq.on('timeout', () => rq.destroy()); rq.end();
  } catch (e) { /* */ }
}
function pushCheck(t) {
  const ev = t.state.event;
  if (!ev || ev.id === t.lastEv) return;
  t.lastEv = ev.id;
  if (!['goal', 'end', 'start', 'card', 'callup'].includes(ev.type) || Date.now() - ev.ts > 20000) return;
  const m = TP.match(t.state, ev.matchId); if (!m) return;
  for (const [h, p] of Object.entries(t.push)) {
    if (!(p.teams || []).some((x) => x === m.a || x === m.b)) continue;
    const q = pendingPush.get(h) || []; q.push({ title: (t.state.meta.name || 'Tournoi') + ' — ' + ev.title, body: [ev.team, ev.a && ev.b ? `${ev.a} ${ev.sa}–${ev.sb} ${ev.b}` : ev.sub].filter(Boolean).join(' · '), url: '/w/' + t.id });
    pendingPush.set(h, q.slice(-5)); sendPush(t, h, p);
  }
}

/* ---------- Appel des équipes : le prochain match approche ---------- */
setInterval(() => {
  const now = Date.now();
  for (const t of T.values()) {
    const S = t.state; if (!S.settings.callUpOn || S.phase === 'setup' || !S.matches.some((m) => m.status === 'live')) continue;
    t.callSent = t.callSent || {};
    TP.callUps(S, now, null).forEach((c) => {
      if (t.callSent[c.mid]) return; t.callSent[c.mid] = 1;
      commit(t, (next) => TP.act.callup(next, c.mid, now), 'srv');
    });
  }
}, 10000).unref();

/* ---------- Rôles, clés, actions ---------- */
function authOf(t, key) {
  if (!key || !TOKEN_RE.test(key)) return null;
  if (safeEq(t.token, key)) return { role: 'full' };
  const k = t.keys.find((x) => safeEq(x.key, key));
  if (k && k.role !== 'admin' && t.state.meta && t.state.meta.closed) return null; // clôturé : les arbitres sont coupés, les co-animateurs gardent la main
  return k ? { role: k.role, field: k.field, label: k.label } : null;
}
const capKey = (t, teamId) => crypto.createHmac('sha256', t.token).update('cap:' + teamId).digest('hex').slice(0, 12);

// Applique une modification à une copie de l'état, puis diffuse les différences (comme si le contrôle l'avait envoyée)
/* Journal des modifications : qui a changé quel score / statut de match */
function logDiff(t, prev, next, label) {
  if (!label) return;
  const add = (txt, mid) => { t.log.push({ ts: Date.now(), by: label, txt, mid: mid || null }); };
  const nm = (S, m) => TP.sideName(S, m, 'a') + ' – ' + TP.sideName(S, m, 'b');
  const before = new Map((prev.matches || []).map((m) => [m.id, m]));
  (next.matches || []).forEach((m) => {
    const o = before.get(m.id); if (!o || m.bye) return;
    const sn = TP.effScore(m, next), so = TP.effScore(o, prev);
    if (o.status !== m.status) add(`${nm(next, m)} : ${{ live: 'match démarré', done: 'match terminé ' + sn[0] + '–' + sn[1], scheduled: 'match remis à « à jouer »' }[m.status] || m.status}`, m.id);
    else if (sn[0] !== so[0] || sn[1] !== so[1]) add(`${nm(next, m)} : score ${so[0]}–${so[1]} → ${sn[0]}–${sn[1]}`, m.id);
    if (!o.forfeit && m.forfeit) add(`${nm(next, m)} : forfait`, m.id);
    if (o.t !== m.t && o.status === 'scheduled' && m.status === 'scheduled' && !(label === 'Serveur')) add(`${nm(next, m)} : horaire ${TP.fmtT(o.t)} → ${TP.fmtT(m.t)}`, m.id);
  });
  if (t.log.length > 400) t.log.splice(0, t.log.length - 400);
}
function commit(t, fn, by, label) {
  const next = JSON.parse(JSON.stringify(t.state));
  fn(next);
  if (next.ties && next.ties.length) TP.refreshKO(next);
  const patch = TP.diff(t.state, next);
  if (!patch) return false;
  logDiff(t, t.state, next, label || (by ? '' : 'Serveur'));
  const base = t.rev;
  t.rev++; t.state = next; t.updated = Date.now(); snapRev(t);
  broadcast(t, 'patch', { base, rev: t.rev, patch, by: by || 'srv', serverTime: Date.now() });
  save(t); pushCheck(t);
  return true;
}
function notifyInbox(t) { broadcast(t, 'inbox', { n: inboxItems(t).length }, 'control'); }
function pingSocial(t) { broadcast(t, 'social', { ts: Date.now() }); }


// ── Compte organisateur (identifiant + mot de passe) : seul lui peut CRÉER des tournois ─────────────────────────
// Option 1 (recommandée sur Render) : variables ORGA_LOGIN et ORGA_MDP. Option 2 : création du compte à la première visite
// (fichier organisateur.json dans DATA_DIR, mot de passe haché). Les spectateurs, arbitres et capitaines n'en ont pas besoin.
const ORGA_ENV = process.env.ORGA_LOGIN && process.env.ORGA_MDP ? { user: String(process.env.ORGA_LOGIN).trim(), pass: String(process.env.ORGA_MDP) } : null;
const ORGA_FILE = path.join(DATA_DIR, 'organisateur.json');
let ORGA = null; try { ORGA = JSON.parse(fs.readFileSync(ORGA_FILE, 'utf8')); } catch (e) { /* pas encore de compte */ }
const shaB = (x) => crypto.createHash('sha256').update(String(x)).digest();
const orgaKey = () => (ORGA_ENV ? shaB('tp-orga|' + ORGA_ENV.user + '|' + ORGA_ENV.pass) : ORGA ? Buffer.from(ORGA.secret, 'hex') : null);
const orgaUser = () => (ORGA_ENV ? ORGA_ENV.user : ORGA ? ORGA.user : '');
function orgaCheck(user, pass) {
  const u = String(user || '').trim().toLowerCase(), pw = String(pass || '');
  if (ORGA_ENV) return crypto.timingSafeEqual(shaB(u), shaB(ORGA_ENV.user.toLowerCase())) & crypto.timingSafeEqual(shaB(pw), shaB(ORGA_ENV.pass)) ? true : false;
  if (!ORGA) return false;
  const h = crypto.scryptSync(pw, Buffer.from(ORGA.salt, 'hex'), 32);
  return !!(crypto.timingSafeEqual(h, Buffer.from(ORGA.hash, 'hex')) & crypto.timingSafeEqual(shaB(u), shaB(ORGA.user.toLowerCase())));
}
const orgaSign = (b) => crypto.createHmac('sha256', orgaKey()).update(b).digest('base64url');
function orgaCookie(req) { const m = /(?:^|;\s*)tp_orga=([A-Za-z0-9_\-.]+)/.exec(req.headers.cookie || ''); return m ? m[1] : ''; }
function orgaSession(req) {
  const k = orgaKey(); if (!k) return false;
  const c = orgaCookie(req), i = c.lastIndexOf('.'); if (i < 1) return false;
  const body = c.slice(0, i); if (!safeEq(orgaSign(body), c.slice(i + 1))) return false;
  try { const o = JSON.parse(Buffer.from(body, 'base64url').toString()); return o.exp > Date.now() && o.u === orgaUser(); } catch (e) { return false; }
}
function orgaSetCookie(req, res, on) {
  const secure = /^https/i.test(req.headers['x-forwarded-proto'] || '') ? '; Secure' : '';
  let v = '', age = 0;
  if (on) { const body = Buffer.from(JSON.stringify({ u: orgaUser(), exp: Date.now() + 30 * 864e5 })).toString('base64url'); v = body + '.' + orgaSign(body); age = 30 * 86400; }
  res.setHeader('Set-Cookie', `tp_orga=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`);
}
// Peut créer : session organisateur, OU propriétaire / co-animateur d'un tournoi existant (dupliquer, restaurer une sauvegarde)
function canCreate(req) {
  if (orgaSession(req)) return true;
  const k = req.headers['x-token'] || ''; if (!k || !TOKEN_RE.test(k)) return false;
  for (const t of T.values()) { const w = authOf(t, k); if (w && (w.role === 'full' || w.role === 'admin')) return true; }
  return false;
}

const hits = new Map();
function limited(req, bucket, max, windowMs) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const k = bucket + '|' + ip, now = Date.now(), h = hits.get(k);
  if (!h || now - h.ts > windowMs) { hits.set(k, { ts: now, n: 1 }); return false; }
  if (++h.n > max) return true;
  return false;
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h.ts > 3600e3) hits.delete(k); }, 600e3).unref();

const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n || 60);

function doAct(next, op, b, now) {
  const m = TP.match(next, b.id);
  if (!m) return 'match introuvable';
  const A = TP.act;
  if (op === 'start') { if (m.status !== 'scheduled') return 'déjà lancé'; A.start(next, m.id, now, b.nowMin != null && +b.nowMin >= 0 && +b.nowMin < 1440 ? +b.nowMin : null); }
  else if (op === 'pause') A.pause(next, m.id, now);
  else if (op === 'resume') A.resume(next, m.id, now);
  else if (op === 'nextPeriod') A.nextPeriod(next, m.id, now);
  else if (op === 'minute') { m.clock.acc = Math.max(0, m.clock.acc + 60000 * (+b.d || 0)); }
  else if (op === 'end') { if (m.status === 'done') return 'déjà terminé'; A.end(next, m.id, now); }
  else if (op === 'goal') {
    if (m.status === 'done') return 'match terminé';
    const side = b.side === 'b' ? 'b' : 'a';
    const f = b.pid ? TP.findPlayer(next, b.pid) : null;
    A.goal(next, m.id, side, { player: f ? f.p.name : clean(b.player, 40), pid: f ? f.p.id : null, pts: Math.min(10, Math.max(1, +b.pts || 1)) }, now);
  } else if (op === 'card') {
    if (m.status === 'done') return 'match terminé';
    const f = b.pid ? TP.findPlayer(next, b.pid) : null;
    A.card(next, m.id, b.side === 'b' ? 'b' : 'a', b.type === 'red' ? 'red' : 'yellow', f ? f.p.name : clean(b.player, 40), now, f ? f.p.id : null);
  } else if (op === 'sets') {
    if (m.status === 'done') return 'match terminé';
    A.setSets(next, m.id, b.sets);
  } else if (op === 'delEvent') A.delEvent(next, m.id, String(b.ev));
  else if (op === 'minus') {
    const side = b.side === 'b' ? 'b' : 'a';
    const ev = (m.events || []).slice().reverse().find((v) => v.type === 'goal' && v.side === side);
    if (ev) A.delEvent(next, m.id, ev.id); else { const k = side === 'a' ? 'sa' : 'sb'; m[k] = Math.max(0, (m[k] || 0) - 1); }
  } else return 'action inconnue';
  return null;
}

function applyResult(next, matchId, sa, sb, now) {
  const m = TP.match(next, matchId);
  if (!m || m.status === 'done' || !m.a || !m.b) return false;
  m.sa = Math.max(0, sa | 0); m.sb = Math.max(0, sb | 0);
  if (!m.startedAt) m.startedAt = now;
  TP.act.end(next, matchId, now);
  return true;
}

/* ---------- Demandes (inscriptions, scores, photos) ---------- */
function inboxItems(t) {
  const out = t.inbox.map((x) => Object.assign({ type: 'reg' }, x));
  for (const [mid, r] of Object.entries(t.reports)) {
    const m = TP.match(t.state, mid);
    if (!m || m.status === 'done') { delete t.reports[mid]; continue; }
    const same = r.a && r.b && r.a.sa === r.b.sa && r.a.sb === r.b.sb;
    out.push({ id: 'score_' + mid, type: 'score', ts: Math.max((r.a || {}).ts || 0, (r.b || {}).ts || 0), match: mid, a: r.a || null, b: r.b || null, status: !r.a || !r.b ? 'single' : same ? 'agree' : 'conflict' });
  }
  t.social.photos.filter((p) => p.status === 'pending').forEach((p) => out.push({ id: 'photo_' + p.id, type: 'photo', ts: p.ts, pid: p.id, name: p.name, caption: p.caption }));
  return out.sort((a, b) => b.ts - a.ts);
}

function socialView(t) {
  const S = t.state, pub = S.public || {};
  const board = pub.predictions ? TP.predBoard(S, t.social.preds).slice(0, 30) : [];
  const mvp = pub.mvp ? TP.mvpResults(S, t.social.votes) : {};
  const wall = (S.wall || []).filter((w) => t.social.photos.some((p) => p.id === w.id && p.status === 'ok')).map((w) => ({ id: w.id, name: w.name, cap: w.cap }));
  return { board, mvp, wall, players: Object.keys(t.social.preds).length };
}

async function subApi(req, res, u, t, name, arg) {
  const method = req.method, S = t.state, now = Date.now();
  const key = req.headers['x-token'] || u.searchParams.get('k') || '';
  const who = authOf(t, key);
  const isAdmin = who && (who.role === 'full' || who.role === 'admin');
  if (S.meta.closed && ['register', 'report', 'pred', 'vote', 'photo', 'push'].includes(name) && method !== 'GET') return json(res, { error: 'Tournoi clôturé' }, 403);

  if (name === 'login' && method === 'POST') { // reconnexion rapide par code court
    const ip = limited(req, 'login:' + t.id, 12, 600e3);
    t.lf = t.lf && Date.now() - t.lf.ts < 600e3 ? t.lf : { ts: Date.now(), n: 0 };
    if (ip || t.lf.n > 80) return json(res, { error: 'Trop d’essais. Patientez quelques minutes.' }, 429);
    const b = await readBody(req), c = normCode(b.code);
    const bad = () => { t.lf.n++; return json(res, { error: 'Code inconnu. Vérifiez les caractères.' }, 403); };
    if (c.length < 5) return bad();
    if (c === t.pin) return json(res, { role: 'full', token: t.token });
    if (S.meta && S.meta.closed) return json(res, { error: 'Le tournoi est clôturé.' }, 403);
    const k = t.keys.find((x) => x.code === c);
    if (k) return json(res, { role: k.role, key: k.key, label: k.label, field: k.field == null ? null : k.field });
    const team = S.teams.find((x) => capCode(t, x.id) === c);
    if (team) return json(res, { role: 'cap', team: team.id, key: capKey(t, team.id), label: team.name });
    return bad();
  }

  if (name === 'me' && method === 'GET') return who ? json(res, { role: who.role, field: who.field == null ? null : who.field, label: who.label || '' }) : json(res, { error: 'clé refusée' }, 403);

  if (name === 'act' && method === 'POST') {
    if (!who) return json(res, { error: 'clé refusée' }, 403);
    const b = await readBody(req);
    const m = TP.match(S, b.id);
    if (who.role === 'ref' && who.field != null && m && m.field !== who.field) return json(res, { error: 'Ce match n’est pas sur votre terrain.' }, 403);
    let err = null;
    commit(t, (next) => { err = doAct(next, b.op, b, now); }, null, who.role === 'full' ? 'Animateur' : who.role === 'admin' ? 'Co-animateur' + (who.label ? ' ' + who.label : '') : 'Arbitre' + (who.label ? ' ' + who.label : ''));
    return err ? json(res, { error: err }, 400) : json(res, { ok: true, rev: t.rev });
  }

  if (name === 'backup') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    if (method === 'POST' && BK.on) { fs.readdirSync(DATA_DIR).forEach((f) => bkMark(f)); for (const x of T.values()) save(x, true); await bkFlush(); }
    return json(res, { on: BK.on, repo: BK.on ? BK.repo : '', last: BK.last, err: BK.err, pending: BK.dirty.size + BK.del.size, sent: BK.sent, everyMin: BK.every, minGapSec: Math.round(BK.minGap / 1000) });
  }
  if (name === 'log' && method === 'GET') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    return json(res, { log: t.log.slice(-250).reverse() });
  }
  if (name === 'export' && method === 'GET') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    return json(res, { format: 'tournoi-pro', v: 1, exported: now, state: t.state, keys: t.keys, inbox: t.inbox, reports: t.reports, social: t.social, log: t.log });
  }

  if (name === 'keys') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    if (method === 'GET') return json(res, { keys: t.keys, pin: who.role === 'full' ? t.pin : undefined, captains: Object.fromEntries(S.teams.map((x) => [x.id, capKey(t, x.id)])), captainCodes: Object.fromEntries(S.teams.map((x) => [x.id, capCode(t, x.id)])) });
    if (method === 'POST') {
      const b = await readBody(req);
      if (t.keys.length >= 200) return json(res, { error: 'Trop de clés.' }, 400);
      const k = { key: crypto.randomBytes(8).toString('hex'), role: b.role === 'admin' ? 'admin' : 'ref', field: b.field == null || b.field === '' ? null : Math.max(0, +b.field | 0), label: clean(b.label, 30) || 'Animateur', ts: now };
      t.keys.push(k); ensureCodes(t); save(t, true);
      return json(res, { key: k });
    }
    if (method === 'DELETE' && arg) { t.keys = t.keys.filter((x) => x.key !== arg); save(t, true); return json(res, { ok: true }); }
  }

  if (name === 'captains' && method === 'GET') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    return json(res, { captains: Object.fromEntries(S.teams.map((x) => [x.id, capKey(t, x.id)])) });
  }

  /* inscription publique */
  if (name === 'register' && method === 'POST') {
    if (limited(req, 'reg' + t.id, 8, 3600e3)) return json(res, { error: 'Trop de demandes, réessayez plus tard.' }, 429);
    const x = S.settings;
    if (!x.regOpen || S.phase !== 'setup') return json(res, { error: 'Les inscriptions sont fermées.' }, 400);
    const b = await readBody(req);
    const nm = clean(b.name, 40);
    if (nm.length < 2) return json(res, { error: 'Indiquez le nom de l’équipe.' }, 400);
    const exists = (n) => S.teams.some((q) => q.name.toLowerCase() === n.toLowerCase()) || t.inbox.some((q) => q.name.toLowerCase() === n.toLowerCase());
    if (exists(nm)) return json(res, { error: 'Ce nom d’équipe existe déjà.' }, 400);
    if (x.maxTeams > 0 && S.teams.length + (x.regAuto ? 0 : t.inbox.length) >= x.maxTeams) return json(res, { error: 'Le tournoi est complet.' }, 400);
    const club = clean(b.club, 40);
    const players = clean(b.players, 1500).length ? String(b.players).slice(0, 1500) : '';
    if (x.regPlayers && TP.parsePlayers(players).length < 1) return json(res, { error: 'Indiquez au moins un joueur.' }, 400);
    if (x.regAuto) { commit(t, (next) => { const tm = TP.addTeam(next, nm, { club, level: clean(b.level, 20), logo: clubLogo(nm, club) }); if (tm) tm.players = TP.parsePlayers(players); }); return json(res, { ok: true, status: 'accepted' }); }
    if (t.inbox.length >= 100) return json(res, { error: 'Trop de demandes en attente.' }, 400);
    t.inbox.push({ id: 'reg_' + crypto.randomBytes(4).toString('hex'), ts: now, name: nm, club, level: clean(b.level, 20), captain: clean(b.captain, 40), contact: clean(b.contact, 60), players, logo: clubLogoOk(b.logo) || clubLogo(nm, club) });
    save(t); notifyInbox(t);
    return json(res, { ok: true, status: 'pending' });
  }

  /* scores saisis par les capitaines */
  if (name === 'report') {
    const x = S.settings;
    if (method === 'GET') { // état des saisies de mon équipe
      const team = u.searchParams.get('team') || '';
      if (!safeEq(capKey(t, team), u.searchParams.get('key') || '')) return json(res, { error: 'clé refusée' }, 403);
      const out = {};
      for (const [mid, r] of Object.entries(t.reports)) {
        const m = TP.match(S, mid); if (!m) continue;
        const me = m.a === team ? 'a' : m.b === team ? 'b' : null; if (!me) continue;
        const other = me === 'a' ? 'b' : 'a';
        out[mid] = { mine: r[me] ? [r[me].sa, r[me].sb] : null, other: !!r[other], conflict: !!(r.a && r.b && (r.a.sa !== r.b.sa || r.a.sb !== r.b.sb)) };
      }
      return json(res, { mode: x.reportMode, reports: out });
    }
    if (method === 'POST') {
      if (limited(req, 'rep' + t.id, 60, 3600e3)) return json(res, { error: 'Trop de saisies.' }, 429);
      const b = await readBody(req);
      if (x.reportMode === 'off') return json(res, { error: 'La saisie par les capitaines est désactivée.' }, 400);
      if (!safeEq(capKey(t, String(b.team)), String(b.key || ''))) return json(res, { error: 'clé refusée' }, 403);
      const m = TP.match(S, String(b.match));
      if (!m || !m.a || !m.b || (m.a !== b.team && m.b !== b.team)) return json(res, { error: 'Match introuvable.' }, 400);
      if (m.status === 'done') return json(res, { error: 'Ce match est déjà validé.' }, 400);
      const sa = Math.max(0, Math.min(999, parseInt(b.sa, 10))), sb = Math.max(0, Math.min(999, parseInt(b.sb, 10)));
      if (isNaN(sa) || isNaN(sb)) return json(res, { error: 'Score invalide.' }, 400);
      const side = m.a === b.team ? 'a' : 'b';
      const r = (t.reports[m.id] = t.reports[m.id] || {});
      r[side] = { sa, sb, ts: now };
      let status = 'waiting';
      if (r.a && r.b) {
        if (r.a.sa === r.b.sa && r.a.sb === r.b.sb) {
          if (x.reportMode === 'auto') { commit(t, (next) => applyResult(next, m.id, sa, sb, now)); delete t.reports[m.id]; status = 'applied'; }
          else status = 'agree';
        } else status = 'conflict';
      }
      save(t); notifyInbox(t);
      return json(res, { ok: true, status });
    }
  }

  /* boîte de réception (animateur) */
  if (name === 'inbox') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    if (method === 'GET') return json(res, { items: inboxItems(t) });
    if (method === 'POST' && arg) {
      const b = await readBody(req);
      if (arg.startsWith('reg_')) {
        const i = t.inbox.findIndex((x) => x.id === arg); if (i < 0) return json(res, { error: 'introuvable' }, 404);
        const it = t.inbox[i];
        if (b.action === 'accept') {
          if (S.phase !== 'setup') return json(res, { error: 'Le tournoi est déjà lancé.' }, 400);
          let ok = false;
          commit(t, (next) => { const nm = clean(b.name, 40) || it.name; const tm = TP.addTeam(next, nm, { club: it.club, level: it.level, logo: it.logo }); if (tm) { tm.players = TP.parsePlayers(it.players); ok = true; } });
          if (!ok) return json(res, { error: 'Nom déjà utilisé.' }, 400);
        }
        t.inbox.splice(i, 1);
      } else if (arg.startsWith('score_')) {
        const mid = arg.slice(6);
        if (b.action === 'apply') commit(t, (next) => applyResult(next, mid, b.sa, b.sb, now));
        delete t.reports[mid];
      } else if (arg.startsWith('photo_')) {
        const pid = arg.slice(6), ph = t.social.photos.find((p) => p.id === pid); if (!ph) return json(res, { error: 'introuvable' }, 404);
        if (b.action === 'approve') { ph.status = 'ok'; commit(t, (next) => { next.wall = next.wall || []; if (!next.wall.some((w) => w.id === pid)) next.wall.push({ id: pid, name: ph.name, cap: ph.caption }); }); }
        else t.social.photos = t.social.photos.filter((p) => p.id !== pid);
        pingSocial(t);
      }
      save(t, true); notifyInbox(t);
      return json(res, { items: inboxItems(t) });
    }
  }


  /* push */
  if (name === 'push' && method === 'POST') {
    if (limited(req, 'push' + t.id, 30, 3600e3)) return json(res, { error: 'Trop de requêtes.' }, 429);
    const b = await readBody(req), sub = b.sub;
    if (!sub || typeof sub.endpoint !== 'string' || !PUSH_OK(sub.endpoint)) return json(res, { error: 'abonnement invalide' }, 400);
    if (Object.keys(t.push).length >= 500) return json(res, { error: 'Trop d’abonnés.' }, 400);
    const h = sha(sub.endpoint);
    t.push[h] = { sub: { endpoint: sub.endpoint }, teams: (Array.isArray(b.teams) ? b.teams : []).filter((x) => typeof x === 'string').slice(0, 30) };
    save(t);
    return json(res, { ok: true });
  }
  if (name === 'pool' && method === 'GET') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    return json(res, { names: [...new Set(Object.values(t.social.preds).map((p) => p.name))] });
  }
  if (name === 'sponsor' && method === 'POST') {
    if (limited(req, 'sp' + t.id, 900, 3600e3)) return json(res, { ok: true });
    const b = await readBody(req), nm = clean(b.name, 80); if (!nm) return json(res, { ok: true });
    t.social.sponsors = t.social.sponsors || {};
    if (!t.social.sponsors[nm] && Object.keys(t.social.sponsors).length >= 40) return json(res, { ok: true });
    const o = (t.social.sponsors[nm] = t.social.sponsors[nm] || { shows: 0, sec: 0 });
    o.shows++; o.sec += Math.min(60, Math.max(1, +b.sec || 6));
    save(t);
    return json(res, { ok: true });
  }
  if (name === 'sponsors') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    const sp = t.social.sponsors || {};
    if (arg === 'csv' || /\.csv$/.test(req.url.split('?')[0])) { res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="partenaires.csv"' }); return res.end('\ufeffPartenaire;Passages;Secondes\r\n' + Object.entries(sp).map(([n, v]) => `"${n.replace(/"/g, '""')}";${v.shows};${v.sec}`).join('\r\n')); }
    return json(res, sp);
  }

  /* pronostics, votes, photos des spectateurs */
  if (name === 'social' && method === 'GET') return json(res, socialView(t));
  if (name === 'social' && method === 'DELETE') {
    if (!isAdmin) return json(res, { error: 'clé refusée' }, 403);
    t.social = { preds: {}, votes: {}, photos: [], sponsors: t.social.sponsors || {} }; t.reports = {}; t.inbox = t.inbox.filter(() => false);
    save(t, true); pingSocial(t); notifyInbox(t);
    return json(res, { ok: true });
  }

  if (name === 'pred') {
    const cid = clean(u.searchParams.get('cid'), 40);
    if (method === 'GET') { const o = t.social.preds[cid]; return json(res, { name: o ? o.name : '', picks: o ? o.picks : {} }); }
    if (method === 'POST') {
      if (!(S.public || {}).predictions) return json(res, { error: 'Les pronostics sont désactivés.' }, 400);
      if (limited(req, 'pred' + t.id, 120, 3600e3)) return json(res, { error: 'Trop de requêtes.' }, 429);
      const b = await readBody(req), id = clean(b.cid, 40);
      if (id.length < 8) return json(res, { error: 'identifiant invalide' }, 400);
      const nm = clean(b.name, 20);
      if (nm.length < 2) return json(res, { error: 'Choisissez un pseudo.' }, 400);
      if (Object.keys(t.social.preds).length >= 2000 && !t.social.preds[id]) return json(res, { error: 'Trop de participants.' }, 400);
      const o = (t.social.preds[id] = t.social.preds[id] || { name: nm, picks: {} });
      o.name = nm; let n = 0;
      for (const [mid, pk] of Object.entries(b.picks || {}).slice(0, 300)) {
        const m = TP.match(S, mid);
        if (!m || !m.a || !m.b || m.status !== 'scheduled' || !Array.isArray(pk)) continue;
        const a = Math.max(0, Math.min(99, parseInt(pk[0], 10))), c = Math.max(0, Math.min(99, parseInt(pk[1], 10)));
        if (isNaN(a) || isNaN(c)) continue;
        o.picks[mid] = [a, c]; n++;
      }
      save(t); pingSocial(t);
      return json(res, { ok: true, saved: n, picks: o.picks });
    }
  }

  if (name === 'vote' && method === 'POST') {
    if (!(S.public || {}).mvp) return json(res, { error: 'Le vote est désactivé.' }, 400);
    if (limited(req, 'vote' + t.id, 120, 3600e3)) return json(res, { error: 'Trop de requêtes.' }, 429);
    const b = await readBody(req), cid = clean(b.cid, 40);
    const m = TP.match(S, String(b.match)), f = TP.findPlayer(S, String(b.pid));
    if (cid.length < 8 || !m || !f || m.status === 'scheduled' || (f.team.id !== m.a && f.team.id !== m.b)) return json(res, { error: 'Vote invalide.' }, 400);
    (t.social.votes[m.id] = t.social.votes[m.id] || {})[cid] = f.p.id;
    save(t); pingSocial(t);
    return json(res, { ok: true });
  }

  if (name === 'photo') {
    if (method === 'GET' && arg) {
      const ph = t.social.photos.find((p) => p.id === arg);
      if (!ph || (ph.status !== 'ok' && !isAdmin)) { res.writeHead(404); return res.end(); }
      const mt = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(ph.img);
      res.writeHead(200, { 'Content-Type': mt[1], 'Cache-Control': 'public, max-age=86400' });
      return res.end(Buffer.from(mt[2], 'base64'));
    }
    if (method === 'POST') {
      if (!(S.public || {}).photos) return json(res, { error: 'Les photos sont désactivées.' }, 400);
      if (limited(req, 'photo' + t.id, 6, 3600e3)) return json(res, { error: 'Limite de photos atteinte, réessayez plus tard.' }, 429);
      const b = await readBody(req);
      if (typeof b.img !== 'string' || b.img.length > 400000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.img)) return json(res, { error: 'Image invalide ou trop lourde.' }, 400);
      if (t.social.photos.length >= 80) return json(res, { error: 'Le mur est plein.' }, 400);
      t.social.photos.push({ id: crypto.randomBytes(4).toString('hex'), ts: now, name: clean(b.name, 20) || 'Anonyme', caption: clean(b.caption, 80), img: b.img, status: 'pending' });
      save(t); notifyInbox(t);
      return json(res, { ok: true });
    }
  }
  return json(res, { error: 'introuvable' }, 404);
}

/* ---------- PWA : manifeste et icônes générées ---------- */
function manifest(res, id) {
  const t = T.get(id);
  const name = t ? t.state.meta.name : 'Tournoi';
  const c = encodeURIComponent(t ? t.state.meta.accent || '#3b82f6' : '#3b82f6');
  res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(JSON.stringify({ name: name + ' — en direct', short_name: name.slice(0, 12), start_url: '/w/' + id, scope: '/', display: 'standalone', background_color: '#0a1020', theme_color: t ? t.state.meta.accent || '#3b82f6' : '#3b82f6', lang: 'fr',
    icons: [{ src: '/icon/192.png?c=' + c, sizes: '192x192', type: 'image/png', purpose: 'any maskable' }, { src: '/icon/512.png?c=' + c, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }));
}
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const iconCache = new Map();
function icon(res, size, color) {
  size = Math.min(512, Math.max(32, size | 0));
  const hex = /^#?[0-9a-f]{6}$/i.test(color || '') ? color.replace('#', '') : '3b82f6';
  const key = size + hex;
  let png = iconCache.get(key);
  if (!png) {
    const R = parseInt(hex.slice(0, 2), 16), G = parseInt(hex.slice(2, 4), 16), B = parseInt(hex.slice(4, 6), 16);
    const raw = Buffer.alloc((size * 4 + 1) * size), c = size / 2;
    for (let y = 0; y < size; y++) {
      raw[y * (size * 4 + 1)] = 0;
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / size;
        let r = R, g = G, b = B;
        const shade = 1 - 0.35 * (y / size);
        r = r * shade; g = g * shade; b = b * shade;
        if (d < 0.36 && d > 0.3) { r = g = b = 255; }            // anneau blanc
        else if (d <= 0.3) { r = r * 0.6 + 255 * 0.4; g = g * 0.6 + 255 * 0.4; b = b * 0.6 + 255 * 0.4; if (d < 0.1) { r = g = b = 255; } }
        const o = y * (size * 4 + 1) + 1 + x * 4;
        raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255;
      }
    }
    const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
    png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', require('zlib').deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
    iconCache.set(key, png);
  }
  res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
  res.end(png);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  try {
    const u = new URL(req.url, 'http://localhost');
    const p = u.pathname;
    if (p.startsWith('/api/')) return await api(req, res, u);
    if (p === '/') return sendAsset(res, 'index.html', req);
    const mm = /^\/manifest\/([A-Za-z0-9]+)\.webmanifest$/.exec(p);
    if (mm) return manifest(res, mm[1]);
    const ic = /^\/icon\/(\d{2,3})\.png$/.exec(p);
    if (ic) return icon(res, +ic[1], u.searchParams.get('c'));
    const m = /^\/([cdwrakifpe])\/([A-Za-z0-9]+)\/?$/.exec(p);
    if (m) return sendAsset(res, PAGES[m[1]], req);
    if (/^\/[a-z0-9]{6}$/.test(p) && T.has(p.slice(1))) { res.writeHead(302, { Location: '/w' + p }); return res.end(); } // raccourci /abc123
    return sendAsset(res, p, req);
  } catch (e) {
    if (!res.headersSent) json(res, { error: e.message || 'erreur' }, e.message === 'trop gros' ? 413 : 400);
    else try { res.end(); } catch (x) { /* */ }
  }
});
server.keepAliveTimeout = 65000;
if (BK.on) {
  try { fs.readdirSync(DATA_DIR).forEach((f) => bkMark(f)); } catch (e) { /* */ }
  setTimeout(bkFlush, 15000); setInterval(bkFlush, BK.every * 60e3).unref();
  console.log(`  Sauvegarde GitHub active → ${BK.repo} (${BK.dir}/), après chaque saisie (groupé, ≥ ${BK.minGap / 1000} s) et toutes les ${BK.every} min`);
}
server.listen(PORT, () => {
  { const iv = setInterval(kaTick, process.env.KEEPALIVE_SEC ? Math.max(1, +process.env.KEEPALIVE_SEC) * 1000 : KA.every * 60e3); iv.unref(); setTimeout(kaTick, 30000).unref(); if (KA.url) console.log(`  Maintien éveillé pendant un tournoi → ${KA.url} (toutes les ${KA.every} min)`); }
  console.log(`\n  Tournoi Pro prêt  →  http://localhost:${PORT}`);
  lanUrls().forEach((u) => console.log(`  Sur le réseau local →  ${u}   (téléphones du même Wi‑Fi)`));
  console.log('');
});

function shutdown() { for (const t of T.values()) save(t, true); if (!BK.on) process.exit(0); Promise.race([bkFlush(), new Promise((r) => setTimeout(r, 8000))]).finally(() => process.exit(0)); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
