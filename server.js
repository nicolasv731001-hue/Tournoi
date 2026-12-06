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
const PUBLIC_RE = /^(index|control|display|watch|report)\.html$|^(app|control|display|watch)\.css$|^(engine|ui|control|display|watch)\.js$/;
const MAX_BODY = 3 * 1024 * 1024;
const KEEP_DAYS = +process.env.KEEP_DAYS || 90;

function loadEngine() {
  if (ASSETS) { const m = { exports: {} }; new Function('module', 'exports', ASSETS['engine.js'])(m, m.exports); return m.exports; }
  return require('./engine.js');
}
const TP = loadEngine();

try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) { console.warn('Dossier de données indisponible :', e.message); }

/* ---------- Stockage ---------- */
const T = new Map(); // id -> { id, token, state, rev, clients:Set, updated, timer }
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
        T.set(o.id, { id: o.id, token: o.token, state: o.state, rev: o.rev || 0, updated: o.updated || Date.now(), clients: new Set(), timer: null });
        n++;
      } catch (e) { /* fichier corrompu : ignoré */ }
    }
  } catch (e) { /* pas de dossier */ }
  console.log(`${n} tournoi(s) rechargé(s)`);
})();

function save(t, now) {
  const write = () => {
    t.timer = null;
    const file = path.join(DATA_DIR, 'tournoi_' + t.id + '.json');
    const tmp = file + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify({ id: t.id, token: t.token, state: t.state, rev: t.rev, updated: t.updated })); fs.renameSync(tmp, file); } catch (e) { /* disque indisponible : on garde en mémoire */ }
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
function broadcast(t, event, data) { for (const c of t.clients) { try { send(c.res, event, data); } catch (e) { /* client parti */ } } }
function presence(t) {
  const p = { control: 0, display: 0, watch: 0 };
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

function sendAsset(res, rel) {
  rel = rel.replace(/^\/+/, '');
  if (!PUBLIC_RE.test(rel)) { res.writeHead(404); return res.end('Introuvable'); }
  let body, ext = path.extname(rel).toLowerCase();
  if (ASSETS) { if (!(rel in ASSETS)) { res.writeHead(404); return res.end('Introuvable'); } body = Buffer.from(ASSETS[rel]); }
  else {
    const file = path.normalize(path.join(PUB, rel));
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Introuvable'); }
    body = fs.readFileSync(file);
  }
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(body);
}

const PAGES = { c: 'control.html', d: 'display.html', w: 'watch.html', r: 'report.html' };

/* ---------- API ---------- */
async function api(req, res, u) {
  const p = u.pathname, method = req.method;
  if (p === '/api/health') return json(res, { ok: true, tournaments: T.size, up: Math.round(process.uptime()) });
  if (p === '/api/info') return json(res, { lan: lanUrls(), port: PORT });

  if (p === '/api/create' && method === 'POST') {
    const body = await readBody(req);
    if (!body.state || typeof body.state !== 'object') return json(res, { error: 'état manquant' }, 400);
    const id = newId(), token = crypto.randomBytes(12).toString('hex');
    body.state.id = id;
    const t = { id, token, state: body.state, rev: 1, updated: Date.now(), clients: new Set(), timer: null };
    T.set(id, t); save(t, true);
    return json(res, { id, token });
  }

  const m = /^\/api\/t\/([A-Za-z0-9]+)(\/stream)?$/.exec(p);
  if (!m) return json(res, { error: 'introuvable' }, 404);
  const id = m[1];
  const t = T.get(id);

  if (m[2]) { // flux temps réel
    if (!t || method !== 'GET') return json(res, { error: 'tournoi introuvable' }, 404);
    const role = ['control', 'display', 'watch', 'preview'].includes(u.searchParams.get('role')) ? u.searchParams.get('role') : 'watch';
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    const c = { res, role };
    t.clients.add(c);
    send(res, 'state', { rev: t.rev, state: t.state, serverTime: Date.now(), presence: presence(t) });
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
    const state = await readBody(req);
    if (!state || typeof state !== 'object' || !Array.isArray(state.matches) || !state.settings) return json(res, { error: 'état invalide' }, 400);
    state.id = id;
    if (!t) { // recréation (serveur redémarré sans disque persistant) : le contrôle renvoie sa copie locale
      const nt = { id, token, state, rev: 1, updated: Date.now(), clients: new Set(), timer: null };
      T.set(id, nt); save(nt);
      return json(res, { rev: 1, created: true });
    }
    if (!safeEq(t.token, token)) return json(res, { error: 'clé refusée' }, 403);
    const patch = TP.diff(t.state, state);
    if (!patch) return json(res, { rev: t.rev });
    const base = t.rev;
    t.rev++; t.state = state; t.updated = Date.now();
    broadcast(t, 'patch', { base, rev: t.rev, patch, by: req.headers['x-client'] || '', serverTime: Date.now() });
    save(t);
    return json(res, { rev: t.rev });
  }

  if (method === 'DELETE') {
    if (!t) return json(res, { ok: true });
    if (!safeEq(t.token, req.headers['x-token'] || '')) return json(res, { error: 'clé refusée' }, 403);
    broadcast(t, 'gone', {});
    for (const c of t.clients) { try { c.res.end(); } catch (e) { /* */ } }
    T.delete(id);
    try { fs.unlinkSync(path.join(DATA_DIR, 'tournoi_' + id + '.json')); } catch (e) { /* */ }
    return json(res, { ok: true });
  }
  return json(res, { error: 'méthode non supportée' }, 405);
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    const p = u.pathname;
    if (p.startsWith('/api/')) return await api(req, res, u);
    if (p === '/') return sendAsset(res, 'index.html');
    const m = /^\/([cdwr])\/([A-Za-z0-9]+)\/?$/.exec(p);
    if (m) return sendAsset(res, PAGES[m[1]]);
    if (/^\/[a-z0-9]{6}$/.test(p) && T.has(p.slice(1))) { res.writeHead(302, { Location: '/w' + p }); return res.end(); } // raccourci /abc123
    return sendAsset(res, p);
  } catch (e) {
    if (!res.headersSent) json(res, { error: e.message || 'erreur' }, e.message === 'trop gros' ? 413 : 400);
    else try { res.end(); } catch (x) { /* */ }
  }
});
server.keepAliveTimeout = 65000;
server.listen(PORT, () => {
  console.log(`\n  Tournoi Pro prêt  →  http://localhost:${PORT}`);
  lanUrls().forEach((u) => console.log(`  Sur le réseau local →  ${u}   (téléphones du même Wi‑Fi)`));
  console.log('');
});

function shutdown() { for (const t of T.values()) save(t, true); process.exit(0); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
