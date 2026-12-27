/* Test de bout en bout (navigateur) : parcourt TOUS les écrans de chaque rôle et échoue à la moindre erreur JavaScript.
   Nécessite Playwright (facultatif, non inclus : npm i playwright && npx playwright install chromium). Sans lui, le test est ignoré.
   Lancer : node e2e.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('e2e ignoré : Playwright n’est pas installé (npm i playwright).'); process.exit(0); }
const TP = require('./engine.js');
const PORT = 4800 + Math.floor(Math.random() * 150), B = 'http://127.0.0.1:' + PORT, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-e2e-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, failed = 0;
const step = async (name, fn) => { try { await fn(); n++; console.log('  ✓', name); } catch (e) { failed++; console.error('  ✗', name, '\n    ', String(e.message).split('\n')[0]); } };

(async () => {
  const srv = spawn(process.execPath, [fs.existsSync('server-unique.js') && process.env.E2E_SINGLE ? 'server-unique.js' : 'server.js'], { cwd: __dirname, env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DIR, ORGA_LOGIN: 'chef', ORGA_MDP: 'motdepasse-e2e-1' }), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch (e) { /* démarrage */ } await wait(100); }
  const browser = await chromium.launch();
  const errs = [];
  const watch = (pg, who) => { pg.on('pageerror', (e) => errs.push(who + ' : ' + String(e.message).slice(0, 140))); pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(who + ' console : ' + m.text().slice(0, 140)); }); };
  const post = async (url, body, h) => (await (await fetch(B + url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}), body: JSON.stringify(body) })).json());
  let id, tok, co, ref, ck = '';

  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } }), pg = await ctx.newPage(); watch(pg, 'accueil');
  await step('accueil : connexion organisateur puis création d’un tournoi (8 équipes de démo)', async () => {
    await pg.goto(B + '/'); await pg.waitForSelector('#olForm');
    await pg.fill('#olUser', 'chef'); await pg.fill('#olPass', 'mauvais'); await pg.click('#olGo'); await pg.waitForSelector('#olErr:not([hidden])');
    await pg.fill('#olPass', 'motdepasse-e2e-1'); await pg.click('#olGo'); await pg.waitForSelector('#create', { state: 'visible' });
    await pg.fill('#name', 'Tournoi e2e').catch(() => {});
    const demo = await pg.$('#demo'); if (demo) await demo.check();
    await pg.click('#create'); await pg.waitForURL(/\/c\//, { timeout: 15000 });
    const m = /\/c\/([a-z0-9]+)/.exec(pg.url()); id = m[1];
    await pg.waitForSelector('#hTabs button');
    tok = await pg.evaluate((i) => localStorage.getItem('tp_token_' + i), id); if (!tok) throw new Error('jeton animateur absent');
  });
  if (!id) { console.error('création impossible : arrêt'); await browser.close(); srv.kill(); process.exit(1); }
  co = (await post(`/api/t/${id}/keys`, { role: 'admin', label: 'Co' }, { 'X-Token': tok })).key.key;
  ref = (await post(`/api/t/${id}/keys`, { role: 'ref', label: 'Arb' }, { 'X-Token': tok })).key.key;

  await step('animateur : tous les onglets s’affichent sans erreur', async () => {
    const tabs = await pg.$$eval('#hTabs button', (bs) => bs.map((b) => b.dataset.tab || b.textContent.trim()));
    if (tabs.length < 5) throw new Error('onglets manquants : ' + tabs.length);
    for (let i = 0; i < tabs.length; i++) { await pg.locator('#hTabs button').nth(i).click(); await wait(250); const len = await pg.evaluate(() => document.querySelector('#main').innerText.length); if (len < 20) throw new Error('onglet vide : ' + tabs[i]); }
    // mode avancé : tous les onglets, toutes les sections de paramètres
    await pg.evaluate(() => localStorage.setItem('tp_simple', '0')); await pg.reload(); await pg.waitForSelector('#hTabs button');
    const all = await pg.$$('#hTabs button');
    for (let i = 0; i < all.length; i++) { await pg.locator('#hTabs button').nth(i).click(); await wait(200); }
    await pg.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  });
  await step('animateur : lancer le tournoi, coup d’envoi, but, annulation du but', async () => {
    pg.on('dialog', (d) => d.accept());
    const tabs = await pg.$$('#hTabs button'); await tabs[0].click(); await wait(300);
    const start = await pg.$('.stage [data-a="start"]'); if (!start) throw new Error('bouton « Lancer le tournoi » introuvable');
    await start.click(); await wait(900);
    const st = async () => (await (await fetch(B + '/api/t/' + id)).json()).state;
    let S = await st(); if (!S.matches.length) throw new Error('aucun match généré');
    const kick = await pg.$('[data-a="startM"]'); if (!kick) throw new Error('bouton de coup d’envoi introuvable');
    await kick.click(); await wait(900); S = await st(); if (!S.matches.some((m) => m.status === 'live')) throw new Error('aucun match en direct après le coup d’envoi');
    const goal = await pg.$('[data-a="goal"]'); if (!goal) throw new Error('bouton « but » introuvable');
    await goal.click(); await wait(900); S = await st(); const live = S.matches.find((m) => m.status === 'live'); if (!live || (live.sa || 0) + (live.sb || 0) !== 1) throw new Error('le but n’est pas enregistré');
    const minus = await pg.$('[data-a="minus"]'); if (minus) { await minus.click(); await wait(900); S = await st(); const l2 = S.matches.find((m) => m.status === 'live'); if ((l2.sa || 0) + (l2.sb || 0) !== 0) throw new Error('l’annulation du but n’a pas marché'); }
  });
  await step('mobile 360 px : pas de défilement horizontal (animateur)', async () => {
    const p2 = await (await browser.newContext({ viewport: { width: 360, height: 780 } })).newPage(); watch(p2, 'mobile');
    await p2.goto(B + '/c/' + id + '#k=' + tok); await p2.waitForSelector('#hTabs button'); await wait(500);
    const over = await p2.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 2) throw new Error('débordement de ' + over + ' px');
    await p2.context().close();
  });
  for (const [name, url] of [['affichage', `/d/${id}`], ['spectateurs', `/w/${id}`], ['rapport', `/r/${id}`], ['terrain', `/f/${id}?t=1`], ['inscription', `/i/${id}`], ['impressions', `/p/${id}?m=sheets`], ['arbitre', `/a/${id}?k=${ref}`]]) {
    await step(name + ' : la page se charge sans erreur', async () => {
      const p = await (await browser.newContext({ viewport: { width: 400, height: 800 } })).newPage(); watch(p, name);
      const r = await p.goto(B + url); if (!r || r.status() >= 400) throw new Error('HTTP ' + (r && r.status())); await wait(1200);
      if ((await p.evaluate(() => document.body.innerText.length)) < 15) throw new Error('page vide');
      if (name !== 'impressions' && name !== 'rapport') { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 2) throw new Error('débordement horizontal ' + over + ' px'); }
      await p.context().close();
    });
  }
  await step('co-animateur : voit le tournoi, pas de bouton de suppression', async () => {
    const p = await (await browser.newContext({ viewport: { width: 1100, height: 900 } })).newPage(); watch(p, 'co');
    await p.goto(B + '/c/' + id + '#k=' + co); await p.waitForSelector('#hTabs button'); await p.evaluate(() => localStorage.setItem('tp_simple', '0')); await p.reload(); await p.waitForSelector('#hTabs button');
    const nb = (await p.$$('#hTabs button')).length; for (let i = 0; i < nb; i++) { await p.locator('#hTabs button').nth(i).click(); await wait(200); }
    if (await p.$('[data-a="delServer"]')) throw new Error('le co-animateur voit « Supprimer »');
    await p.context().close();
  });
  await step('bibliothèque : chercher un club, l’ajouter avec son logo, coller un logo, le retrouver à l’inscription', async () => {
    const st = TP.newState({ name: 'Clubs', sport: 'futsal', format: 'groups' }); st.settings.regOpen = true; st.settings.regAuto = false;
    const c = await post('/api/create', { state: st }, { 'X-Token': tok }); const p = await (await browser.newContext({ viewport: { width: 1100, height: 900 } })).newPage(); watch(p, 'clubs');
    const get = async () => (await (await fetch(B + '/api/t/' + c.id)).json()).state.teams;
    const paste = () => p.evaluate(async () => { const k = document.createElement('canvas'); k.width = k.height = 60; const x = k.getContext('2d'); x.fillStyle = '#c00'; x.fillRect(0, 0, 60, 60); const b = await new Promise((r) => k.toBlob(r)); const d = new DataTransfer(); d.items.add(new File([b], 'l.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    await p.goto(B + '/c/' + c.id + '#k=' + c.token); await p.waitForSelector('#hTabs button'); await p.locator('#hTabs button', { hasText: 'Équipes' }).click();
    await p.fill('#newTeam', 'lens'); await p.locator('.clsug [data-clk]', { hasText: 'RC Lens' }).first().click(); await wait(500);
    await p.fill('#newTeam', 'rc lens'); await p.locator('.clsug [data-clk]', { hasText: 'RC Lens' }).first().click(); await wait(500);
    await p.fill('#newTeam', 'AS Cessieu'); await p.press('#newTeam', 'Enter'); await wait(700);
    let t = await get(); if (t.map((x) => x.name).join() !== 'RC Lens,RC Lens 2,AS Cessieu' || !t[0].logo || !t[1].logo || t[1].club !== 'RC Lens' || t[2].logo) throw new Error('ajout incorrect : ' + t.map((x) => x.name + (x.logo ? '+' : '-')));
    for (const [i, v] of ['R1', 'd 2', 'Débrouillé'].entries()) { await p.locator('.trow .lvl').nth(i).fill(v); await p.locator('.trow .lvl').nth(i).press('Tab'); await wait(250); }
    await wait(500); t = await get(); if (t.map((x) => x.level).join() !== 'R1,D2,Débrouillé' || !(t[0].seed < t[1].seed && t[1].seed < t[2].seed)) throw new Error('niveaux : ' + JSON.stringify(t.map((x) => [x.level, x.seed])));
    if ((await p.$$('.trow input[type=color]')).length !== 1) throw new Error('la couleur doit disparaître quand il y a un logo');
    const xs = (s) => p.$$eval(s + ' > *', (l) => l.map((n) => Math.round(n.getBoundingClientRect().left))); const hx = await xs('.trow.h'), rx = await xs('.trow:not(.h)'); for (const i of [1, 2, 3, 4]) if (Math.abs(hx[i] - rx[i]) > 1) throw new Error('en-tête du tableau décalé : ' + hx + ' / ' + rx.slice(0, 7));
    if (process.env.SHOT) await p.locator('.trow').nth(1).locator('..').screenshot({ path: process.env.SHOT + '-row.png' });
    await p.locator('.trow .lgb').nth(2).click(); await p.waitForSelector('#lpOk'); if (!/AS%20Cessieu/.test(await p.getAttribute('[data-clweb]', 'href'))) throw new Error('lien de recherche');
    await paste(); await p.waitForSelector('#lpOk:not([disabled])'); await p.click('#lpOk'); await wait(900); t = await get(); if (!t[2].logo) throw new Error('logo collé absent');
    await p.click('[data-a="clubLib"]'); await p.fill('#clQ', 'cessieu'); await p.waitForSelector('#clR img'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '-lib.png' }); await p.click('.modal [data-a="closeModal"]');
    if (process.env.SHOT) { await p.fill('#newTeam', 'grenoble'); await wait(500); await p.screenshot({ path: process.env.SHOT + '-eq.png' }); }
    await p.goto(B + '/i/' + c.id); await p.setViewportSize({ width: 390, height: 900 }); await p.waitForSelector('#nm'); await p.fill('#nm', 'cessi'); await p.waitForSelector('.clsug [data-clk] img'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '-ins.png' });
    await p.locator('.clsug [data-clk]').first().click(); if ((await p.inputValue('#nm')) !== 'AS Cessieu 2') throw new Error('nom proposé : ' + (await p.inputValue('#nm'))); await p.waitForSelector('#lgp img');
    await p.fill('#lv', 'Débutant'); await p.click('#go'); await p.waitForSelector('.msg.ok'); await p.context().close();
  });
  await step('déconnexion de l’animateur', async () => {
    await pg.goto(B + '/c/' + id); await pg.waitForSelector('[data-a="logout"]'); await pg.click('[data-a="logout"]'); await wait(800);
    if (await pg.evaluate((i) => localStorage.getItem('tp_token_' + i), id)) throw new Error('jeton encore présent');
  });
  await step('aucune erreur JavaScript sur l’ensemble du parcours', async () => { if (errs.length) throw new Error(errs.slice(0, 6).join(' | ')); });

  await browser.close(); srv.kill('SIGTERM'); await wait(600); try { fs.rmSync(DIR, { recursive: true, force: true, maxRetries: 5 }); } catch (e) { /* nettoyage facultatif */ }
  console.log(`\n${n} étapes e2e OK` + (failed ? `, ${failed} ÉCHEC(S)` : '')); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
