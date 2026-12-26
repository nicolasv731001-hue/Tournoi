/* control.js — partie 4/6 : Extras du direct, Matchs, Classements, Phase finale.
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
  /* ============ Extras du direct : tirs au but, attente/forfait, commentaires, tirage ============ */
  const matchOpt = (list) => list.map((m) => `<option value="${m.id}">${esc(TP.fmtT(m.t))} · ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</option>`).join('');
  function shootBox() {
    const so = S.shootout;
    if (so) {
      const m = getM(so.mid); if (!m) return '';
      const col = (side) => { const k = so[side]; return `<div class="card" style="flex:1;min-width:14em"><h3>${UI.sideTm(S, m, side)} <b style="font-size:1.6rem">${k.filter(Boolean).length}</b></h3><div style="font-size:1.6rem;min-height:2em">${k.map((v) => (v ? '✅' : '❌')).join(' ')}</div><div class="row"><button class="btn ok" data-a="kick" data-side="${side}" data-v="1">✔ Marqué</button><button class="btn bad" data-a="kick" data-side="${side}" data-v="0">✘ Raté</button><button class="btn sm ghost" data-a="unkick" data-side="${side}">↶</button></div></div>`; };
      return `<h2 class="sec">🥅 Tirs au but <small class="mut">affichés sur l’écran projeté</small></h2><div class="row" style="align-items:stretch;flex-wrap:wrap">${col('a')}${col('b')}</div><div class="row" style="margin-top:.6em"><button class="btn pri" data-a="shootEnd">✔ Terminer et enregistrer le résultat</button><button class="btn ghost" data-a="shootClose">Fermer sans enregistrer</button></div>`;
    }
    const l = S.matches.filter((m) => !m.bye && m.a && m.b && m.status !== 'scheduled').sort(TP.sortByTime).reverse().slice(0, 8);
    return l.length ? `<div class="row nw"><select id="soM">${matchOpt(l)}</select><button class="btn" data-a="shootStart">🥅 Lancer une séance de tirs au but</button></div>` : '';
  }
  A.shootStart = () => { const id = $('#soM').value; mutate((s) => { s.shootout = { mid: id, a: [], b: [], ts: now() }; }, { noHist: true }); };
  A.kick = (d) => mutate((s) => { if (s.shootout) s.shootout[d.side].push(d.v === '1'); }, { noHist: true });
  A.unkick = (d) => mutate((s) => { if (s.shootout) s.shootout[d.side].pop(); }, { noHist: true });
  A.shootClose = () => mutate((s) => { s.shootout = null; });
  A.shootEnd = () => mutate((s) => {
    const so = s.shootout, m = TP.match(s, so.mid), pa = so.a.filter(Boolean).length, pb = so.b.filter(Boolean).length;
    if (m) { m.pa = pa; m.pb = pb; if (m.tie) { const t = TP.tie(s, m.tie); if (t && pa !== pb) { /* le départage est lu par refreshKO via pa/pb */ } } }
    s.event = { id: TP.uid('e'), type: 'flash', ts: now(), title: `Tirs au but : ${TP.sideName(s, m, 'a')} ${pa} – ${pb} ${TP.sideName(s, m, 'b')}`, sub: '' };
    s.shootout = null;
  });

  function waitBox() {
    const ws = Object.entries(S.waits || {});
    const up = TP.upcoming(S, 12);
    const rows = ws.map(([mid, w]) => { const m = getM(mid); if (!m) return ''; return `<div class="card inb"><div>⏳ <b>${esc(TP.sideName(S, m, w.side))}</b> attendu(e) — ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}<br><b class="t" data-until="${w.until}" style="font-size:1.6rem">--:--</b></div><div class="row"><button class="btn bad" data-a="waitForfeit" data-id="${mid}">Forfait maintenant</button><button class="btn ok" data-a="waitCancel" data-id="${mid}">L’équipe est arrivée</button></div></div>`; }).join('');
    return `${rows}${up.length ? `<div class="row nw"><select id="wM">${matchOpt(up)}</select><select id="wS" style="width:9em"><option value="a">Équipe 1</option><option value="b">Équipe 2</option></select><input type="number" id="wMin" value="5" min="1" max="60" style="width:5em" title="minutes"><button class="btn" data-a="waitStart">⏳ Attendre une équipe</button></div>` : ''}`;
  }
  A.waitStart = () => {
    const mid = $('#wM').value, side = $('#wS').value, min = Math.max(1, +$('#wMin').value || 5);
    mutate((s) => {
      const m = TP.match(s, mid); s.waits = s.waits || {};
      s.waits[mid] = { side, until: now() + min * 60000 };
      s.announcements.unshift({ id: TP.uid('a'), text: `⏳ ${TP.sideName(s, m, side)} est attendu(e) pour ${TP.sideName(s, m, 'a')} – ${TP.sideName(s, m, 'b')} : forfait dans ${min} min`, level: 'important', ttl: min * 60, ts: now() });
    });
  };
  A.waitCancel = (d) => mutate((s) => { delete s.waits[d.id]; });
  function doForfeit(id) {
    mutate((s) => {
      const w = (s.waits || {})[id], m = TP.match(s, id); if (!w || !m) return;
      TP.declareForfeit(s, id, w.side, now()); delete s.waits[id];
      s.announcements.unshift({ id: TP.uid('a'), text: `Forfait de ${TP.sideName(s, m, w.side)} (${TP.sideName(s, m, 'a')} – ${TP.sideName(s, m, 'b')})`, level: 'important', ttl: 300, ts: now() });
    });
  }
  A.waitForfeit = (d) => { if (confirm('Déclarer le forfait de cette équipe ?')) doForfeit(d.id); };
  function checkWaits() {
    if (!S || !S.waits) return;
    Object.entries(S.waits).forEach(([id, w]) => { const m = getM(id); if (!m || m.status !== 'scheduled') return mutate((s) => { delete s.waits[id]; }, { noHist: true }); if (now() >= w.until) doForfeit(id); });
    document.querySelectorAll('[data-until]').forEach((e) => { const r = Math.max(0, Math.round((+e.dataset.until - now()) / 1000)); e.textContent = TP.fmtClock(r * 1000); });
  }

  function feedBox() {
    return `<div class="row nw"><input type="text" id="feedT" placeholder="Commentaire : « Belle parade du gardien ! »" maxlength="120"><button class="btn" data-a="feedAdd">💬 Publier</button></div>${(S.feed || []).slice(0, 5).map((f) => `<div class="ann info" style="margin-top:.4em"><span class="grow">${esc(f.text)}</span><button class="btn sm ghost" data-a="feedDel" data-id="${f.id}">✕</button></div>`).join('')}`;
  }
  A.feedAdd = () => { const v = $('#feedT').value.trim(); if (!v) return; mutate((s) => { s.feed = s.feed || []; s.feed.unshift({ id: TP.uid('f'), ts: now(), text: v.slice(0, 120) }); s.feed = s.feed.slice(0, 50); }, { noHist: true }); const i = $('#feedT'); if (i) i.focus(); };
  A.feedDel = (d) => mutate((s) => { s.feed = s.feed.filter((f) => f.id !== d.id); }, { noHist: true });

  function raffleBox() {
    return `<div class="row nw"><select id="rfP"><option value="preds">Parmi les pronostiqueurs</option><option value="teams">Parmi les équipes</option><option value="list">Parmi une liste (ci-dessous)</option></select><button class="btn" data-a="raffle">🎲 Tirer au sort</button></div><textarea id="rfL" rows="2" placeholder="Pour « liste » : un nom par ligne" style="margin-top:.4em"></textarea>`;
  }
  A.raffle = async () => {
    const mode = $('#rfP').value; let names = [];
    if (mode === 'teams') names = S.teams.map((t) => t.name);
    else if (mode === 'list') names = $('#rfL').value.split('\n').map((x) => x.trim()).filter(Boolean);
    else { try { const r = await fetch(`/api/t/${ID}/pool`, { headers: { 'X-Token': token } }); names = (await r.json()).names || []; } catch (e) { /* */ } }
    if (names.length < 1) return UI.toast('Personne à tirer au sort', 'warn');
    const winner = names[Math.floor(Math.random() * names.length)];
    mutate((s) => { s.event = { id: TP.uid('e'), type: 'raffle', ts: now(), names: TP.shuffle(names.slice()).slice(0, 40), winner }; }, { noHist: true });
    UI.toast('🎉 Gagnant : ' + winner, 'ok', 8000);
  };
  function extrasBox() {
    const sec2 = (t, b) => `<h2 class="sec">${t}</h2><div class="card">${b}</div>`;
    const so = shootBox();
    return (S.shootout ? so : (so ? `<h2 class="sec">🥅 Tirs au but</h2><div class="card">${so}</div>` : '')) + sec2('⏳ Équipe absente / forfait', waitBox()) + sec2('💬 Commentaire en direct', feedBox()) + sec2('🎲 Tirage au sort', raffleBox());
  }

  /* ---- retards & échanges (onglet Matchs) ---- */
  function delayBox() {
    const sch = S.matches.filter((m) => !m.bye && m.status === 'scheduled' && m.a && m.b).sort(TP.sortByTime).slice(0, 30);
    return `<div class="card" style="margin-bottom:1em"><h3>⏱ Retard & échange</h3><div class="row" style="flex-wrap:wrap"><span class="mut">Décaler tout le planning à venir :</span>${[-5, 5, 10, 15, 30].map((d) => `<button class="btn sm" data-a="shift" data-d="${d}">${d > 0 ? '+' : ''}${d} min</button>`).join('')}<button class="btn sm" data-a="shiftAsk">Autre…</button></div>
      ${sch.length > 1 ? `<div class="row nw" style="margin-top:.6em"><select id="swA">${matchOpt(sch)}</select><span>⇄</span><select id="swB">${matchOpt(sch.slice(1).concat(sch[0]))}</select><button class="btn sm" data-a="swap">Échanger</button></div>` : ''}</div>`;
  }
  const notify = (s, text, ttl) => { s.announcements.unshift({ id: TP.uid('a'), text, level: 'important', ttl: ttl || 900, ts: now() }); s.announcements = s.announcements.slice(0, 20); };
  A.shift = (d) => { const dd = +d.d; mutate((s) => { const n = TP.shiftSchedule(s, dd, 0); if (n) notify(s, `⏱ Planning ${dd > 0 ? 'décalé de ' + dd : 'avancé de ' + -dd} min`); }); };
  A.shiftAsk = async () => { const v = await ask('Décaler le planning', 'Minutes (négatif pour avancer)', '10'); if (v == null || isNaN(parseInt(v, 10))) return; A.shift({ d: parseInt(v, 10) }); };
  A.swap = () => { const a = $('#swA').value, b = $('#swB').value; if (a === b) return UI.toast('Choisissez deux matchs différents', 'warn'); mutate((s) => { if (TP.swapMatches(s, a, b)) notify(s, '🔄 Deux matchs ont été échangés : consultez le planning'); }); };

  /* ============ Onglet : Matchs ============ */
  function matchField(el) {
    const id = el.dataset.id, f = el.dataset.mf;
    mutate((s) => {
      const m = TP.match(s, id); if (!m) return;
      if (f === 't') m.t = el.value ? TP.parseT(el.value) : null;
      else if (f === 'field') m.field = el.value === '' ? null : +el.value;
      else if (f === 'sa' || f === 'sb') {
        m[f] = el.value === '' ? null : Math.max(0, parseInt(el.value, 10) || 0);
        if (m.status === 'scheduled') { m.status = 'done'; m.endedAt = now(); if (m.sa == null) m.sa = 0; if (m.sb == null) m.sb = 0; }
      } else if (f === 'status') {
        if (el.value === 'live' && m.status !== 'live') TP.act.start(s, id, now(), localMin());
        else if (el.value === 'done' && m.status !== 'done') { if (m.status === 'scheduled') { m.sa = m.sa || 0; m.sb = m.sb || 0; } TP.act.end(s, id, now()); }
        else if (el.value === 'scheduled') TP.resetMatch(m);
      }
    });
  }
  function tabMatches() {
    const x = S.settings;
    let list = S.matches.filter((m) => !m.bye);
    if (mf.stage !== 'all') list = list.filter((m) => m.stage === mf.stage);
    if (mf.group !== 'all') list = list.filter((m) => m.stage === 'group' && String(m.group) === mf.group);
    if (mf.status !== 'all') list = list.filter((m) => m.status === mf.status);
    if (mf.q) { const q = mf.q.toLowerCase(); list = list.filter((m) => (TP.sideName(S, m, 'a') + ' ' + TP.sideName(S, m, 'b')).toLowerCase().includes(q)); }
    list.sort(TP.sortByTime);
    const conf = TP.conflicts(S);
    const dBox = started() ? delayBox() : '';
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const rows = list.map((m) => `<div class="mrow ${m.status}"><input type="time" data-mf="t" data-id="${m.id}" value="${m.t != null ? TP.fmtT(m.t) : ''}"><select data-mf="field" data-id="${m.id}"><option value="">–</option>${x.fields.map((f, i) => `<option value="${i}" ${m.field === i ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
      <div class="lab">${esc(TP.matchLabel(S, m))}</div><div class="a">${UI.sideTm(S, m, 'a')}</div>
      <input type="number" min="0" data-mf="sa" data-id="${m.id}" value="${m.sa == null ? '' : m.sa}"><input type="number" min="0" data-mf="sb" data-id="${m.id}" value="${m.sb == null ? '' : m.sb}">
      <div>${UI.sideTm(S, m, 'b')}</div>
      <select data-mf="status" data-id="${m.id}"><option value="scheduled" ${m.status === 'scheduled' ? 'selected' : ''}>À venir</option><option value="live" ${m.status === 'live' ? 'selected' : ''}>En cours</option><option value="done" ${m.status === 'done' ? 'selected' : ''}>Terminé</option></select>
      <button class="btn sm ghost ibtn" data-a="editMatch" data-id="${m.id}" title="Détails">✎</button></div>`).join('');
    return dBox + `<h2 class="sec">📅 Matchs <small class="mut">${list.length} affiché(s)</small></h2>
    <div class="filters"><select data-mfilter="stage"><option value="all">Toutes les phases</option><option value="group" ${mf.stage === 'group' ? 'selected' : ''}>Poules</option><option value="ko" ${mf.stage === 'ko' ? 'selected' : ''}>Phase finale</option><option value="swiss" ${mf.stage === 'swiss' ? 'selected' : ''}>Suisse</option></select>
      ${S.groups.length > 1 ? `<select data-mfilter="group"><option value="all">Toutes les poules</option>${S.groups.map((g, i) => `<option value="${i}" ${mf.group === String(i) ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : ''}
      <select data-mfilter="status"><option value="all">Tous les statuts</option><option value="scheduled" ${mf.status === 'scheduled' ? 'selected' : ''}>À venir</option><option value="live" ${mf.status === 'live' ? 'selected' : ''}>En cours</option><option value="done" ${mf.status === 'done' ? 'selected' : ''}>Terminés</option></select>
      <input type="text" data-mfilter="q" placeholder="Rechercher une équipe…" value="${esc(mf.q)}"></div>
    ${conf.length ? `<div class="chip bad" style="margin-bottom:.7em">⚠ ${conf.length} conflit(s) de planning (même équipe ou terrain au même moment)</div>` : ''}
    ${rows || '<div class="empty"><b>📅</b>Aucun match. Lancez le tournoi pour générer le calendrier.</div>'}
    ${started() ? `<div class="card" style="margin-top:1em"><h3>Outils de planning</h3><div class="row">
      <div class="row nw"><input type="time" id="reschedT" value="${TP.fmtT(Math.ceil(nowMin / 5) * 5)}" style="width:8em"><button class="btn" data-a="resched">Replanifier les matchs restants à partir de cette heure</button></div></div>
      <div class="row" style="margin-top:.7em"><b>Décaler les matchs restants :</b><button class="btn sm" data-a="shift" data-d="-10">−10 min</button><button class="btn sm" data-a="shift" data-d="-5">−5</button><button class="btn sm" data-a="shift" data-d="5">+5</button><button class="btn sm" data-a="shift" data-d="10">+10</button><button class="btn sm" data-a="shift" data-d="15">+15</button><button class="btn sm" data-a="shift" data-d="30">+30</button></div></div>` : ''}`;
  }
  A.resched = () => { const t = TP.parseT($('#reschedT').value); mutate((s) => TP.reschedule(s, t)); UI.toast('Matchs restants replanifiés', 'ok'); };
  A.shift = (d) => { mutate((s) => TP.shiftTimes(s, +d.d)); UI.toast(`Horaires décalés de ${d.d} min`, 'ok'); };

  A.editMatch = (d) => {
    const m = getM(d.id), x = S.settings;
    const evs = (m.events || []).map((v) => `<div class="row"><span>${evIcon[v.type] || '•'} ${v.min}′ ${esc(v.side === 'a' ? TP.sideName(S, m, 'a') : TP.sideName(S, m, 'b'))} ${esc(v.player || '')}</span><span class="sp"></span><button class="btn sm ghost" data-a="delEvM" data-id="${m.id}" data-ev="${v.id}">✕</button></div>`).join('');
    modal(`<h3>${esc(TP.sideName(S, m, 'a'))} <span class="mut">vs</span> ${esc(TP.sideName(S, m, 'b'))}</h3><small class="mut">${esc(TP.matchLabel(S, m))}</small>
      <div class="grid g2" style="margin-top:.8em">
        ${fld('Heure', `<input type="time" id="em_t" value="${m.t != null ? TP.fmtT(m.t) : ''}">`)}
        ${fld('Terrain', `<select id="em_f"><option value="">–</option>${x.fields.map((f, i) => `<option value="${i}" ${m.field === i ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>`)}
        ${fld('Forfait', `<select id="em_ff"><option value="">Aucun</option><option value="a" ${m.forfeit === 'a' ? 'selected' : ''}>${esc(TP.sideName(S, m, 'a'))} déclare forfait</option><option value="b" ${m.forfeit === 'b' ? 'selected' : ''}>${esc(TP.sideName(S, m, 'b'))} déclare forfait</option></select>`)}
        ${fld('Arbitre', `<select id="em_r"><option value="">–</option>${(S.refs || []).length ? `<optgroup label="Arbitres">${S.refs.map((r) => `<option value="r:${r.id}" ${m.ref === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Équipes">${S.teams.filter((t) => t.id !== m.a && t.id !== m.b).map((t) => `<option value="t:${t.id}" ${m.refTeam === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup></select>`)}
        ${fld('Note', `<input type="text" id="em_n" maxlength="80" value="${esc(m.note || '')}">`)}
      </div>
      ${TP.isSetSport(S) ? `<label class="f">Score par sets <small class="mut">(points de chaque set — le score du match = sets gagnés)</small></label><div class="col">${Array.from({ length: 5 }, (_, i) => `<div class="row nw" style="align-items:center;gap:.4rem"><span class="mut" style="width:4em">Set ${i + 1}</span><input type="number" min="0" max="99" data-setp="${i}.0" value="${(m.sets && m.sets[i]) ? m.sets[i][0] : ''}" style="width:5em"><span>–</span><input type="number" min="0" max="99" data-setp="${i}.1" value="${(m.sets && m.sets[i]) ? m.sets[i][1] : ''}" style="width:5em"></div>`).join('')}</div>` : ''}
      ${evs ? `<label class="f">Événements</label><div class="col">${evs}</div>` : ''}
      <div class="acts" style="justify-content:space-between"><div class="row">${m.status === 'done' ? `<button class="btn sm" data-a="reopenM" data-id="${m.id}">↺ Rouvrir le match</button>` : ''}${m.status !== 'scheduled' ? `<button class="btn sm bad" data-a="resetM" data-id="${m.id}">Remettre à zéro</button>` : ''}${m.status === 'scheduled' && m.stage !== 'ko' ? `<button class="btn sm" data-a="swapM" data-id="${m.id}">⇄ Inverser</button>` : ''}</div><div class="row"><button class="btn ghost" data-a="closeModal">Fermer</button><button class="btn pri" data-a="saveMatch" data-id="${m.id}">Enregistrer</button></div></div>`);
  };
  A.closeModal = closeModal;
  A.saveMatch = (d) => { const setRows = TP.isSetSport(S) ? [0, 1, 2, 3, 4].map((i) => [document.querySelector(`[data-setp="${i}.0"]`).value, document.querySelector(`[data-setp="${i}.1"]`).value]) : null; const t = $('#em_t').value, f = $('#em_f').value, ff = $('#em_ff').value, n = $('#em_n').value.trim(), rf = $('#em_r').value; mutate((s) => { const m = TP.match(s, d.id); m.t = t ? TP.parseT(t) : null; delete m.ref; delete m.refTeam; if (rf.startsWith('r:')) m.ref = rf.slice(2); else if (rf.startsWith('t:')) m.refTeam = rf.slice(2); m.field = f === '' ? null : +f; m.forfeit = ff || null; m.note = n; if (setRows) TP.act.setSets(s, m.id, setRows); if (m.forfeit && m.status !== 'done') { m.status = 'done'; m.endedAt = now(); } }); closeModal(); };
  A.delEvM = (d) => { mutate((s) => TP.act.delEvent(s, d.id, d.ev)); A.editMatch({ id: d.id }); };
  A.resetM = (d) => { if (!confirm('Remettre ce match à zéro (score, chrono, événements) ?')) return; mutate((s) => TP.resetMatch(TP.match(s, d.id))); closeModal(); };
  A.swapM = (d) => { mutate((s) => { const m = TP.match(s, d.id); [m.a, m.b] = [m.b, m.a]; }); closeModal(); };

  /* ============ Onglet : Classements ============ */
  function tabTables() {
    if (!started()) return '<div class="empty"><b>📊</b>Les classements apparaîtront au lancement du tournoi.</div>';
    const fr = UI.finalRanking(S), withFp = S.settings.cards && S.matches.some((m) => (m.events || []).some((e) => e.type === 'yellow' || e.type === 'red'));
    let fp = '';
    if (withFp) {
      const rows = TP.computeRows(S.teams.map((t) => t.id), S.matches, S.settings, { live: true });
      fp = `<div class="card"><h3>Fair-play</h3><table class="st"><tbody>${Object.values(rows).filter((r) => r.fp > 0).sort((a, b) => b.fp - a.fp).map((r) => `<tr><td class="tn">${UI.tm(S, r.id)}</td><td class="pts">${r.fp}</td></tr>`).join('')}</tbody></table></div>`;
    }
    const statsBlock = `<h2 class="sec">📈 Statistiques</h2>${UI.statsHtml(S)}`;
    return `<h2 class="sec">📊 Classements</h2>${fr ? `<div class="card"><h3>🏆 Classement final</h3>${fr}</div>` : ''}<div class="grid g2">${UI.allStandings(S)}</div>${S.settings.trackScorers ? `<div class="card"><h3>Meilleurs marqueurs</h3>${UI.scorers(S, 10)}</div>` : ''}${fp}` + statsBlock;
  }

  /* ============ Onglet : Phase finale ============ */
  function tabBracket() {
    if (!started()) return '<div class="empty"><b>🏆</b>Disponible après le lancement du tournoi.</div>';
    const need = (S.ties || []).filter((t) => t.status === 'tiebreak');
    return `<h2 class="sec">🏆 Phase finale <small class="mut">touchez une rencontre pour la détailler</small></h2>${need.map(penBox).join('')}<div class="card">${UI.bracket(S, { click: true })}</div>${S.settings.format === 'groups' && !S.ties.length ? `<div class="empty">La phase finale sera générée depuis l’onglet Direct une fois les poules terminées.<br><br><button class="btn pri" data-a="genKO" data-force="${TP.groupsComplete(S) ? '' : '1'}">Générer maintenant</button></div>` : ''}`;
  }
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-tie]:not([data-a])'); if (el && $('#main').contains(el)) A.tieModal({ id: el.dataset.tie }); });
  A.tieModal = (d) => {
    const t = TP.tie(S, d.id); if (!t) return;
    const ms = S.matches.filter((m) => m.tie === t.id).sort((a, b) => a.leg - b.leg);
    modal(`<h3>${esc(t.name)}</h3><div class="col">${ms.map((m) => UI.mc(S, m, { now: now() })).join('') || '<div class="empty">Exempt : qualifié d’office.</div>'}</div>
      ${t.status === 'tiebreak' ? penBox(t) : ''}
      ${t.force ? `<p style="margin-top:.8em">Vainqueur désigné manuellement : <b>${esc(TP.tname(S, t.force))}</b> <button class="btn sm" data-a="unforce" data-tie="${t.id}">Annuler</button></p>` : ''}
      <div class="acts"><button class="btn" data-a="closeModal">Fermer</button></div>`);
    ms.forEach((m) => { const c = document.querySelector(`.modal [data-m="${m.id}"]`); if (c) { c.style.cursor = 'pointer'; c.onclick = () => { closeModal(); A.editMatch({ id: m.id }); }; } });
  };
