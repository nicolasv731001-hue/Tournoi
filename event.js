/* Tournoi Pro — page d'un événement multi-catégories (U9, U10, U11…) */
(function () {
  'use strict';
  const esc = TP.esc, EID = location.pathname.split('/')[2], $app = document.getElementById('app');
  let KEY = (location.hash.match(/k=([A-Za-z0-9]+)/) || [])[1] || '';
  if (KEY) { try { localStorage.setItem('tp_ev_' + EID, KEY); } catch (e) { /* */ } } else { try { KEY = localStorage.getItem('tp_ev_' + EID) || ''; } catch (e) { /* */ } }
  const printMode = new URLSearchParams(location.search).get('print');
  let D = null, keys = {}, shown = '', COM = {}, comOpen = false;
  const THEMES = [['', 'Ne pas changer'], ['night', 'Nuit (bleu)'], ['day', 'Jour (clair)'], ['stadium', 'Stade (vert)'], ['flame', 'Flamme (rouge)'], ['gold', 'Or & noir'], ['ocean', 'Océan'], ['royal', 'Royal']];
  const base = () => UI.baseUrl({ meta: {} });
  const url = (p) => location.origin + p;

  async function load() {
    try {
      const r = await fetch('/api/event/' + EID, { headers: { 'X-Token': KEY }, cache: 'no-store' });
      if (!r.ok) return $app.innerHTML = '<div class="empty"><b>🔎</b>Événement introuvable.</div>';
      D = await r.json(); document.title = D.name;
      const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && $app.contains(ae)) return;
      if (D.admin) await loadKeys();
      render();
    } catch (e) { /* hors ligne : on garde l'affichage */ }
  }
  async function loadKeys() {
    for (const c of D.cats) {
      try { const r = await fetch(`/api/t/${c.tid}/keys`, { headers: { 'X-Token': c.token }, cache: 'no-store' }); if (r.ok) keys[c.tid] = (await r.json()).keys; } catch (e) { /* */ }
    }
  }
  const stageTxt = (c) => ({ setup: 'Préparation', groups: 'Poules', ko: 'Phase finale', swiss: 'Suisse', done: 'Terminé' }[c.stage] || '');
  function render() {
    if (printMode) return renderPrint();
    const live = [], next = [];
    D.cats.forEach((c) => { c.live.forEach((m) => live.push(Object.assign({ cat: c.label }, m))); c.next.forEach((m) => next.push(Object.assign({ cat: c.label }, m))); });
    const byField = {}; live.forEach((m) => { (byField[m.fieldName || 'Terrain'] = byField[m.fieldName || 'Terrain'] || []).push(m); });
    next.sort((a, b) => (a.t || 0) - (b.t || 0));
    let h = `<div class="mhead"><h1>🏆 ${esc(D.name)}</h1><div class="sub">${D.cats.length} catégorie(s)${D.admin ? ' · <b style="color:var(--ok)">mode organisateur</b>' : ''}</div>${D.admin ? '<div style="margin-top:.4rem"><button class="btn sm ghost" data-logout="' + 'tp_ev_' + EID + '" data-to="/">⎋ Se déconnecter</button></div>' : ''}</div>`;
    h += `<h2>Catégories</h2><div class="cats">${D.cats.map((c) => `<div class="mcard cat"><div class="lb">${esc(c.label)}</div><div class="mut">${esc(stageTxt(c))} · ${c.teams} équipe(s)</div><div class="mut">${c.done}/${c.total} matchs${c.live.length ? ' · <b style="color:var(--live)">🔴 ' + c.live.length + ' en direct</b>' : ''}</div><div class="qr" data-qr="${url('/w/' + c.tid)}"></div><a class="btn pri block" href="/w/${c.tid}">Suivre ${esc(c.label)}</a>${c.regOpen ? `<a class="btn block" style="margin-top:.4rem" href="/i/${c.tid}">📝 Inscrire une équipe</a>` : ''}</div>`).join('')}</div>`;
    h += `<h2>🔴 En direct${live.length ? '' : ' <small class="mut">— aucun match en cours</small>'}</h2>`;
    if (live.length) h += `<div class="cats">${Object.entries(byField).map(([f, l]) => `<div class="mcard"><h3>📍 ${esc(f)}</h3><div class="fl">${l.map((m) => `<div class="it"><span><b>${esc(m.cat)}</b> · ${esc(m.a)} – ${esc(m.b)}</span><b>${m.sc ? m.sc.join(' – ') : ''}</b></div>`).join('')}</div></div>`).join('')}</div>`;
    if (next.length) h += `<h2>⏭ À suivre</h2><div class="mcard"><div class="fl">${next.slice(0, 12).map((m) => `<div class="it"><span>${esc(TP.fmtT(m.t))} · <b>${esc(m.cat)}</b> · ${esc(m.a)} – ${esc(m.b)}</span><span class="mut">${esc(m.fieldName || '')}</span></div>`).join('')}</div></div>`;
    if (D.admin) h += admin();
    $app.innerHTML = h;
    document.querySelectorAll('[data-qr]').forEach((e) => UI.qr(e, e.dataset.qr, 150));
  }
  function admin() {
    const cv = (k, d) => esc(COM[k] != null ? COM[k] : d);
    const f = (label, k, type, d, extra) => `<label class="f" style="display:block;margin-top:.5rem">${label}<input type="${type}" data-com="${k}" value="${cv(k, d)}" ${extra || ''} style="display:block;width:100%"></label>`;
    let h = `<h2>⚙️ Réglages communs <small class="mut">appliqués à toutes les catégories d’un coup</small></h2><details class="mcard" id="comBox" ${comOpen ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">Terrains, horaires, pause de midi, thème, partenaires</summary>
      <label class="f" style="display:block;margin-top:.5rem">Terrains (un par ligne)<textarea data-com="fields" rows="3" style="display:block;width:100%">${cv('fields', 'Terrain 1\nTerrain 2')}</textarea></label>
      ${f('Date', 'date', 'date', '')}${f('Heure de début', 'startTime', 'time', '09:00')}${f('Durée d’un match de poule (min)', 'matchMin', 'number', '15', 'min="1" max="240"')}${f('Phase finale : durée d’un match (min, 0 = comme la poule)', 'koMin', 'number', '0', 'min="0" max="240"')}${f('Finale : durée (min, 0 = comme la phase finale)', 'finalMin', 'number', '0', 'min="0" max="240"')}<label class="f" style="display:block;margin-top:.5rem">Poules : une ou deux mi-temps ?<select data-com="periods" style="display:block;width:100%"><option value="1" ${String(cv('periods','2'))==='1'?'selected':''}>Une seule période</option><option value="2" ${String(cv('periods','2'))==='2'?'selected':''}>Deux mi-temps</option><option value="4" ${String(cv('periods','2'))==='4'?'selected':''}>Quatre quart-temps</option></select></label><label class="f" style="display:block;margin-top:.5rem">Phase finale : mi-temps<select data-com="koPer" style="display:block;width:100%"><option value="0" ${cv('koPer','0')==='0'?'selected':''}>Comme la phase précédente</option><option value="1" ${String(cv('koPer','0'))==='1'?'selected':''}>Une seule période</option><option value="2" ${String(cv('koPer','0'))==='2'?'selected':''}>Deux mi-temps</option><option value="4" ${String(cv('koPer','0'))==='4'?'selected':''}>Quatre quart-temps</option></select></label><label class="f" style="display:block;margin-top:.5rem">Finale : mi-temps<select data-com="finalPer" style="display:block;width:100%"><option value="0" ${cv('finalPer','0')==='0'?'selected':''}>Comme la phase précédente</option><option value="1" ${String(cv('finalPer','0'))==='1'?'selected':''}>Une seule période</option><option value="2" ${String(cv('finalPer','0'))==='2'?'selected':''}>Deux mi-temps</option><option value="4" ${String(cv('finalPer','0'))==='4'?'selected':''}>Quatre quart-temps</option></select></label>${f('Pause entre deux matchs (min)', 'breakMin', 'number', '5', 'min="0" max="120"')}${f('Pause de midi : début', 'lunchStart', 'time', '12:30')}${f('Pause de midi : durée (min, 0 = aucune)', 'lunchMin', 'number', '0', 'min="0" max="240"')}${f('Lieu', 'location', 'text', '', 'maxlength="60"')}${f('Organisateur', 'organizer', 'text', '', 'maxlength="60"')}
      <label class="f" style="display:block;margin-top:.5rem">Thème<select data-com="theme" style="display:block;width:100%">${THEMES.map(([v, l]) => `<option value="${v}" ${COM.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f" style="display:block;margin-top:.5rem">Partenaires (un par ligne : texte ou adresse https:// d’un logo — vide = ne pas changer)<textarea data-com="sponsors" rows="3" style="display:block;width:100%">${cv('sponsors', '')}</textarea></label>
      <label style="display:block;margin-top:.5rem"><input type="checkbox" data-com="sponsorBand" ${COM.sponsorBand ? 'checked' : ''}> Bandeau de partenaires qui défile en bas de l’écran</label>
      <button class="btn pri block" id="comApply" style="margin-top:.8rem">Appliquer à toutes les catégories</button><small class="mut">Si des matchs ont déjà été créés, leurs horaires sont recalculés (sauf les matchs terminés).</small></details>
      <h2>🎛️ Organisation</h2><div class="mcard"><div class="row" style="flex-wrap:wrap;gap:.5rem"><button class="btn" id="addCat">+ Ajouter une catégorie</button><a class="btn" href="?print=1">🖨 Affiches QR (une par catégorie)</a><a class="btn" href="?print=access">🖨 QR des accès (arbitres, animateurs)</a></div></div>`;
    h += D.cats.map((c) => {
      const ks = keys[c.tid] || [];
      return `<div class="mcard"><h3>${esc(c.label)} <small class="mut">${esc(c.name)}</small></h3><div class="row" style="flex-wrap:wrap;gap:.4rem;margin-bottom:.5rem"><a class="btn pri sm" href="/c/${c.tid}#k=${c.token}">🎛️ Contrôle</a><a class="btn sm" href="/d/${c.tid}" target="_blank">📺 Écran</a><button class="btn sm" data-key="${c.tid}" data-role="ref">+ Arbitre</button><button class="btn sm" data-key="${c.tid}" data-role="admin">+ Co‑animateur</button></div>
        ${ks.map((k) => { const u = k.role === 'admin' ? url(`/c/${c.tid}#k=${k.key}`) : url(`/a/${c.tid}?k=${k.key}`); return `<div class="row" style="justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding:.4rem 0"><span>${k.role === 'admin' ? '🎛️ Co‑animateur' : '🎽 Arbitre'} <b>${esc(k.label)}</b>${k.field != null ? ' · terrain ' + (k.field + 1) : ''}</span><span class="row"><div data-qr="${esc(u)}" style="background:#fff;padding:4px;border-radius:6px"></div><button class="btn sm" data-copy="${esc(u)}">Lien</button></span></div>`; }).join('') || '<small class="mut">Aucun arbitre ni co‑animateur.</small>'}</div>`;
    }).join('');
    return h;
  }
  function renderPrint() {
    document.body.classList.add('print');
    const bar = `<div class="pbar"><b>${esc(D.name)}</b><span style="flex:1"></span><button class="btn" onclick="print()">🖨️ Imprimer / enregistrer en PDF</button><a class="btn" href="/e/${EID}">← Retour</a></div>`;
    const pz = (t, sub, u) => `<div class="pz"><h1>${esc(D.name)}</h1><div class="lb">${esc(t)}</div><div class="t">${esc(sub)}</div><div class="qrp" data-qr="${esc(u)}"></div><div class="t" style="font-size:5mm;word-break:break-all">${esc(u)}</div></div>`;
    let pages = '';
    if (printMode === 'access' && D.admin) D.cats.forEach((c) => (keys[c.tid] || []).forEach((k) => { pages += pz(c.label, (k.role === 'admin' ? 'Co‑animateur : ' : 'Arbitre : ') + k.label + (k.field != null ? ' · terrain ' + (k.field + 1) : '') + ' — NE PAS DIFFUSER', k.role === 'admin' ? url(`/c/${c.tid}#k=${k.key}`) : url(`/a/${c.tid}?k=${k.key}`)); }));
    else D.cats.forEach((c) => { pages += pz(c.label, 'Scannez pour suivre les résultats en direct', url('/w/' + c.tid)); });
    $app.innerHTML = bar; document.getElementById('sheets').innerHTML = pages || '<div class="empty" style="color:#111">Aucun accès créé.</div>';
    document.querySelectorAll('[data-qr]').forEach((e) => UI.qr(e, e.dataset.qr, e.closest('.pz') ? 300 : 150));
  }
  document.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-copy]'); if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); c.textContent = 'Copié ✔'; } catch (x) { prompt('Lien :', c.dataset.copy); } return; }
    const k = e.target.closest('[data-key]');
    if (k) {
      const cat = D.cats.find((x) => x.tid === k.dataset.key), label = prompt(k.dataset.role === 'admin' ? 'Nom du co‑animateur' : 'Nom de l’arbitre (ex : Arbitre terrain 1)', ''); if (label === null) return;
      let field = null; if (k.dataset.role === 'ref') { const f = prompt('Numéro du terrain (vide = tous)', ''); if (f === null) return; field = f === '' || isNaN(parseInt(f, 10)) ? null : Math.max(0, parseInt(f, 10) - 1); }
      await fetch(`/api/t/${cat.tid}/keys`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': cat.token }, body: JSON.stringify({ role: k.dataset.role, label, field }) });
      return load();
    }
    if (e.target.id === 'comApply') {
      const g = COM, body = { settings: {}, meta: {} };
      ['startTime', 'lunchStart', 'matchMin', 'koMin', 'finalMin', 'periods', 'koPer', 'finalPer', 'breakMin', 'lunchMin', 'date'].forEach((k) => { if (g[k] != null && g[k] !== '') body.settings[k] = g[k]; });
      if (g.fields && g.fields.trim()) body.settings.fields = g.fields.split(/\n/).map((x) => x.trim()).filter(Boolean);
      ['location', 'organizer'].forEach((k) => { if (g[k]) body.meta[k] = g[k]; });
      if (g.theme) body.theme = g.theme;
      if (g.sponsors && g.sponsors.trim()) body.sponsors = g.sponsors.split(/\n/).map((x) => x.trim()).filter(Boolean);
      if (g.sponsorBand != null) body.sponsorBand = !!g.sponsorBand;
      const r = await fetch(`/api/event/${EID}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': KEY }, body: JSON.stringify(body) });
      e.target.textContent = r.ok ? '✔ Appliqué à toutes les catégories' : 'Erreur : ' + r.status; setTimeout(() => { if (e.target) e.target.textContent = 'Appliquer à toutes les catégories'; }, 2500);
      return;
    }
    if (e.target.id === 'addCat') {
      const label = prompt('Nom de la nouvelle catégorie (ex : U12)', ''); if (!label) return;
      const st = TP.newState({ name: D.name + ' — ' + label, sport: 'football', format: 'groups' });
      await fetch(`/api/event/${EID}/cat`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': KEY }, body: JSON.stringify({ label, state: st }) });
      load();
    }
  });
  document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.com; if (k) COM[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; });
  document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.com; if (k && e.target.type === 'checkbox') COM[k] = e.target.checked; });
  document.addEventListener('toggle', (e) => { if (e.target.id === 'comBox') comOpen = e.target.open; }, true);
  load(); if (!printMode) setInterval(load, 6000);
})();
