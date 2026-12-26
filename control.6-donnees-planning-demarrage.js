/* control.js — partie 6/6 : Onglets Données et Planning, rendu principal, démarrage.
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
  /* ============ Onglet : Données ============ */
  function csvOut() {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['Phase', 'Tour', 'Heure', 'Terrain', 'Équipe A', 'Score A', 'Score B', 'Équipe B', 'Statut']];
    S.matches.filter((m) => !m.bye).sort(TP.sortByTime).forEach((m) => rows.push([m.stage, TP.matchLabel(S, m), TP.fmtT(m.t), TP.fieldName(S, m.field), TP.sideName(S, m, 'a'), m.sa == null ? '' : m.sa, m.sb == null ? '' : m.sb, TP.sideName(S, m, 'b'), m.status]));
    return '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n');
  }
  function tabData() {
    if (!bkData && !bkBusy) { bkBusy = true; fetch(`/api/t/${ID}/backup`, { headers: { 'X-Token': token }, cache: 'no-store' }).then((r) => r.json()).then((j) => { bkData = j; }).catch(() => { bkData = { on: false }; }).finally(() => { bkBusy = false; if (tab === 'data') render(true); }); }
    if (!logData && !logBusy) { logBusy = true; fetch(`/api/t/${ID}/log`, { headers: { 'X-Token': token }, cache: 'no-store' }).then((r) => r.json()).then((j) => { logData = j.log || []; }).catch(() => { logData = []; }).finally(() => { logBusy = false; if (tab === 'data') render(true); }); }
    return `<h2 class="sec">💾 Données</h2>
    <div class="grid g2">
      <div class="card"><h3>Exporter</h3><div class="col">
        <button class="btn" data-a="expJson">⬇ Sauvegarde complète (JSON)</button>
        <button class="btn" data-a="expCsv">⬇ Résultats (CSV pour Excel)</button>
        <a class="btn" href="/r/${ID}" target="_blank">🖨️ Rapport imprimable / PDF ↗</a></div></div>
      <div class="card"><h3>Importer / dupliquer</h3><div class="col">
        <label class="btn" style="cursor:pointer">⬆ Restaurer une sauvegarde JSON<input type="file" id="imp" accept=".json,application/json" hidden></label>
        <button class="btn" data-a="duplicate">⧉ Dupliquer (mêmes équipes et réglages, nouveau tournoi)</button></div></div>
      <div class="card"><h3>🛟 Sauvegarde automatique</h3><div class="col">
        <small class="mut">Ce navigateur garde une copie à chaque modification et une version toutes les 10 min. Si le serveur redémarre (Render gratuit), le tournoi est remis en ligne depuis cette copie.</small>
        ${snaps().slice().reverse().map((z, i) => `<div class="row" style="gap:.5rem;align-items:center"><span>🕒 ${new Date(z.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span><span class="mut grow">${z.state.teams.length} équipes · ${z.state.matches.filter((m) => m.status === 'done').length} matchs finis</span><button class="btn sm" data-a="restSnap" data-i="${snaps().length - 1 - i}">Restaurer</button></div>`).join('') || '<small class="mut">Aucune version enregistrée pour l’instant.</small>'}
        <button class="btn sm" data-a="snapNow">📌 Enregistrer une version maintenant</button>
        <button class="btn" data-a="expFull">⬇ Export complet (avec liens arbitres, inscriptions, journal)</button>
        <small class="mut">L’export complet permet de reprendre le tournoi sur un autre serveur : importez-le avec « Restaurer une sauvegarde JSON ».</small></div></div>
      <div class="card"><h3>☁️ Sauvegarde sur GitHub</h3><div class="col">
        ${!bkData ? '<small class="mut">Chargement…</small>' : bkData.on ? `<small>${bkData.err ? '⚠️ ' + esc(bkData.err) : bkData.last ? '✅ Dernière sauvegarde à ' + new Date(bkData.last).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '⏳ En attente du premier envoi'} · dépôt <b>${esc(bkData.repo)}</b>${bkData.pending ? ' · ' + bkData.pending + ' fichier(s) en attente' : ''}</small><button class="btn" data-a="bkNow">☁️ Sauvegarder maintenant</button><small class="mut">Envoi automatique après chaque saisie (groupé : au plus un envoi toutes les ${bkData.minGapSec || 20} s, GitHub limite à environ 500 envois par heure). Au redémarrage d’un serveur vide, tout est remis en place depuis ce dépôt.</small>` : '<small class="mut">Non configurée. Sur Render (Environment), ajoutez <b>BACKUP_GITHUB_REPO</b> (compte/depot-prive) et <b>BACKUP_GITHUB_TOKEN</b> (jeton GitHub avec droit « Contents : lecture et écriture » sur ce seul dépôt). Le dépôt doit être <b>privé</b>.</small>'}</div></div>
      <div class="card" style="grid-column:1/-1"><h3>🧾 Journal des modifications</h3><div class="col">
        ${logData ? (logData.length ? `<div style="max-height:22rem;overflow:auto;display:flex;flex-direction:column;gap:.25rem">${logData.map((l) => `<div class="row" style="gap:.6rem"><span class="mut" style="min-width:3.2em">${new Date(l.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span><b style="min-width:7em">${esc(l.by)}</b><span>${esc(l.txt)}</span></div>`).join('')}</div>` : '<small class="mut">Aucune modification de score enregistrée pour l’instant.</small>') : '<small class="mut">Chargement…</small>'}
        <button class="btn sm" data-a="refLog">↻ Actualiser</button></div></div>
      <div class="card"><h3>📜 Éditions & palmarès</h3><div class="col"><small class="mut">Édition en cours : n° ${S.meta.edition || 1}${(S.history || []).length ? ' · ' + S.history.length + ' édition(s) au palmarès' : ''}</small>
        <button class="btn" data-a="archive" ${started() ? '' : 'disabled'}>📜 Enregistrer cette édition au palmarès</button>
        <button class="btn warn" data-a="newEdition" ${started() ? '' : 'disabled'}>➕ Nouvelle édition (garde équipes, réglages et palmarès)</button></div></div>
      <div class="card"><h3>Réinitialiser</h3><div class="col">
        <button class="btn warn" data-a="resetKeep" ${started() ? '' : 'disabled'}>↺ Repartir de zéro en gardant les équipes</button>
        <button class="btn bad" data-a="resetAll">🗑 Tout effacer (équipes comprises)</button></div></div>
      ${isOwner ? '<div class="card"><h3>Zone sensible</h3><div class="col"><button class="btn bad" data-a="delServer">Supprimer ce tournoi du serveur</button><small class="mut">Les écrans et spectateurs seront déconnectés. Faites d’abord une sauvegarde.</small></div>' : '<div class="card"><h3>Zone sensible</h3><small class="mut">Seul l’animateur principal peut supprimer le tournoi du serveur.</small>'}</div>
    </div>`;
  }
  A.bkNow = async () => { UI.toast('Envoi en cours…', 'ok', 1500); try { const r = await fetch(`/api/t/${ID}/backup`, { method: 'POST', headers: { 'X-Token': token } }); bkData = await r.json(); UI.toast(bkData.err ? bkData.err : 'Sauvegarde envoyée', bkData.err ? 'bad' : 'ok', 5000); } catch (e) { UI.toast('Envoi impossible', 'bad'); } render(true); };
  A.refLog = () => { logData = null; render(true); };
  A.snapNow = () => { snapLocal(true); render(true); UI.toast('Version enregistrée', 'ok'); };
  A.restSnap = (d) => { const z = snaps()[+d.i]; if (!z || !confirm('Revenir à la version de ' + new Date(z.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' ? Le tournoi actuel sera remplacé.')) return; snapLocal(true); mutate((s) => { const id = s.id; Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, TP.hydrate(JSON.parse(JSON.stringify(z.state)))); s.id = id; }); UI.toast('Version restaurée', 'ok'); };
  A.expFull = async () => {
    try { const r = await fetch(`/api/t/${ID}/export`, { headers: { 'X-Token': token }, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); download(`tournoi-complet-${ID}.json`, await r.text(), 'application/json'); }
    catch (e) { UI.toast('Export impossible : ' + e.message, 'bad', 5000); }
  };
  A.expJson = () => download(`tournoi-${ID}.json`, JSON.stringify(S, null, 1), 'application/json');
  A.expCsv = () => download(`resultats-${ID}.csv`, csvOut(), 'text/csv;charset=utf-8');
  function importFile(el) {
    const f = el.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const o = JSON.parse(r.result);
        if (o && o.format === 'tournoi-pro') {
          if (!confirm('Cette sauvegarde complète va créer un NOUVEAU tournoi (liens arbitres conservés). Continuer ?')) { el.value = ''; return; }
          fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: r.result }).then((q) => q.json().then((d) => ({ ok: q.ok, d }))).then(({ ok, d }) => {
            if (!ok) return UI.toast(d.error || 'Import impossible', 'bad', 5000);
            remember(d.id, d.token, (o.state && o.state.meta && o.state.meta.name) || 'Tournoi importé'); window.open(`/c/${d.id}#k=${d.token}`, '_blank'); UI.toast('Tournoi importé : nouvel onglet ouvert', 'ok');
          }).catch(() => UI.toast('Import impossible', 'bad'));
          el.value = ''; return;
        }
        if (!o || !o.settings || !Array.isArray(o.matches)) throw new Error('fichier invalide');
        if (!confirm('Remplacer TOUT le tournoi actuel par cette sauvegarde ?')) return;
        mutate((s) => { const id = s.id; Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, TP.hydrate(o)); s.id = id; });
        UI.toast('Sauvegarde restaurée', 'ok');
      } catch (e) { UI.toast('Import impossible : ' + e.message, 'bad', 5000); }
      el.value = '';
    };
    r.readAsText(f);
  }
  A.archive = () => { mutate((s) => { TP.archiveEdition(s); }); UI.toast('Édition ajoutée au palmarès', 'ok'); };
  A.newEdition = () => { if (!confirm('Archiver cette édition au palmarès puis repartir de zéro (équipes et réglages conservés) ?')) return; mutate((s) => { TP.archiveEdition(s); TP.resetTournament(s, true); s.meta.edition = (s.meta.edition || 1) + 1; s.settings.date = ''; s.wall = []; }); fetch('/api/t/' + ID + '/social', { method: 'DELETE', headers: { 'X-Token': token } }).catch(() => {}); };
  A.resetKeep = () => { if (confirm('Effacer tous les matchs, scores et la phase finale, en gardant les équipes et les réglages ?')) mutate((s) => TP.resetTournament(s, true)); };
  A.resetAll = () => { if (confirm('Tout effacer, équipes comprises ?')) mutate((s) => TP.resetTournament(s, false)); };
  A.logout = () => UI.logout(['tp_token_' + ID, 'tp_state_' + ID, 'tp_snap_' + ID], '/');
  A.delServer = async () => {
    if (!isOwner) return UI.toast('Réservé à l’animateur principal', 'bad');
    if (!confirm('Supprimer définitivement ce tournoi du serveur ?')) return;
    await fetch('/api/t/' + ID, { method: 'DELETE', headers: { 'X-Token': token } });
    try { localStorage.setItem('tp_list', JSON.stringify(JSON.parse(localStorage.getItem('tp_list') || '[]').filter((t) => t.id !== ID))); } catch (e) { /* */ }
    location.href = '/';
  };
  A.duplicate = async () => {
    const c = TP.clone(S); TP.resetTournament(c, true); c.meta.name += ' (copie)'; c.display.mode = 'auto'; delete c.id;
    const r = await fetch('/api/create', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ state: c }) });
    const d = await r.json();
    if (!r.ok) return UI.toast(d.error || 'Erreur', 'bad');
    remember(d.id, d.token, c.meta.name);
    window.open(`/c/${d.id}#k=${d.token}`, '_blank');
  };
  function remember(id, tok, name) {
    try {
      const l = JSON.parse(localStorage.getItem('tp_list') || '[]').filter((t) => t.id !== id);
      l.unshift({ id, token: tok, name, ts: Date.now() });
      localStorage.setItem('tp_list', JSON.stringify(l.slice(0, 30)));
      localStorage.setItem('tp_token_' + id, tok);
    } catch (e) { /* */ }
  }


  /* ============ Onglet : Planning visuel (glisser-déposer) ============ */
  let planSel = null;
  const absentTxt = (m) => (S.teams.some((t) => t.present) && m.status === 'scheduled' && [m.a, m.b].some((id) => id && !(TP.team(S, id) || {}).present)) ? ' · ⏳ équipe pas encore arrivée' : '';
  function tabPlanning() {
    const F = Math.max(1, (S.settings.fields || []).length), ms = S.matches.filter((m) => !m.bye);
    // Lignes de la grille : les heures réellement utilisées + des lignes libres qui suivent la durée de CHAQUE créneau
    // (5 min en poule, 10 en quarts, 15 en finale…) au lieu d'un pas fixe.
    const brk = S.settings.breakMin || 0;
    const durAt = (t) => Math.max(1, ...ms.filter((m) => m.t === t).map((m) => TP.matchDur(S, m)));
    const real = [...new Set(ms.filter((m) => m.t != null).map((m) => m.t))].sort((a, b) => a - b);
    const times = new Set(real);
    if (!real.length) { const st = (S.settings.matchMin || 15) + brk; for (let i = 0; i < 4; i++) times.add(540 + i * st); }
    real.forEach((t, i) => {
      const stp = durAt(t) + brk, nxt = real[i + 1];
      for (let c = t + stp, k = 0; nxt != null ? c < nxt - 1 : k < 2; c += stp, k++) times.add(c);
    });
    const rowsT = [...times].sort((a, b) => a - b), conf = TP.conflicts(S), bad = new Set(); conf.forEach((c) => { bad.add(c.a); bad.add(c.b); });
    const chip = (m) => `<div class="pchip ${m.status} ${bad.has(m.id) ? 'bad' : ''} ${planSel === m.id ? 'sel' : ''}" draggable="${m.status === 'scheduled'}" data-pm="${m.id}"><small>${esc(TP.matchLabel(S, m))}${absentTxt(m)}</small><b>${esc(TP.sideName(S, m, 'a'))}</b> – <b>${esc(TP.sideName(S, m, 'b'))}</b></div>`;
    const grid = rowsT.map((t) => `<div class="prow"><div class="ptime">${TP.fmtT(t)}</div>${Array.from({ length: F }, (_, f) => { const m = ms.find((x) => x.t === t && (x.field == null ? 0 : x.field) === f); return `<div class="pcell ${m ? '' : 'free'}" data-pt="${t}" data-pf="${f}">${m ? chip(m) : '<span class="mut">libre</span>'}</div>`; }).join('')}</div>`).join('');
    const loose = ms.filter((m) => m.t == null && m.status === 'scheduled' && m.a && m.b);
    const rs = TP.restStats(S), nm = (id) => { const t = TP.team(S, id); return t ? t.name : id; };
    const restCard = rs ? `<div class="card" style="margin-bottom:1em"><h3>⚖️ Repos entre les matchs</h3><p class="mut">Chaque équipe doit attendre à peu près le même temps entre ses matchs. Repos mini ${rs.min} min · maxi ${rs.max} min · écart moyen entre équipes ${rs.spread} min.</p>
      <details><summary>Voir par équipe</summary><div style="max-height:30vh;overflow:auto">${rs.teams.map((t) => `<div class="row" style="justify-content:space-between;padding:.2em 0;border-top:1px solid var(--line)"><span>${esc(nm(t.id))}</span><small class="mut">${t.n} matchs · repos ${t.min}–${t.max} min (moy. ${t.avg})</small></div>`).join('')}</div></details>
      <div class="row" style="margin-top:.6em"><button class="btn sm" data-a="fairSched" ${S.matches.some((m) => m.status === 'scheduled' && !m.bye && m.stage !== 'ko') ? '' : 'disabled'}>⚖️ Rééquilibrer les matchs à venir</button><small class="mut">Les matchs déjà joués ou en cours ne bougent pas.</small></div></div>` : '';
    return `${restCard}<h2 class="sec">🗓️ Planning visuel <small class="mut">glissez un match vers une case — ou touchez un match puis la case</small></h2>
    ${conf.length ? `<div class="chip bad" style="margin-bottom:.7em">⚠ ${conf.length} conflit(s) : même équipe ou même terrain à la même heure (en rouge)</div>` : '<div class="chip ok" style="margin-bottom:.7em">✔ Aucun conflit</div>'}
    <div class="card pgrid" style="--F:${F}"><div class="prow ph"><div class="ptime"></div>${Array.from({ length: F }, (_, f) => `<div class="pfh">${esc(TP.fieldName(S, f))}</div>`).join('')}</div>${grid}</div>
    ${loose.length ? `<div class="card" style="margin-top:1em"><h3>Sans horaire</h3><div class="ptray" data-ptray="1">${loose.map(chip).join('')}</div></div>` : ''}
    <small class="mut">Seuls les matchs « à venir » se déplacent. Déposer sur un match à venir échange les deux.</small>`;
  }
  function placeMatch(id, t, f) {
    mutate((s) => {
      const m = TP.match(s, id); if (!m || m.status !== 'scheduled') return;
      const occ = s.matches.find((x) => !x.bye && x.id !== id && x.t === t && (x.field == null ? 0 : x.field) === f);
      if (occ && occ.status !== 'scheduled') return UI.toast('Ce créneau est occupé par un match en cours ou terminé', 'warn');
      if (occ) { occ.t = m.t; occ.field = m.field; }
      m.t = t; m.field = f;
    });
    planSel = null; render();
  }
  document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('[data-pm]'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.pm); e.dataTransfer.effectAllowed = 'move'; } });
  document.addEventListener('dragover', (e) => { if (e.target.closest && e.target.closest('[data-pt]')) e.preventDefault(); });
  document.addEventListener('drop', (e) => { const c = e.target.closest && e.target.closest('[data-pt]'); if (!c) return; e.preventDefault(); placeMatch(e.dataTransfer.getData('text/plain'), +c.dataset.pt, +c.dataset.pf); });
  document.addEventListener('click', (e) => {
    if (tab !== 'planning') return;
    const cell = e.target.closest('[data-pt]'), chipEl = e.target.closest('[data-pm]');
    if (planSel && cell) return placeMatch(planSel, +cell.dataset.pt, +cell.dataset.pf);
    if (chipEl) { const m = TP.match(S, chipEl.dataset.pm); if (m && m.status === 'scheduled') { planSel = planSel === m.id ? null : m.id; render(); } }
  });

  /* ============ Rendu principal ============ */
  const TABS = { live: tabLive, teams: tabTeams, inbox: tabInbox, settings: tabSettings, matches: tabMatches, planning: tabPlanning, tables: tabTables, bracket: tabBracket, display: tabDisplay, share: tabShare, data: tabData };
  function render(remote) {
    if (!S) return;
    updateHeader();
    if (document.getElementById('rbBody')) rbRender();
    const ae = document.activeElement;
    if (remote && ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && $('#main').contains(ae)) return; // ne pas casser la saisie en cours
    if (!TABS[tab] || (tab === 'bracket' && !visibleTabs().some((t) => t[0] === 'bracket'))) tab = 'live';
    const y = window.scrollY;
    $('#main').innerHTML = TABS[tab]();
    window.scrollTo(0, y);
    if (tab === 'share') { const e = $('#qrW'); if (e) UI.qr(e, `${UI.baseUrl(S)}/w/${ID}`, 240); }
    if (tab === 'display') mountPreview();
    if (tab === 'share') { mountShareQR(); if (!keysData) loadKeys(); }
  }

  /* ============ Démarrage ============ */
  function startNet() {
    net = UI.connect({
      id: ID, role: 'control',
      onState: (st, kind, meta) => {
        if (kind === 'patch' && meta.by === CID) return;
        if (kind === 'full' && S && dirty) return;
        if (kind === 'patch' && S && dirty && meta.patch) TP.patch(S, meta.patch); else S = TP.clone(st);
        persistLocal(); render(kind === 'patch');
      },
      onInbox: (d) => { loadInbox(); },
      onPresence: (p) => { pres = p; updateHeader(); if (tab === 'share' || (tab === 'live' && !started())) render(true); },
      onStatus: (s) => { if (s === 'on' && !dirty && conn !== 'saving') setConn('ok'); else if (s === 'off') setConn('off'); },
      onGone: () => fatal('Ce tournoi a été supprimé', 'Il n’existe plus sur le serveur.'),
    });
    loadInbox();
    tickTimer = setInterval(() => { if (S) { UI.tick(document, S, now()); checkWaits(); } }, 500);
    setInterval(() => { if (S && UI.activeAnnouncements && tab === 'live' && S.announcements.some((a) => a.ttl)) render(true); }, 15000);
  }

  async function boot() {
    const h = new URLSearchParams(location.hash.slice(1));
    token = h.get('k') || localStorage.getItem('tp_token_' + ID);
    if (h.get('k')) { localStorage.setItem('tp_token_' + ID, h.get('k')); history.replaceState(null, '', location.pathname); }
    if (!token) { document.body.innerHTML = '<div id="lgroot"></div>'; return UI.login(document.getElementById('lgroot'), ID, { msg: 'Ce lien est incomplet. Saisissez votre code de reconnexion (animateur ou co-animateur).' }); }
    try { const me = await (await fetch('/api/t/' + ID + '/me', { headers: { 'X-Token': token }, cache: 'no-store' })).json(); if (me && me.role) isOwner = me.role === 'full'; } catch (e) { /* */ }
    let r;
    try { r = await fetch('/api/t/' + ID, { cache: 'no-store' }); } catch (e) { r = { status: 0 }; }
    if (r.status === 0) {
      let local = null; try { local = JSON.parse(localStorage.getItem('tp_state_' + ID) || 'null'); } catch (e2) { /* */ }
      if (!local) return fatal('Serveur injoignable', 'Vérifiez votre connexion puis rechargez la page.');
      S = TP.hydrate(local); dirty = true; conn = 'off';
      UI.toast('Hors ligne : travail sur la copie de cet appareil, synchronisation automatique au retour du réseau', 'warn', 7000);
      remember(ID, token, S.meta.name); $('#boot').remove(); $('#top').hidden = false; $('#main').hidden = false;
      buildHeader(); render(); startNet(); flush(); return;
    }
    if (r.status === 404) {
      let local = null; try { local = JSON.parse(localStorage.getItem('tp_state_' + ID) || 'null'); } catch (e) { /* */ }
      if (!local) return fatal('Tournoi introuvable', 'Le code est peut-être erroné, ou le serveur a été réinitialisé.');
      S = TP.hydrate(local);
      UI.toast('Serveur réinitialisé : tournoi restauré depuis cet appareil', 'warn', 6000);
      dirty = true; flush();
    } else { const d = await r.json(); S = TP.hydrate(d.state); }
    remember(ID, token, S.meta.name);
    fetch('/api/info').then((x) => x.json()).then((i) => { lanInfo = i; }).catch(() => {});
    $('#boot').remove(); $('#top').hidden = false; $('#main').hidden = false;
    buildHeader(); persistLocal(); render(); startNet();
  }
  window.addEventListener('online', () => { if (dirty) flush(); if (net && net.refetch && !dirty) net.refetch(); });
  window.addEventListener('beforeunload', (e) => { if (dirty && conn === 'off') { e.preventDefault(); e.returnValue = ''; } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  boot();
})();
