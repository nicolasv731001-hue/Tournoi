/* control.js — partie 2/6 : Onglet Direct (matchs en cours).
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
  /* ============ Onglet : Direct ============ */
  function estimate() {
    const c = TP.clone(S);
    const r = TP.start(c);
    if (!r.ok) return null;
    const x = S.settings;
    let koM = 0;
    if (x.format === 'groups' && x.koEnabled) { const q = x.nbGroups * x.qualPerGroup + x.wildcards; if (q >= 2) koM = (q - 1) * x.koLegs + (x.placement !== 'none' && q >= 4 ? 1 : 0); }
    const ts = c.matches.filter((m) => m.t != null).map((m) => m.t);
    return { n: c.matches.length, koM, end: ts.length ? Math.max(...c.matches.filter((m) => m.t != null).map((m) => m.t + TP.matchDur(c, m))) : null };
  }

  function setupView() {
    const errs = TP.validateStart(S), est = errs.length ? null : estimate(), x = S.settings;
    const fmtLabel = TP.FORMATS[x.format];
    return `<div class="stage"><div><h3>Préparation du tournoi</h3><small class="mut">${esc(fmtLabel)} · ${esc(TP.SPORTS[S.meta.sport].label)}</small></div><span class="sp"></span><button class="btn pri lg" data-a="start" ${errs.length ? 'disabled' : ''}>🚀 Lancer le tournoi</button></div>
    <div class="grid g2" style="margin-top:1em">
      <div class="card"><h3>Check-list</h3>
        <div class="col">
          <div>${S.teams.length >= 2 ? '✅' : '⬜'} <b>${S.teams.length}</b> équipe(s) inscrite(s) <a href="#" data-a="tab" data-v="teams">Gérer</a></div>
          <div>✅ Format : ${esc(fmtLabel)} <a href="#" data-a="tab" data-v="settings">Paramètres</a></div>
          ${est ? `<div>✅ ${est.n} match(s) à jouer${est.koM ? ` + environ ${est.koM} en phase finale` : ''}${est.end != null ? ` · fin de la 1ère phase vers <b>${TP.fmtT(est.end)}</b>` : ''}</div>` : ''}
          ${errs.map((e) => `<div class="chip bad" style="align-self:flex-start">⚠ ${esc(e)}</div>`).join('')}
        </div>
        ${!S.teams.length ? '<div class="row" style="margin-top:.8em"><button class="btn" data-a="demo">Ajouter 8 équipes de démo</button></div>' : ''}
      </div>
      <div class="card"><h3>Écrans</h3><div class="col">
        <div>📺 Écran d’affichage : <a href="/d/${ID}" target="_blank">ouvrir</a> ${pres.display ? '<span class="chip ok">connecté</span>' : '<span class="chip">non connecté</span>'}</div>
        <div>📱 Spectateurs : code <b>${ID}</b> <a href="#" data-a="tab" data-v="share">QR code</a></div>
        <div class="mut" style="font-size:.9rem">Le tournoi n’apparaît côté public qu’avec son nom et ses équipes tant qu’il n’est pas lancé.</div>
      </div></div>
    </div>`;
  }

  function stageBanner() {
    const st = TP.stage(S), p = TP.progress(S), pct = p.total ? Math.round((p.done / p.total) * 100) : 0, x = S.settings;
    if (st === 'done') {
      const c = TP.champion(S);
      return `<div class="stage done"><div><h3>🏆 Tournoi terminé</h3>${c ? `<div style="font-size:1.4rem;font-weight:700">Champion : ${esc(TP.tname(S, c))}</div>` : ''}</div><span class="sp"></span><button class="btn pri" data-a="showPodium">📺 Afficher le podium</button></div>`;
    }
    let cta = '';
    if (st === 'groups' && x.format === 'groups' && x.koEnabled) {
      const rem = S.matches.filter((m) => m.stage === 'group' && m.status !== 'done').length;
      cta = rem === 0 ? '<button class="btn pri lg" data-a="genKO">🏆 Générer la phase finale</button>' : `<span class="mut">${rem} match(s) de poule restant(s)</span><button class="btn sm" data-a="genKO" data-force="1">Générer quand même…</button>`;
    } else if (S.swiss && S.swiss.round < S.swiss.total) {
      const fin = S.matches.filter((m) => m.stage === 'swiss' && m.round === S.swiss.round).every((m) => m.status === 'done');
      cta = `<button class="btn pri lg" data-a="swissNext" ${fin ? '' : 'disabled'}>➡ Générer la ronde ${S.swiss.round + 1}/${S.swiss.total}</button>`;
    }
    return `<div class="stage"><div><h3>${esc(TP.STAGE_LABEL[st])}${S.swiss ? ` · ronde ${S.swiss.round}/${S.swiss.total}` : ''}</h3><small class="mut">${p.done}/${p.total} matchs terminés</small><small class="mut" data-eta style="display:block"></small></div><div class="grow" style="min-width:8em"><div class="bar"><i style="width:${pct}%"></i></div></div>${cta}</div>`;
  }

  function sceneQuick() {
    const d = S.display;
    const sc = [['auto', '🔄 Auto'], ['live', 'Direct'], ['standings', 'Classements'], ['next', 'Prochains'], ['results', 'Résultats'], ['bracket', 'Tableau'], ['qr', 'QR code'], ['message', 'Message']];
    const cur = d.mode === 'auto' ? 'auto' : d.mode === 'pin' ? d.scene : '';
    return `<div class="row" style="margin-top:1em"><b>📺 Écran :</b><div class="seg">${sc.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-a="scene" data-v="${k}">${l}</button>`).join('')}</div>${d.mode === 'match' ? '<span class="chip live">Match en plein écran</span> <button class="btn sm" data-a="scene" data-v="auto">Retour auto</button>' : ''}</div>`;
  }

  const evIcon = { goal: '⚽', yellow: '🟨', red: '🟥' };
  function liveCard(m) {
    const x = S.settings, pb = ptsButtons(), e = TP.effScore(m, S), now0 = now();
    const side = (sd) => `<div class="lc-t">${UI.sideTm(S, m, sd)}<div class="btns">${pb.map((p) => `<button class="btn ok" data-a="goal" data-id="${m.id}" data-side="${sd}" data-pts="${p}">+${p}</button>`).join('')}<button class="btn" data-a="minus" data-id="${m.id}" data-side="${sd}" title="Retirer ${unit()}">−1</button></div>${x.cards ? `<div class="btns"><button class="btn sm" data-a="card" data-id="${m.id}" data-side="${sd}" data-type="yellow">🟨</button><button class="btn sm" data-a="card" data-id="${m.id}" data-side="${sd}" data-type="red">🟥</button></div>` : ''}</div>`;
    const evs = (m.events || []).slice(-6).reverse().map((v) => `<div>${evIcon[v.type] || '•'} <b>${v.min}′</b> ${esc(v.side === 'a' ? TP.sideName(S, m, 'a') : TP.sideName(S, m, 'b'))}${v.player ? ' — ' + esc(v.player) : ''}${v.pts > 1 ? ` (+${v.pts})` : ''}<button data-a="delEv" data-id="${m.id}" data-ev="${v.id}" title="Supprimer">✕</button></div>`).join('');
    const field = x.fields.length > 1 && m.field != null ? ' · ' + TP.fieldName(S, m.field) : '';
    return `<div class="lc"><div class="lc-h"><span class="chip live"><span class="pulse"></span> EN DIRECT</span><span>${esc(TP.matchLabel(S, m))}${esc(field)}</span></div>
      <div class="lc-grid">${side('a')}<div class="lc-sc"><span>${e[0]}</span><i>–</i><span>${e[1]}</span></div>${side('b')}</div>
      <div class="lc-clk"><span class="t" data-clk="${m.id}">${TP.clockText(S, m, now0)}</span>${TP.periodLabel(S, m.clock.period, m) ? `<span class="chip">${esc(TP.periodLabel(S, m.clock.period, m))}</span>` : ''}
        ${m.clock.run ? `<button class="btn" data-a="pause" data-id="${m.id}">⏸ Pause</button>` : `<button class="btn ok" data-a="resume" data-id="${m.id}">▶ Reprendre</button>`}
        ${m.clock.period < TP.matchPeriods(S, m) ? `<button class="btn" data-a="nextP" data-id="${m.id}">⏭ ${TP.matchPeriods(S, m) === 2 ? '2e mi-temps' : 'Période suivante'}</button>` : m.stage === 'ko' ? `<button class="btn" data-a="nextP" data-id="${m.id}">⏭ Prolongation</button>` : ''}
        <button class="btn sm" data-a="minute" data-id="${m.id}" data-d="-1">−1′</button><button class="btn sm" data-a="minute" data-id="${m.id}" data-d="1">+1′</button><button class="btn sm" data-a="setMinute" data-id="${m.id}">⏱</button>
        <button class="btn bad" data-a="endM" data-id="${m.id}">⏹ Terminer</button><button class="btn sm" data-a="pinMatch" data-id="${m.id}" title="Afficher ce match en plein écran">📺</button></div>
      ${evs ? `<div class="lc-ev">${evs}</div>` : ''}</div>`;
  }

  function penBox(t) {
    const ms = S.matches.filter((m) => m.tie === t.id).sort((a, b) => a.leg - b.leg);
    const last = ms[ms.length - 1];
    if (!last || !t.ta || !t.tb) return '';
    const pa = last.a === t.ta ? last.pa : last.pb, pb = last.a === t.ta ? last.pb : last.pa;
    const inp = (team, v) => `<input type="number" min="0" data-pen="${last.id}" data-team="${team}" value="${v == null ? '' : v}">`;
    return `<div class="pens"><b>${esc(t.name)}</b> égalité (${t.agg ? t.agg[0] + '–' + t.agg[1] : ''}) :
      ${S.settings.koPens ? `tirs au but ${UI.tm(S, t.ta)} ${inp(t.ta, pa)} – ${inp(t.tb, pb)} ${UI.tm(S, t.tb)}` : ''}
      <button class="btn sm" data-a="force" data-tie="${t.id}" data-team="${t.ta}">${esc(TP.tname(S, t.ta))} qualifié</button><button class="btn sm" data-a="force" data-tie="${t.id}" data-team="${t.tb}">${esc(TP.tname(S, t.tb))} qualifié</button></div>`;
  }

  function nextList() {
    const up = TP.upcoming(S, 6), liveTeams = new Set(TP.liveMatches(S).flatMap((m) => [m.a, m.b]));
    if (!up.length) return '<div class="empty">Aucun match en attente.</div>';
    return up.map((m) => {
      const busy = liveTeams.has(m.a) || liveTeams.has(m.b);
      const field = S.settings.fields.length > 1 && m.field != null ? ' · ' + TP.fieldName(S, m.field) : '';
      return `<div class="nx"><div class="tt">${TP.fmtT(m.t)}</div><div class="mm"><b>${UI.sideTm(S, m, 'a')}</b> <span class="mut">vs</span> <b>${UI.sideTm(S, m, 'b')}</b><small class="mut">${esc(TP.matchLabel(S, m))}${esc(field)}</small></div><div class="vs">${busy ? '<span class="chip warn">équipe en jeu</span>' : ''}<button class="btn ok sm" data-a="startM" data-id="${m.id}">▶ Coup d’envoi</button><button class="btn sm ghost" data-a="editMatch" data-id="${m.id}" title="Modifier">✎</button></div></div>`;
    }).join('');
  }

  function announceBox() {
    const act = UI.activeAnnouncements(S, now());
    return `<h2 class="sec">📣 Annonces <small class="mut">affichées sur l’écran et chez les spectateurs</small></h2><div class="card">
      <div class="row nw"><input type="text" id="annText" placeholder="Ex : Le match de 15h est décalé sur le terrain 2…" maxlength="160"><select id="annLevel" style="width:9em"><option value="info">Info</option><option value="important">Important</option><option value="urgent">Urgent</option></select><select id="annTtl" style="width:10em"><option value="60">1 minute</option><option value="180" selected>3 minutes</option><option value="600">10 minutes</option><option value="0">Jusqu’à retrait</option></select><button class="btn pri" data-a="addAnn">Envoyer</button></div>
      ${act.map((a) => `<div class="ann ${a.level}" style="margin-top:.6em"><span class="grow">${esc(a.text)}</span><button class="btn sm ghost" data-a="delAnn" data-id="${a.id}">Retirer</button></div>`).join('')}</div>`;
  }

  function tabLive() {
    if (!started()) return setupView();
    const lives = TP.liveMatches(S);
    const tb = (S.ties || []).filter((t) => t.status === 'tiebreak');
    return stageBanner() + sceneQuick() +
      (tb.length ? `<h2 class="sec">⚖️ À départager</h2>${tb.map(penBox).join('')}` : '') +
      `<h2 class="sec">🔴 En direct <small class="mut">${lives.length} match(s)</small></h2>` +
      (lives.length ? lives.map(liveCard).join('') : '<div class="empty"><b>⏸</b>Aucun match en cours. Lancez le prochain ci-dessous.</div>') +
      `<h2 class="sec">⏭ À suivre</h2>${nextList()}` + extrasBox() + announceBox();
  }

  /* ---- actions du direct ---- */
  A.start = () => {
    const errs = TP.validateStart(S);
    if (errs.length) return UI.toast(errs[0], 'bad', 5000);
    if (!confirm('Lancer le tournoi ? Les poules et le planning seront générés (équipes et format verrouillés ensuite).')) return;
    mutate((s) => { const r = TP.start(s); if (!r.ok) UI.toast(r.errors[0], 'bad'); });
    tab = 'live'; render();
  };
  A.demo = () => mutate((s) => TP.demoTeams(s, 8));
  const cdT = {};
  A.startM = (d) => {
    const sec = S.settings.countdownSec | 0;
    if (cdT[d.id]) { clearTimeout(cdT[d.id]); delete cdT[d.id]; return mutate((s) => TP.act.start(s, d.id, now(), localMin())); }
    if (sec > 0) {
      mutate((s) => { s.event = { id: TP.uid('e'), type: 'countdown', ts: now(), sec, matchId: d.id, title: 'Coup d’envoi dans' }; }, { noHist: true });
      UI.toast(`Compte à rebours ${sec} s… (cliquez encore pour démarrer tout de suite)`, 'ok', 3000);
      cdT[d.id] = setTimeout(() => { delete cdT[d.id]; const m = getM(d.id); if (m && m.status === 'scheduled') mutate((s) => TP.act.start(s, d.id, now(), localMin())); }, sec * 1000);
    } else mutate((s) => TP.act.start(s, d.id, now(), localMin()));
  };
  A.pause = (d) => mutate((s) => TP.act.pause(s, d.id, now()));
  A.resume = (d) => mutate((s) => TP.act.resume(s, d.id, now()));
  A.nextP = (d) => mutate((s) => TP.act.nextPeriod(s, d.id, now()));
  A.minute = (d) => mutate((s) => { const m = TP.match(s, d.id); m.clock.acc = Math.max(0, m.clock.acc + 60000 * +d.d); });
  A.setMinute = async (d) => { const v = await ask('Régler le chrono', 'Minute de jeu', String(Math.floor(TP.clockMs(getM(d.id), now()) / 60000))); if (v == null || isNaN(parseInt(v, 10))) return; mutate((s) => TP.act.setMinute(s, d.id, parseInt(v, 10), now())); };
  A.endM = (d) => { const m = getM(d.id); if (!confirm(`Terminer le match ${TP.sideName(S, m, 'a')} ${m.sa || 0}–${m.sb || 0} ${TP.sideName(S, m, 'b')} ?`)) return; mutate((s) => TP.act.end(s, d.id, now())); };
  A.reopenM = (d) => mutate((s) => TP.act.reopen(s, d.id, now()));
  function pickPlayer(teamId, title, extra) {
    const t = TP.team(S, teamId), pl = (t && t.players) || [];
    return new Promise((res) => {
      const sus = S.settings.suspensions ? TP.suspensions(S, teamId, null) : [];
      const m = modal(`<h3>${esc(title)}</h3>${sus.length ? `<div class="lockn" style="margin-bottom:.6em">Suspendus : ${sus.map((x) => esc(x.name)).join(', ')}</div>` : ''}<div class="row" style="flex-wrap:wrap;gap:.4em;margin-bottom:.7em">${pl.map((p) => `<button class="btn" data-pp="${p.id}">${p.num != null ? '#' + p.num + ' ' : ''}${esc(p.name)}</button>`).join('')}</div>${extra || ''}<div class="fld"><label class="f">Autre joueur (facultatif)</label><input type="text" id="ppn" maxlength="40" autocomplete="off"></div><div class="acts"><button class="btn ghost" id="ppc">Annuler</button><button class="btn pri" id="ppo">Valider sans joueur / avec ce nom</button></div>`);
      const done = (v) => { closeModal(); res(v); };
      m.querySelectorAll('[data-pp]').forEach((b) => b.onclick = () => done({ pid: b.dataset.pp, player: '' }));
      m.querySelector('#ppc').onclick = () => done(null);
      m.querySelector('#ppo').onclick = () => done({ pid: null, player: m.querySelector('#ppn').value.trim() });
    });
  }
  A.goal = async (d) => {
    const m = getM(d.id);
    let player = '', pid = null;
    const tid0 = d.side === 'a' ? m.a : m.b, t0 = TP.team(S, tid0);
    if (S.settings.trackScorers && t0 && (t0.players || []).length && S.settings.askScorer) {
      const r = await pickPlayer(tid0, 'Qui a marqué ? ' + t0.name); if (!r) return;
      pid = r.pid; player = r.player;
      const f = pid ? TP.findPlayer(S, pid) : null; if (f) player = f.p.name;
    } else if (S.settings.trackScorers && S.settings.askScorer) {
      const tid = d.side === 'a' ? m.a : m.b;
      const known = [...new Set(S.matches.flatMap((x) => (x.events || []).filter((v) => v.type === 'goal' && v.player && (v.side === 'a' ? x.a : x.b) === tid).map((v) => v.player)))];
      player = await ask('Qui a marqué ?', 'Nom ou numéro du joueur (facultatif)', '', known);
      if (player === null) return;
    }
    mutate((s) => TP.act.goal(s, d.id, d.side, { player, pid, pts: +d.pts || 1 }, now()));
  };
  A.minus = (d) => mutate((s) => {
    const m = TP.match(s, d.id), ev = (m.events || []).slice().reverse().find((v) => v.type === 'goal' && v.side === d.side);
    if (ev) TP.act.delEvent(s, d.id, ev.id); else { const k = d.side === 'a' ? 'sa' : 'sb'; m[k] = Math.max(0, (m[k] || 0) - 1); }
  });
  A.card = async (d) => {
    let player = '', pid = null;
    const mm = getM(d.id), tid = d.side === 'a' ? mm.a : mm.b, tt = TP.team(S, tid);
    if (S.settings.askScorer && tt && (tt.players || []).length) {
      const r = await pickPlayer(tid, (d.type === 'red' ? '🟥 Carton rouge — ' : '🟨 Carton jaune — ') + tt.name); if (!r) return;
      pid = r.pid; player = r.player; const f = pid ? TP.findPlayer(S, pid) : null; if (f) player = f.p.name;
    } else if (S.settings.askScorer) { player = await ask(d.type === 'red' ? 'Carton rouge' : 'Carton jaune', 'Joueur (facultatif)', ''); if (player === null) return; }
    mutate((s) => TP.act.card(s, d.id, d.side, d.type, player, now(), pid));
  };
  A.delEv = (d) => { mutate((s) => TP.act.delEvent(s, d.id, d.ev)); };
  A.pinMatch = (d) => mutate((s) => { s.display.mode = 'match'; s.display.pinMatch = d.id; });
  A.force = (d) => mutate((s) => { TP.tie(s, d.tie).force = d.team; });
  A.unforce = (d) => mutate((s) => { TP.tie(s, d.tie).force = null; });
  A.genKO = (d) => {
    const force = !!d.force;
    if (force && !confirm('Des matchs de poule ne sont pas terminés : la phase finale sera générée avec le classement actuel. Continuer ?')) return;
    const q = TP.qualifiers(TP.clone(S));
    if (!confirm(`Générer la phase finale avec ${q.length} équipe(s) qualifiée(s) ?`)) return;
    mutate((s) => { const r = TP.genKO(s, { force }); if (!r.ok) UI.toast(r.error, 'bad'); });
    tab = 'bracket'; render();
  };
  A.swissNext = () => mutate((s) => { const r = TP.swissNext(s); if (!r.ok) UI.toast(r.error, 'bad'); });
  A.showPodium = () => mutate((s) => { s.display.mode = 'pin'; s.display.scene = 'podium'; s.event = { id: TP.uid('e'), type: 'fx', fx: 'confetti', ts: now() }; });
  A.scene = (d) => mutate((s) => { if (d.v === 'auto') { s.display.mode = 'auto'; } else { s.display.mode = 'pin'; s.display.scene = d.v; } });
  A.addAnn = () => {
    const text = $('#annText').value.trim(); if (!text) return;
    mutate((s) => {
      s.announcements.unshift({ id: TP.uid('a'), text, level: $('#annLevel').value, ttl: +$('#annTtl').value, ts: now() });
      s.announcements = s.announcements.slice(0, 20);
      s.event = { id: TP.uid('e'), type: 'announce', ts: now(), title: 'Annonce', sub: text };
    });
  };
  A.delAnn = (d) => mutate((s) => { s.announcements = s.announcements.filter((a) => a.id !== d.id); });
  function penField(el) {
    const m = getM(el.dataset.pen), v = el.value === '' ? null : Math.max(0, parseInt(el.value, 10) || 0);
    mutate((s) => { const mm = TP.match(s, el.dataset.pen); const t = TP.tie(s, mm.tie); const isA = (mm.a === el.dataset.team); if (isA) mm.pa = v; else mm.pb = v; void t; void m; });
  }
