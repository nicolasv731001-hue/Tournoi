/* Tests d'intégration du serveur (sans dépendance) : lance un vrai serveur + un faux GitHub, puis teste rôles, fusion, sauvegarde.
   Lancer : node server.test.js */
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { spawn } = require('child_process');
const assert = require('assert');
const TP = require('./engine.js');

const PORT = 4300 + Math.floor(Math.random() * 400), GH_PORT = PORT + 500;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-test-'));
const B = 'http://127.0.0.1:' + PORT;
let n = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); n++; console.log('  ✓', name); } catch (e) { failed++; console.error('  ✗', name, '\n   ', String(e.stack).split('\n').slice(0, 4).join('\n    ')); } };

/* ---- faux GitHub (API contents) ---- */
const gh = { files: new Map(), mode: 'ok' };
const ghServer = http.createServer((q, r) => {
  const d = []; q.on('data', (c) => d.push(c)); q.on('end', () => {
    const send = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.headers.authorization !== 'Bearer GOOD') return send(401, { message: 'Bad credentials' });
    const u = new URL(q.url, 'http://x'), m = /^\/repos\/o\/r(\/contents\/(.*))?$/.exec(u.pathname);
    if (!m) return send(404, { message: 'Not Found' });
    if (!m[1]) return send(200, { private: gh.mode !== 'public' });
    const pth = decodeURIComponent(m[2]);
    if (q.method === 'GET') {
      if (gh.files.has(pth) && /raw/.test(q.headers.accept || '')) { r.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return r.end(gh.files.get(pth).buf); }
      if (gh.files.has(pth)) return send(200, { name: pth.split('/').pop(), type: 'file', sha: gh.files.get(pth).sha, content: gh.files.get(pth).buf.toString('base64'), encoding: 'base64' });
      const list = [...gh.files].filter(([k]) => k.startsWith(pth + '/')).map(([k, f]) => ({ name: k.split('/').pop(), type: 'file', sha: f.sha }));
      return list.length ? send(200, list) : send(404, { message: 'Not Found' });
    }
    if (q.method === 'PUT') {
      const b = JSON.parse(Buffer.concat(d)), buf = Buffer.from(b.content, 'base64'), ex = gh.files.get(pth);
      if (ex && b.sha !== ex.sha) return send(409, { message: 'conflict' });
      const f = { sha: crypto.createHash('sha1').update(buf).digest('hex'), buf }; gh.files.set(pth, f);
      return send(ex ? 200 : 201, { content: { sha: f.sha, html_url: 'https://github.com/o/r/blob/main/' + pth } });
    }
    if (q.method === 'DELETE') { gh.files.delete(pth); return send(200, {}); }
    send(405, {});
  });
});

/* ---- aides HTTP ---- */
async function call(method, url, o) {
  o = o || {};
  const h = Object.assign({}, o.headers || {});
  if (o.token) h['X-Token'] = o.token;
  if (o.cookie) h.Cookie = o.cookie;
  if (o.body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const r = await fetch(B + url, { method, headers: h, body: o.body === undefined ? undefined : (typeof o.body === 'string' ? o.body : JSON.stringify(o.body)) });
  let j = null; try { j = await r.json(); } catch (e) { /* pas de JSON */ }
  return { s: r.status, j: j || {}, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const newState = (name) => { const S = TP.newState({ name: name || 'Test', sport: 'futsal', format: 'groups' }); Object.assign(S.settings, { nbGroups: 1, koEnabled: false }); TP.demoTeams(S, 4); TP.start(S); return S; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => ghServer.listen(GH_PORT, '127.0.0.1', r));
  const srv = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DIR, ORGA_LOGIN: 'chef', ORGA_MDP: 'motdepasse-test-1', BACKUP_API: 'http://127.0.0.1:' + GH_PORT, BACKUP_GITHUB_REPO: 'o/r', BACKUP_GITHUB_TOKEN: 'GOOD', BACKUP_MIN_SEC: '5', KEEPALIVE_URL: B, KEEPALIVE_SEC: '2' }), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch (e) { /* démarrage */ } await wait(100); }

  let cookie = '', id = '', tok = '', base = null;
  await test('santé du serveur', async () => { const r = await call('GET', '/api/health'); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.ok, true); });
  await test('création refusée sans connexion organisateur', async () => { assert.strictEqual((await call('POST', '/api/create', { body: { state: newState() } })).s, 401); });
  await test('connexion : mauvais mot de passe refusé, bon accepté, cookie HttpOnly', async () => {
    assert.strictEqual((await call('POST', '/api/orga/login', { body: { user: 'chef', pass: 'faux' } })).s, 401);
    const r = await call('POST', '/api/orga/login', { body: { user: 'CHEF', pass: 'motdepasse-test-1' } });
    assert.strictEqual(r.s, 200); cookie = r.cookie; assert.ok(/^tp_orga=/.test(cookie));
    const w = await fetch(B + '/api/orga/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: 'chef', pass: 'motdepasse-test-1' }) });
    assert.ok(/HttpOnly/i.test(w.headers.get('set-cookie')));
  });
  await test('cookie falsifié refusé', async () => { assert.strictEqual((await call('POST', '/api/create', { cookie: cookie.slice(0, -3) + 'abc', body: { state: newState() } })).s, 401); });
  await test('création d’un tournoi avec la session', async () => {
    base = newState(); const r = await call('POST', '/api/create', { cookie, body: { state: base } });
    assert.strictEqual(r.s, 200); id = r.j.id; tok = r.j.token; assert.ok(/^[a-z0-9]{6}$/.test(id));
  });
  await test('lecture publique de l’état', async () => { const r = await call('GET', '/api/t/' + id); assert.strictEqual(r.s, 200); assert.strictEqual(r.j.state.matches.length, base.matches.length); });

  /* ---- Deux animateurs en même temps : fusion ---- */
  let coKey = '';
  await test('création d’une clé co-animateur', async () => { const r = await call('POST', `/api/t/${id}/keys`, { token: tok, body: { role: 'admin', label: 'Co' } }); assert.strictEqual(r.s, 200); coKey = r.j.key.key; });
  await test('fusion : deux animateurs modifient des données différentes → rien n’est perdu', async () => {
    const cur = (await call('GET', '/api/t/' + id)).j, rev0 = cur.rev;
    const A = JSON.parse(JSON.stringify(cur.state)), C = JSON.parse(JSON.stringify(cur.state));
    A.matches[0].sa = 2; A.matches[0].status = 'live';
    C.matches[1].sb = 3; C.matches[1].status = 'live'; C.meta.name = 'Renommé par le co-animateur';
    const r1 = await call('PUT', '/api/t/' + id, { token: tok, headers: { 'X-Base-Rev': String(rev0) }, body: A });
    const r2 = await call('PUT', '/api/t/' + id, { token: coKey, headers: { 'X-Base-Rev': String(rev0) }, body: C }); // base périmée
    assert.strictEqual(r1.s, 200); assert.strictEqual(r2.s, 200); assert.strictEqual(r2.j.merged, true); assert.strictEqual(r2.j.conflicts, 0);
    const f = (await call('GET', '/api/t/' + id)).j.state;
    assert.strictEqual(f.matches[0].sa, 2, 'le but de A est conservé'); assert.strictEqual(f.matches[1].sb, 3, 'le but de C est conservé'); assert.strictEqual(f.meta.name, 'Renommé par le co-animateur');
  });
  await test('fusion : même donnée modifiée → la dernière version gagne et le conflit est signalé', async () => {
    const cur = (await call('GET', '/api/t/' + id)).j, rev0 = cur.rev;
    const A = JSON.parse(JSON.stringify(cur.state)), C = JSON.parse(JSON.stringify(cur.state));
    A.matches[2].sa = 4; C.matches[2].sa = 7;
    await call('PUT', '/api/t/' + id, { token: tok, headers: { 'X-Base-Rev': String(rev0) }, body: A });
    const r = await call('PUT', '/api/t/' + id, { token: coKey, headers: { 'X-Base-Rev': String(rev0) }, body: C });
    assert.strictEqual(r.j.merged, true); assert.ok(r.j.conflicts >= 1);
    assert.strictEqual((await call('GET', '/api/t/' + id)).j.state.matches[2].sa, 7);
  });
  await test('fusion : 20 enregistrements simultanés → aucune donnée perdue', async () => {
    const cur = (await call('GET', '/api/t/' + id)).j, rev0 = cur.rev, total = cur.state.matches.length;
    const jobs = [];
    for (let i = 0; i < 20; i++) { const S2 = JSON.parse(JSON.stringify(cur.state)); S2.matches[i % total].note = 'n' + i; jobs.push(call('PUT', '/api/t/' + id, { token: tok, headers: { 'X-Base-Rev': String(rev0) }, body: S2 })); }
    const rs = await Promise.all(jobs); assert.ok(rs.every((r) => r.s === 200));
    const f = (await call('GET', '/api/t/' + id)).j.state; const notes = f.matches.map((m) => m.note).filter(Boolean);
    assert.ok(notes.length >= Math.min(20, total), 'chaque match modifié garde une note : ' + notes.length + '/' + total);
  });
  await test('sans en-tête de révision : comportement inchangé (dernier gagnant)', async () => {
    const cur = (await call('GET', '/api/t/' + id)).j; const S2 = JSON.parse(JSON.stringify(cur.state)); S2.meta.subtitle = 'sans rev';
    assert.strictEqual((await call('PUT', '/api/t/' + id, { token: tok, body: S2 })).s, 200);
    assert.strictEqual((await call('GET', '/api/t/' + id)).j.state.meta.subtitle, 'sans rev');
  });

  /* ---- Rôles ---- */
  await test('co-animateur : peut exporter, ne peut pas supprimer', async () => {
    assert.strictEqual((await call('GET', `/api/t/${id}/export`, { token: coKey })).s, 200);
    const k = await call('GET', `/api/t/${id}/keys`, { token: coKey }); assert.strictEqual(k.s, 200); assert.ok(!('pin' in k.j) || k.j.pin === undefined, 'le code propriétaire reste caché');
    assert.strictEqual((await call('DELETE', '/api/t/' + id, { token: coKey })).s, 403);
  });
  await test('jeton invalide ou inconnu refusé', async () => {
    const S2 = (await call('GET', '/api/t/' + id)).j.state;
    assert.strictEqual((await call('PUT', '/api/t/' + id, { token: 'zz', body: S2 })).s, 401);
    assert.strictEqual((await call('PUT', '/api/t/' + id, { token: 'a'.repeat(24), body: S2 })).s, 403);
  });
  let refKey = '';
  await test('arbitre : clé créée, ne peut ni exporter ni supprimer', async () => {
    const r = await call('POST', `/api/t/${id}/keys`, { token: tok, body: { role: 'ref', label: 'Arb' } }); refKey = r.j.key.key; assert.ok(refKey);
    assert.ok([401, 403].includes((await call('GET', `/api/t/${id}/export`, { token: refKey })).s));
    assert.ok([401, 403].includes((await call('DELETE', '/api/t/' + id, { token: refKey })).s));
    assert.strictEqual((await call('GET', `/api/t/${id}/me`, { token: refKey })).j.role, 'ref');
  });
  await test('corps de requête trop gros refusé', async () => {
    const big = JSON.stringify({ x: 'a'.repeat(4 * 1024 * 1024) });
    let s = 0; try { s = (await call('PUT', '/api/t/' + id, { token: tok, body: big })).s; } catch (e) { s = 0; }
    assert.ok(s === 0 || s >= 400);
  });
  await test('tournoi inexistant → 404', async () => { assert.strictEqual((await call('GET', '/api/t/zzzzzz')).s, 404); });
  await test('dupliquer avec le jeton du tournoi (sans cookie) accepté, jeton bidon refusé', async () => {
    assert.strictEqual((await call('POST', '/api/create', { token: tok, body: { state: newState('Copie') } })).s, 200);
    assert.strictEqual((await call('POST', '/api/create', { token: 'b'.repeat(24), body: { state: newState('X') } })).s, 401);
  });
  await test('suppression par le propriétaire', async () => {
    const r = await call('POST', '/api/create', { cookie, body: { state: newState('À supprimer') } });
    assert.strictEqual((await call('DELETE', '/api/t/' + r.j.id, { token: r.j.token })).s, 200);
    assert.strictEqual((await call('GET', '/api/t/' + r.j.id)).s, 404);
  });

  /* ---- Sauvegarde GitHub ---- */
  await test('sauvegarde : test complet (jeton, dépôt privé, écriture, relecture)', async () => {
    const r = await call('POST', '/api/orga/backup', { cookie }); assert.strictEqual(r.j.success, true, JSON.stringify(r.j.steps));
    assert.ok(gh.files.has('sauvegardes/_test-connexion.txt')); assert.ok([...gh.files.keys()].some((k) => /tournoi_.*\.json$/.test(k)));
  });
  await test('bibliothèque de clubs : ajout réservé aux animateurs, logo servi, valeurs dangereuses refusées, envoi vers GitHub', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    assert.strictEqual((await call('POST', '/api/clubs', { body: { clubs: [{ nom: 'Pirate' }] } })).s, 403);
    assert.strictEqual((await call('POST', '/api/clubs', { cookie, body: { clubs: [{ nom: 'FC Zèbre <b>', dep: 'Isère', logo: png }, { nom: 'US Méchant', logo: 'data:image/svg+xml;base64,AAAA' }, { nom: 'x' }] } })).j.saved, 2);
    const l = (await call('GET', '/api/clubs')).j.clubs, z = l.find((c) => /Zèbre/.test(c.nom)); assert.strictEqual(z.nom, 'FC Zèbre b'); assert.ok(z.l > 0); assert.strictEqual(l.find((c) => c.nom === 'US Méchant').l, 0);
    const g = await fetch(B + '/api/clubs/logo/' + z.id); assert.strictEqual(g.status, 200); assert.strictEqual(g.headers.get('content-type'), 'image/png');
    assert.strictEqual((await fetch(B + '/clubs_perso.json')).status, 404);
    await call('POST', '/api/orga/backup', { cookie }); await wait(300); assert.ok([...gh.files.keys()].some((k) => /clubs_perso\.json$/.test(k)), 'sauvegardé sur GitHub');
  });
  await test('inscription : logo de la bibliothèque ou logo collé, visible avant validation', async () => {
    const st = TP.newState({ name: 'Inscr', sport: 'futsal', format: 'groups' }); st.settings.regOpen = true; st.settings.regAuto = false;
    const c = (await call('POST', '/api/create', { cookie, body: { state: st } })).j;
    assert.strictEqual((await call('POST', `/api/t/${c.id}/register`, { body: { name: 'RC Lens 2', club: 'RC Lens' } })).s, 200);
    await call('POST', `/api/t/${c.id}/register`, { body: { name: 'Mauvais', logo: 'https://exemple.fr/espion.png' } });
    const it = (await call('GET', `/api/t/${c.id}/inbox`, { token: c.token })).j.items; assert.ok(/^data:image\/webp/.test(it.find((x) => x.name === 'RC Lens 2').logo)); assert.strictEqual(it.find((x) => x.name === 'Mauvais').logo, '');
    await call('POST', `/api/t/${c.id}/inbox/${it.find((x) => x.name === 'RC Lens 2').id}`, { token: c.token, body: { action: 'accept' } });
    const t = (await call('GET', '/api/t/' + c.id)).j.state.teams[0]; assert.strictEqual(t.club, 'RC Lens'); assert.ok(/^data:/.test(t.logo));
  });
  await test('sauvegarde : refus si le dépôt est public', async () => { gh.mode = 'public'; const r = await call('POST', '/api/orga/backup', { cookie }); gh.mode = 'ok'; assert.strictEqual(r.j.success, false); assert.ok(r.j.steps.some((s) => !s.ok && /public/i.test(s.d))); });
  await test('sauvegarde : l’état n’est pas accessible sans session organisateur', async () => { assert.strictEqual((await call('GET', '/api/orga/backup')).s, 401); });
  await test('sauvegarde automatique après une modification (groupée)', async () => {
    const before = gh.files.get('sauvegardes/tournoi_' + id + '.json');
    const cur = (await call('GET', '/api/t/' + id)).j.state; cur.meta.subtitle = 'après-test-' + Date.now(); await call('PUT', '/api/t/' + id, { token: tok, body: cur });
    let ok = false; for (let i = 0; i < 60 && !ok; i++) { await wait(500); const f = gh.files.get('sauvegardes/tournoi_' + id + '.json'); ok = f && (!before || f.sha !== before.sha) && f.buf.toString().includes('après-test-'); }
    assert.ok(ok, 'la modification est arrivée sur GitHub');
  });

  /* ---- Maintien éveillé ---- */
  await test('maintien éveillé : actif pendant un tournoi en cours, le serveur s’appelle lui-même', async () => {
    const hits0 = (await call('GET', '/api/orga/backup', { cookie })).j.keep.count;
    await wait(5000);
    const k = (await call('GET', '/api/orga/backup', { cookie })).j.keep;
    assert.strictEqual(k.active, true); assert.ok(k.count > hits0, 'signaux envoyés : ' + hits0 + ' → ' + k.count); assert.ok(Date.now() - k.last < 6000); assert.strictEqual(k.err, '');
  });
  await test('maintien éveillé : s’arrête quand le tournoi est clôturé', async () => {
    const cur = (await call('GET', '/api/t/' + id)).j.state, all = (await call('GET', '/api/health')).j;
    const ids = [id]; // les autres tournois de test sont encore en cours : on les clôture aussi
    const list = fs.readdirSync(DIR).filter((f) => /^tournoi_.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
    for (const o of list) { const st = o.state; st.meta.closed = Date.now(); await call('PUT', '/api/t/' + o.id, { token: o.token, body: st }); }
    await wait(300); assert.strictEqual((await call('GET', '/api/orga/backup', { cookie })).j.keep.active, false);
    const c0 = (await call('GET', '/api/orga/backup', { cookie })).j.keep.count; await wait(4500);
    assert.strictEqual((await call('GET', '/api/orga/backup', { cookie })).j.keep.count, c0, 'plus aucun signal après la clôture');
    for (const o of list) { const st = o.state; st.meta.closed = 0; await call('PUT', '/api/t/' + o.id, { token: o.token, body: st }); } // on rouvre pour la suite
  });

  /* ---- Redémarrage : restauration depuis GitHub ---- */
  await test('redémarrage sur un disque vide → tournois restaurés depuis GitHub', async () => {
    srv.kill('SIGTERM'); await wait(500);
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-test2-'));
    const srv2 = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: dir2, ORGA_LOGIN: 'chef', ORGA_MDP: 'motdepasse-test-1', BACKUP_API: 'http://127.0.0.1:' + GH_PORT, BACKUP_GITHUB_REPO: 'o/r', BACKUP_GITHUB_TOKEN: 'GOOD' }), stdio: process.env.TP_DEBUG ? 'inherit' : 'ignore' });
    try {
      let r = { s: 0 }; for (let i = 0; i < 60; i++) { await wait(300); try { r = await call('GET', '/api/t/' + id); if (r.s === 200) break; } catch (e) { /* démarrage */ } }
      assert.strictEqual(r.s, 200, 'le tournoi est revenu'); assert.ok(String(r.j.state.meta.subtitle).startsWith('après-test-'));
      assert.strictEqual((await call('GET', `/api/t/${id}/me`, { token: coKey })).j.role, 'admin', 'les clés d’accès sont restaurées aussi');
    } finally { srv2.kill('SIGTERM'); fs.rmSync(dir2, { recursive: true, force: true }); }
  });

  try { srv.kill('SIGTERM'); } catch (e) { /* déjà arrêté */ }
  ghServer.close(); fs.rmSync(DIR, { recursive: true, force: true });
  console.log(`\n${n} tests serveur OK` + (failed ? `, ${failed} ÉCHEC(S)` : ''));
  if (failed) { console.error(log.split('\n').slice(-12).join('\n')); process.exit(1); }
  process.exit(0);
})();
