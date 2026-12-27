'use strict';
/* Contrôle complet en une commande : node check.js
   1) syntaxe de tous les fichiers (control.js assemblé)  2) pages HTML : scripts / styles / liens locaux existants
   3) tests du moteur  4) tests du serveur (rôles, fusion, sauvegarde, maintien éveillé)  5) build tout-en-un + démarrage de server-unique.js
   6) test de bout en bout dans le navigateur (si Playwright est installé)  7) recherche de secrets oubliés dans les fichiers. */
const fs = require('fs'), path = require('path'), { spawnSync, spawn } = require('child_process');
let bad = 0;
const ok = (m) => console.log('  ✓ ' + m), ko = (m) => { bad++; console.error('  ✗ ' + m); };
const sec = (t) => console.log('\n' + t);
const files = fs.readdirSync(__dirname);
const PART = /^control\.\d+-[A-Za-z0-9-]+\.js$/;

sec('1. Syntaxe');
for (const f of files.filter((x) => x.endsWith('.js') && !PART.test(x) && x !== 'server-unique.js')) { const r = spawnSync(process.execPath, ['--check', path.join(__dirname, f)]); r.status === 0 ? ok(f) : ko(f + '\n' + String(r.stderr).split('\n').slice(0, 4).join('\n')); }
try { const parts = files.filter((f) => PART.test(f)).sort((a, b) => parseInt(a.split('.')[1], 10) - parseInt(b.split('.')[1], 10)); new Function(parts.map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n')); ok('control.js assemblé (' + parts.length + ' parties)'); } catch (e) { ko('control.js assemblé : ' + e.message); }

sec('2. Pages HTML');
for (const f of files.filter((x) => x.endsWith('.html'))) {
  const h = fs.readFileSync(path.join(__dirname, f), 'utf8'); let miss = [];
  for (const m of h.matchAll(/(?:src|href)="\/?([A-Za-z0-9_.-]+\.(?:js|css|webmanifest|html))"/g)) if (!files.includes(m[1]) && !(m[1] === 'control.js' && files.some((x) => PART.test(x)))) miss.push(m[1]);
  miss.length ? ko(f + ' : fichier introuvable → ' + miss.join(', ')) : ok(f);
}

const run = (name, cmd, args) => { sec(name); const r = spawnSync(process.execPath, [cmd].concat(args || []), { cwd: __dirname, encoding: 'utf8', timeout: 300000 }); const out = (r.stdout || '') + (r.stderr || ''); const last = out.trim().split('\n').slice(-3).join(' | '); r.status === 0 ? ok(last) : ko(out.split('\n').filter((l) => /✗|Error|échec|ÉCHEC/i.test(l)).slice(0, 8).join('\n') || out.slice(-600)); return out; };
run('3. Tests du moteur', 'engine.test.js');
run('4. Tests du serveur', 'server.test.js');

sec('5. Build tout-en-un');
const b = spawnSync(process.execPath, ['build-single.js'], { cwd: __dirname, encoding: 'utf8' });
b.status === 0 ? ok(b.stdout.trim()) : ko(b.stderr);
const su = path.join(__dirname, 'server-unique.js');
(async () => {
  if (b.status === 0) {
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tp-chk-')), port = 5200 + Math.floor(Math.random() * 300);
    const p = spawn(process.execPath, [su], { env: Object.assign({}, process.env, { PORT: String(port), DATA_DIR: dir }), stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 1500));
    try {
      const pages = ['/', '/engine.js', '/control.js', '/ui.js', '/i18n.js', '/clubs.js', '/clubs-ui.js', '/api/clubs', '/app.css', '/sw.js', '/api/health'];
      let allOk = true; for (const u of pages) { const r = await fetch('http://127.0.0.1:' + port + u); if (!r.ok) { allOk = false; ko('server-unique.js : ' + u + ' → ' + r.status); } }
      const c1 = await (await fetch('http://127.0.0.1:' + port + '/control.js')).text();
      const parts = files.filter((f) => PART.test(f)).sort((a, b2) => parseInt(a.split('.')[1], 10) - parseInt(b2.split('.')[1], 10));
      if (c1 === parts.map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n')) ok('control.js identique entre server.js et server-unique.js'); else ko('control.js diffère entre les deux serveurs');
      if (allOk) ok('server-unique.js démarre et sert toutes les pages');
      const hit = await fetch('http://127.0.0.1:' + port + '/control.1-base.js'); hit.status === 404 ? ok('les fichiers sources/tests ne sont pas publics') : ko('control.1-base.js est public !');
    } catch (e) { ko('server-unique.js : ' + e.message); }
    p.kill('SIGTERM'); await new Promise((r) => setTimeout(r, 400)); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* */ }
  }
  run('6. Test de bout en bout (navigateur)', 'e2e.test.js');

  sec('7. Secrets oubliés');
  const bad2 = [];
  for (const f of files.filter((x) => /\.(js|html|md|yml|json)$/.test(x) && x !== 'server-unique.js' && x !== 'check.js')) {
    const t = fs.readFileSync(path.join(__dirname, f), 'utf8');
    if (/gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}/.test(t)) bad2.push(f);
  }
  bad2.length ? ko('secret probable dans : ' + bad2.join(', ')) : ok('aucun jeton ni clé privée dans les fichiers');
  for (const f of ['organisateur.json', 'clubs_perso.json', 'vapid.json', '.env']) if (files.includes(f)) ko(f + ' ne doit pas être dans le dossier du projet (données secrètes)');

  console.log(bad ? `\n✗ ${bad} problème(s)` : '\n✓ Tout est bon'); process.exit(bad ? 1 : 0);
})();
