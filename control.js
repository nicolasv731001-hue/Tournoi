/* Tournoi Pro — écran de contrôle (animateur) */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = TP.esc;
  const ID = location.pathname.split('/')[2];
  const CID = TP.uid('c');
  let S = null, token = null, net = null, isOwner = true; // false = co-animateur : tout sauf supprimer le tournoi
  let tab = localStorage.getItem('tp_tab') || 'live';
  let conn = 'off', pres = { control: 0, display: 0, watch: 0 };
  let inboxN = 0, inboxItems = [], keysData = null, dirty = false, inflight = false, saveTimer = null, lanInfo = null, tickTimer = null;
  const hist = [], redo = [];
  const openSec = new Set(['gen']);
  const mf = { stage: 'all', group: 'all', status: 'all', q: '' };
  const now = () => (net ? net.now() : Date.now());
  const A = {};

  const SCENES = { live: 'En direct', standings: 'Classements', next: 'Prochains matchs', results: 'Derniers résultats', bracket: 'Phase finale', scorers: 'Buteurs', qr: 'QR code', sponsors: 'Partenaires', message: 'Message', podium: 'Podium', menu: 'Buvette', wall: 'Mur de photos', mvp: 'Joueur du match', predictions: 'Pronostics', history: 'Palmarès' };
  const SOUNDS = [['horn', 'Corne de but'], ['whistle', 'Coup de sifflet'], ['beep', 'Bip'], ['chime', 'Carillon'], ['none', 'Aucun']];
  const THEMES = [['night', 'Nuit (bleu)'], ['day', 'Jour (clair)'], ['stadium', 'Stade (vert)'], ['flame', 'Flamme (rouge)'], ['gold', 'Or & noir'], ['ocean', 'Océan (turquoise)'], ['royal', 'Royal (violet)'], ['sunset', 'Coucher de soleil (rose)'], ['mint', 'Menthe (clair)'], ['sand', 'Sable (clair)'], ['mono', 'Noir & blanc contrasté']];

  /* ============ Utilitaires ============ */
  const val = (p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), S);
  function setPath(o, p, v) { const k = p.split('.'); let t = o; for (let i = 0; i < k.length - 1; i++) { if (t[k[i]] == null) t[k[i]] = {}; t = t[k[i]]; } t[k[k.length - 1]] = v; }
  const getM = (id) => TP.match(S, id);
  const unit = () => (TP.SPORTS[S.meta.sport] || TP.SPORTS.custom).unit;
  const ptsButtons = () => ({ basket: [1, 2, 3], rugby: [2, 3, 5, 7] }[S.meta.sport] || [1]);
  const started = () => S.phase !== 'setup';
  const download = (name, text, mime) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  const fatal = (title, msg) => { document.body.innerHTML = `<div class="empty" style="padding-top:18vh"><b>⚠️</b><h2>${esc(title)}</h2><p>${esc(msg || '')}</p><p style="margin-top:1em"><a class="btn" href="/">← Accueil</a></p></div>`; };

  function modal(html) {
    closeModal();
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal">${html}</div>`;
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) closeModal(); });
    document.body.appendChild(bg);
    return bg.firstChild;
  }
  function closeModal() { document.querySelectorAll('.modal-bg').forEach((n) => n.remove()); }
  function ask(title, label, value, list) {
    return new Promise((res) => {
      const dl = list && list.length ? `<datalist id="askl">${list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : '';
      const m = modal(`<h3>${esc(title)}</h3><div class="fld"><label class="f">${esc(label)}</label><input type="text" id="askv" value="${esc(value || '')}" maxlength="40" ${dl ? 'list="askl"' : ''} autocomplete="off">${dl}</div><div class="acts"><button class="btn ghost" id="askc">Annuler</button><button class="btn pri" id="asko">OK</button></div>`);
      const i = m.querySelector('#askv');
      i.focus(); i.select();
      const done = (v) => { closeModal(); res(v); };
      m.querySelector('#asko').onclick = () => done(i.value.trim());
      m.querySelector('#askc').onclick = () => done(null);
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(i.value.trim()); if (e.key === 'Escape') done(null); });
    });
  }

  /* ============ État, historique, synchronisation ============ */
  function persistLocal() {
    try { localStorage.setItem('tp_state_' + ID, JSON.stringify(S)); } catch (e) { /* quota */ }
    snapLocal();
  }
  /* Sauvegardes automatiques dans ce navigateur : une version toutes les 10 min (3 dernières) */
  let lastSnap = 0;
  function snapLocal(force) {
    const t = Date.now(); if (!force && t - lastSnap < 600e3) return; lastSnap = t;
    try {
      const k = 'tp_snap_' + ID, l = JSON.parse(localStorage.getItem(k) || '[]'); l.push({ ts: t, state: S });
      while (l.length > 3) l.shift();
      try { localStorage.setItem(k, JSON.stringify(l)); } catch (e) { l.shift(); localStorage.setItem(k, JSON.stringify(l)); }
    } catch (e) { /* quota */ }
  }
  const snaps = () => { try { return JSON.parse(localStorage.getItem('tp_snap_' + ID) || '[]'); } catch (e) { return []; } };
  let logData = null, logBusy = false, bkData = null, bkBusy = false;

  function mutate(fn, o) {
    o = o || {};
    const before = JSON.stringify(S);
    const r = fn(S);
    if (S.ties && S.ties.length) {
      const reset = TP.refreshKO(S);
      if (reset.length) UI.toast(`${reset.length} match(s) de la suite remis à zéro (résultat modifié en amont)`, 'warn', 5000);
    }
    const after = JSON.stringify(S);
    if (after === before) return r;
    if (!o.noHist) { hist.push(before); if (hist.length > 60) hist.shift(); redo.length = 0; }
    persistLocal(); scheduleSave(); render();
    return r;
  }

  function scheduleSave() { dirty = true; setConn('saving'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 150); }
  async function flush() {
    if (inflight) return;
    inflight = true;
    const body = JSON.stringify(S);
    try {
      const r = await fetch('/api/t/' + ID, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Token': token, 'X-Client': CID }, body });
      if (r.status === 403 || r.status === 401) return fatal('Clé de contrôle refusée', 'Ouvrez le lien de contrôle complet (avec la clé) fourni à la création du tournoi.');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      dirty = JSON.stringify(S) !== body;
      setConn(dirty ? 'saving' : 'ok');
    } catch (e) { setConn('off'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 3000); }
    finally { inflight = false; if (dirty && conn !== 'off') { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 100); } }
  }
  function setConn(c) { if (conn !== c) { conn = c; updateHeader(); } }

  A.undo = () => { if (!hist.length) return; redo.push(JSON.stringify(S)); S = JSON.parse(hist.pop()); persistLocal(); scheduleSave(); render(); };
  A.redo = () => { if (!redo.length) return; hist.push(JSON.stringify(S)); S = JSON.parse(redo.pop()); persistLocal(); scheduleSave(); render(); };

  /* ============ En-tête ============ */
  const localMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const isSimple = () => localStorage.getItem('tp_simple') !== '0';
  const ADV_SEC = new Set(['pts', 'tb', 'snd', 'soc', 'menu', 'plyr', 'live', 'sw']);
  function visibleTabs() {
    const x = S.settings;
    const t = [['live', '🎙️', 'Direct'], ['teams', '👥', 'Équipes'], ['inbox', '📥', 'Demandes' + (inboxN ? `<span class="badge">${inboxN}</span>` : '')], ['settings', '⚙️', 'Paramètres'], ['matches', '📅', 'Matchs'], ['tables', '📊', 'Classements']];
    if (x.format === 'ko' || (x.format === 'groups' && x.koEnabled)) t.push(['bracket', '🏆', 'Phase finale']);
    t.push(['display', '📺', 'Affichage'], ['share', '🔗', 'Partage'], ['data', '💾', 'Données']);
    if (started()) t.splice(t.findIndex((z) => z[0] === 'matches') + 1, 0, ['planning', '🗓️', 'Planning']);
    if (isSimple()) return t.filter((z) => ['live', 'teams', 'matches', 'planning', 'tables', 'bracket', 'display', 'share', 'settings'].includes(z[0]) || (z[0] === 'inbox' && inboxN));
    return t;
  }
  function buildHeader() {
    $('#top').innerHTML = `<div class="r1"><input class="nm-input" id="hName" data-p="meta.name" data-t="str" maxlength="60" aria-label="Nom du tournoi"><span class="chip" id="hStage"></span><span id="hConn"></span><span class="chip" id="hPres" title="Spectateurs · écrans d’affichage connectés"></span><span class="sp"></span><button class="btn sm" id="hUndo" data-a="undo" title="Annuler la dernière modification">↶</button><button class="btn sm" id="hRedo" data-a="redo" title="Rétablir">↷</button><button class="btn sm pri" data-a="openDisplay">📺 Ouvrir l’écran</button><button class="btn sm ghost" data-a="logout" title="Se déconnecter de cet appareil" aria-label="Se déconnecter">⎋</button></div><nav class="tabs" id="hTabs"></nav>`;
  }
  function updateHeader() {
    if (!S) return;
    const nm = $('#hName');
    if (nm && document.activeElement !== nm) nm.value = S.meta.name;
    $('#hStage').textContent = TP.STAGE_LABEL[TP.stage(S)];
    $('#hConn').innerHTML = conn === 'ok' ? '<span class="chip ok">● En ligne</span>' : conn === 'saving' ? '<span class="chip warn">⟳ Envoi…</span>' : '<span class="chip bad">⚠ Hors ligne — modifications gardées</span>';
    $('#hPres').textContent = `👥 ${pres.watch} · 📺 ${pres.display}`;
    $('#hUndo').disabled = !hist.length; $('#hRedo').disabled = !redo.length;
    $('#hTabs').innerHTML = visibleTabs().map(([k, i, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${i} ${l}</button>`).join('');
    document.title = S.meta.name + ' — Contrôle';
  }
  A.toggleSimple = () => { localStorage.setItem('tp_simple', isSimple() ? '0' : '1'); if (!visibleTabs().some((z) => z[0] === tab)) tab = 'live'; buildHeader(); render(); };
  A.tab = (d) => { tab = d.v; localStorage.setItem('tp_tab', tab); window.scrollTo(0, 0); render(); };
  A.openDisplay = () => window.open('/d/' + ID, 'tp_display_' + ID);

  /* ============ Champs de formulaire génériques ============ */
  const fld = (label, html, hint) => `<div class="fld"><label class="f">${label}</label>${html}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
  const dis = (o) => (o && o.dis ? 'disabled' : '');
  const num = (p, label, o) => { o = o || {}; return fld(label, `<input type="number" data-p="${p}" data-t="${o.f ? 'float' : 'int'}" value="${esc(val(p))}" ${o.min != null ? `min="${o.min}"` : ''} ${o.max != null ? `max="${o.max}"` : ''} ${o.step ? `step="${o.step}"` : ''} ${dis(o)}>`, o.h); };
  const txt = (p, label, o) => { o = o || {}; return fld(label, `<input type="text" data-p="${p}" data-t="str" value="${esc(val(p) || '')}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} maxlength="${o.max || 80}" ${dis(o)}>`, o.h); };
  const chk = (p, label, o) => { o = o || {}; return `<div class="fld"><label class="sw"><span>${label}</span><input type="checkbox" data-p="${p}" data-t="bool" ${val(p) ? 'checked' : ''} ${dis(o)}></label>${o.h ? `<div class="hint">${o.h}</div>` : ''}</div>`; };
  const sel = (p, label, opts, o) => { o = o || {}; return fld(label, `<select data-p="${p}" data-t="${o.t || 'str'}" ${o.hook ? `data-h="${o.hook}"` : ''} ${dis(o)}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(val(p)) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`, o.h); };
  const PERO = (z) => (z ? [[0, 'Comme la phase précédente']] : []).concat([[1, 'Une seule période (pas de mi-temps)'], [2, 'Deux mi-temps'], [3, 'Trois périodes'], [4, 'Quatre quart-temps']]);
  const per = (p, label, z) => sel(p, label, PERO(z), { t: 'int' });
  const area = (p, label, o) => { o = o || {}; return fld(label, `<textarea data-p="${p}" data-t="${o.lines ? 'lines' : 'str'}" rows="${o.rows || 3}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}>${esc(o.lines ? (val(p) || []).join('\n') : val(p) || '')}</textarea>`, o.h); };
  const color = (p, label) => fld(label, `<input type="color" data-p="${p}" data-t="str" value="${esc(TP.safeColor(val(p)))}">`);

  const HOOK = {
    sport(s, v) {
      const old = Object.values(TP.SPORTS).map((x) => x.icon);
      TP.applySport(s.settings, v);
      if (!s.meta.logo || old.includes(s.meta.logo)) s.meta.logo = TP.SPORTS[v].icon;
    },
    format(s, v) {
      if (v === 'league') { s.settings.nbGroups = 1; s.settings.koEnabled = false; }
      else if (v === 'groups') { if (s.settings.nbGroups < 2) s.settings.nbGroups = 2; s.settings.koEnabled = true; }
      if (v === 'ko') s.settings.koEnabled = true;
    },
    fields(s) { if (!s.settings.fields.length) s.settings.fields = ['Terrain 1']; },
    upper(s, v, c) { setPath(s, c.path, String(v).toUpperCase().slice(0, 4)); },
    tname(s, v, c) {
      const i = +c.path.split('.')[1];
      if (!v.trim() || s.teams.some((t, j) => j !== i && t.name.toLowerCase() === v.trim().toLowerCase())) { setPath(s, c.path, c.old); UI.toast('Nom vide ou déjà utilisé', 'warn'); }
      else setPath(s, c.path, v.trim());
    },
  };

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'imp') return importFile(el);
    if (el.dataset && el.dataset.mfilter) { mf[el.dataset.mfilter] = el.value; return render(); }
    if (el.dataset && el.dataset.mf) return matchField(el);
    if (el.dataset && el.dataset.pen) return penField(el);
    if (el.dataset && el.dataset.pl) return playersField(el);
    if (el.dataset && el.dataset.logo && el.files[0]) { const id = el.dataset.logo; return shrinkLogo(el.files[0]).then((v) => mutate((s) => { TP.team(s, id).logo = v; })).catch(() => UI.toast('Image illisible', 'bad')); }
    if (!el.dataset || el.dataset.p === undefined) return;
    const t = el.dataset.t;
    let v;
    if (t === 'bool') v = el.checked;
    else if (t === 'int' || t === 'float') {
      v = t === 'int' ? parseInt(el.value, 10) : parseFloat(String(el.value).replace(',', '.'));
      if (isNaN(v)) v = 0;
      if (el.min !== '' && v < +el.min) v = +el.min;
      if (el.max !== '' && v > +el.max) v = +el.max;
    } else if (t === 'lines') v = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
    else v = el.value;
    const path = el.dataset.p, old = val(path);
    mutate((s) => { setPath(s, path, v); const h = el.dataset.h; if (h && HOOK[h]) HOOK[h](s, v, { path, old }); });
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const f = A[el.dataset.a];
    if (f) f(el.dataset, el, e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'newTeam') { e.preventDefault(); A.addTeam(); }
    if (e.key === 'Escape') closeModal();
  });
  document.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset && d.dataset.sec) d.open ? openSec.add(d.dataset.sec) : openSec.delete(d.dataset.sec); }, true);
  document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.mfilter === 'q') { mf.q = e.target.value; clearTimeout(A._q); A._q = setTimeout(() => { render(); const q = $('[data-mfilter=q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); } });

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

  /* ============ Onglet : Équipes ============ */
  function tabTeams() {
    const lock = started(), x = S.settings, manual = x.groupMode === 'manual' && (x.format === 'groups' || x.format === 'league') && !lock;
    const G = x.format === 'league' ? 1 : x.nbGroups;
    const rows = S.teams.map((t, i) => `<div class="trow"><input type="color" data-p="teams.${i}.color" data-t="str" value="${esc(TP.safeColor(t.color))}"><input type="text" data-p="teams.${i}.name" data-t="str" data-h="tname" value="${esc(t.name)}" maxlength="40"><input class="shortc" type="text" data-p="teams.${i}.short" data-t="str" data-h="upper" value="${esc(t.short)}" maxlength="4" title="Code court"><input type="number" min="0" max="99" data-p="teams.${i}.seed" data-t="int" value="${t.seed || ''}" placeholder="–" title="Tête de série (1 = meilleure)">${manual ? `<select data-p="teams.${i}.group" data-t="int">${Array.from({ length: G }, (_, g) => `<option value="${g}" ${(t.group | 0) === g ? 'selected' : ''}>Poule ${String.fromCharCode(65 + g)}</option>`).join('')}</select>` : '<span></span>'}<button class="btn sm ghost" data-a="delTeam" data-id="${t.id}" ${lock ? 'disabled title="Impossible après le lancement"' : ''}>✕</button></div>`).join('');
    return `<h2 class="sec">👥 Équipes <small class="mut">${S.teams.length} inscrite(s)</small></h2>
    ${lock ? '<div class="lockn" style="border-radius:10px;margin-bottom:.8em">Le tournoi est lancé : vous pouvez renommer les équipes et changer leurs couleurs, mais plus en ajouter ni en retirer. Pour repartir de zéro : onglet Données → Réinitialiser.</div>' : ''}
    ${lock ? '' : `<div class="card"><div class="row nw"><input type="text" id="newTeam" placeholder="Nom de l’équipe puis Entrée" maxlength="40" autocomplete="off"><button class="btn pri" data-a="addTeam">+ Ajouter</button></div>
      <details style="margin-top:.7em"><summary class="mut" style="cursor:pointer">Importer une liste d’équipes (coller, fichier, photo)</summary><div class="row" style="gap:.4rem;flex-wrap:wrap;margin:.5em 0"><label class="btn sm" style="cursor:pointer">📄 Fichier (.csv, .txt)<input type="file" accept=".csv,.txt,.tsv,text/plain,text/csv" data-impfile hidden></label><label class="btn sm" style="cursor:pointer">📷 Photo d’une liste<input type="file" accept="image/*" data-impphoto hidden></label></div><textarea id="bulk" rows="6" placeholder="Une équipe par ligne (ou séparées par des virgules). Un fichier ou une photo remplit cette zone : vérifiez avant d’ajouter." style="margin:.5em 0"></textarea><button class="btn" data-a="bulkTeams">Ajouter la liste</button></details>
      <div class="row" style="margin-top:.7em"><button class="btn sm" data-a="demo">+ 8 équipes de démo</button><button class="btn sm" data-a="shuffleSeeds" ${S.teams.length < 2 ? 'disabled' : ''}>🎲 Tirer les têtes de série au sort</button><button class="btn sm ghost" data-a="clearSeeds">Effacer les séries</button></div></div>`}
    <div class="card" style="margin-top:1em"><div class="trow h"><span></span><span>Équipe</span><span class="shortc">Code</span><span>Série</span><span>${manual ? 'Poule' : ''}</span><span></span></div>${rows || '<div class="empty">Aucune équipe pour l’instant.</div>'}</div>
    ${S.teams.length ? checkinCard() : ''}
    ${S.teams.length ? `<h2 class="sec">🧑‍🤝‍🧑 Joueurs <small class="mut">un par ligne : « 10 Nom » — ajoutez (G) pour un gardien : « 1 Paul (G) »</small></h2><div class="grid g2">${S.teams.map((t) => `<div class="card"><h3>${UI.tm(S, t.id)}</h3>${logoCtl(t)}<textarea data-pl="${t.id}" rows="5" placeholder="10 Martin&#10;7 Durand">${esc((t.players || []).map((p) => (p.num != null ? p.num + ' ' : '') + p.name + (p.gk ? ' (G)' : '')).join('\n'))}</textarea>${S.settings.suspensions && started() ? (TP.suspensions(S, t.id, null).length ? `<small style="color:var(--bad)">Suspendus : ${TP.suspensions(S, t.id, null).map((x) => esc(x.name)).join(', ')}</small>` : '') : ''}</div>`).join('')}</div>` : ''}`;
  }

  function checkinCard() {
    const n = S.teams.filter((t) => t.present).length;
    return `<h2 class="sec">✅ Arrivée des équipes <small class="mut">${n}/${S.teams.length} présente(s)</small></h2><div class="card"><div class="follow" style="display:flex;flex-wrap:wrap;gap:.4rem">${S.teams.map((t) => `<button class="btn sm ${t.present ? 'ok' : ''}" data-a="checkin" data-id="${t.id}">${t.present ? '✅' : '⏳'} ${esc(t.name)}</button>`).join('')}</div><div class="row" style="margin-top:.6em;gap:.4rem"><button class="btn sm" data-a="checkAll">Tout le monde est arrivé</button><button class="btn sm ghost" data-a="checkNone">Tout remettre en attente</button></div><small class="mut">Touchez une équipe quand elle se présente. Les équipes absentes sont signalées sur les matchs à venir.</small></div>`;
  }
  A.checkin = (d) => mutate((s) => { const t = TP.team(s, d.id); t.present = t.present ? 0 : Date.now(); });
  A.checkAll = () => mutate((s) => s.teams.forEach((t) => { if (!t.present) t.present = Date.now(); }));
  A.checkNone = () => mutate((s) => s.teams.forEach((t) => { t.present = 0; }));
  function parseTeamList(txt) {
    const out = [], seen = new Set();
    String(txt).split(/\r?\n/).forEach((line, i) => {
      let v = line.split(/[;\t]/)[0].trim().replace(/^["']|["']$/g, '').replace(/^\d+\s*[.)\-–]\s+/, '').trim();
      if (!v || (i === 0 && /^(équipes?|equipes?|teams?|nom|name|clubs?)$/i.test(v))) return;
      v.split(/\s*,\s*(?=[^\d])/).forEach((x) => { x = x.trim().slice(0, 40); if (x && !seen.has(x.toLowerCase())) { seen.add(x.toLowerCase()); out.push(x); } });
    });
    return out;
  }
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!t.dataset) return;
    if (t.dataset.impfile != null && t.files[0]) {
      const f = t.files[0]; if (f.size > 500000) return UI.toast('Fichier trop gros', 'warn');
      const txt = await f.text(); const l = parseTeamList(txt); $('#bulk').value = l.join('\n'); UI.toast(`${l.length} équipe(s) lues : vérifiez puis cliquez sur « Ajouter la liste »`, 'ok', 5000); t.value = '';
    }
    if (t.dataset.impphoto != null && t.files[0]) {
      const f = t.files[0]; UI.toast('Lecture de la photo en cours…', 'info', 4000);
      try {
        if (!window.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
        const r = await window.Tesseract.recognize(f, 'fra');
        const l = parseTeamList(r.data.text); $('#bulk').value = l.join('\n');
        UI.toast(l.length ? `${l.length} ligne(s) lues. Relisez et corrigez avant d’ajouter.` : 'Aucun texte reconnu : essayez une photo plus nette, bien cadrée.', l.length ? 'ok' : 'warn', 6000);
      } catch (x) { UI.toast('Lecture de photo impossible (connexion ?). Utilisez le collage ou un fichier.', 'warn', 6000); }
      t.value = '';
    }
  });
  function logoCtl(t) {
    const lg = TP.safeLogo(t.logo);
    return `<div class="row" style="margin-bottom:.5em;flex-wrap:wrap;gap:.4em">${lg ? `<img src="${esc(lg)}" alt="" style="height:2.4em;width:2.4em;object-fit:contain;border-radius:6px;background:#fff2">` : '<span class="mut">Pas de logo</span>'}<label class="btn sm" style="cursor:pointer">🖼 Logo…<input type="file" accept="image/*" data-logo="${t.id}" hidden></label><button class="btn sm ghost" data-a="logoUrl" data-id="${t.id}">🔗 Adresse</button>${lg ? `<button class="btn sm ghost" data-a="logoDel" data-id="${t.id}">✕</button>` : ''}</div>`;
  }
  function shrinkLogo(file, base, maxLen) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        let size = base || 128, out = '';
        for (let i = 0; i < 3; i++) {
          const k = Math.min(1, size / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          out = c.toDataURL('image/webp', 0.85); if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/png');
          if (out.length < (maxLen || 40000)) break; size = Math.round(size * 0.7);
        }
        URL.revokeObjectURL(u); res(out);
      };
      img.onerror = () => rej(new Error('image')); img.src = u;
    });
  }
  A.logoUrl = async (d) => { const v = await ask('Logo de l’équipe', 'Adresse https:// de l’image', ''); if (v == null) return; if (v && !TP.safeLogo(v)) return UI.toast('Adresse invalide (https:// obligatoire)', 'warn'); mutate((s) => { TP.team(s, d.id).logo = v; }); };
  A.logoDel = (d) => mutate((s) => { TP.team(s, d.id).logo = ''; });
  function playersField(el) {
    const txt = el.value, id = el.dataset.pl;
    mutate((s) => {
      const t = TP.team(s, id), old = t.players || [];
      t.players = TP.parsePlayers(txt).map((p) => { const o = old.find((x) => x.name.toLowerCase() === p.name.toLowerCase()); if (o) p.id = o.id; return p; });
    });
  }
  A.addTeam = () => { const i = $('#newTeam'); if (!i) return; const v = i.value.trim(); if (!v) return; const ok = mutate((s) => !!TP.addTeam(s, v)); if (!ok) UI.toast('Nom vide ou déjà utilisé', 'warn'); const n = $('#newTeam'); if (n) { n.value = ''; n.focus(); } };
  A.bulkTeams = () => { const v = $('#bulk').value.split(/[\n;,]+/).map((x) => x.trim()).filter(Boolean); if (!v.length) return; let n = 0; mutate((s) => v.forEach((x) => { if (TP.addTeam(s, x)) n++; })); UI.toast(`${n} équipe(s) ajoutée(s)`, 'ok'); };
  A.delTeam = (d) => mutate((s) => { s.teams = s.teams.filter((t) => t.id !== d.id); });
  A.shuffleSeeds = () => mutate((s) => TP.shuffle(s.teams.map((t) => t.id)).forEach((id, i) => { TP.team(s, id).seed = i + 1; }));
  A.clearSeeds = () => mutate((s) => s.teams.forEach((t) => { t.seed = 0; }));

  /* ============ Onglet : Paramètres ============ */
  function sec(id, title, body, note) { if (isSimple() && ADV_SEC.has(id)) return ''; return `<details class="set" data-sec="${id}" ${openSec.has(id) ? 'open' : ''}><summary>${title}</summary><div class="body">${note ? `<div class="lockn">${note}</div>` : ''}${body}</div></details>`; }
  function tbEditor() {
    const l = S.settings.tiebreakers, avail = Object.keys(TP.TIEBREAKERS).filter((k) => !l.includes(k));
    return `<div class="wide"><label class="f">Critères de départage, dans l’ordre (appliqués en cas d’égalité de points)</label><div class="tb">${l.map((k, i) => `<div class="it"><b>${i + 1}</b><span>${esc(TP.TIEBREAKERS[k])}</span><button class="btn sm ghost" data-a="tbMove" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-a="tbMove" data-i="${i}" data-d="1" ${i < l.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sm ghost" data-a="tbDel" data-i="${i}">✕</button></div>`).join('') || '<small class="mut">Aucun critère : égalité parfaite départagée par la tête de série.</small>'}</div>${avail.length ? `<div class="row nw" style="margin-top:.5em"><select id="tbAdd">${avail.map((k) => `<option value="${k}">${esc(TP.TIEBREAKERS[k])}</option>`).join('')}</select><button class="btn sm" data-a="tbAdd">+ Ajouter</button></div>` : ''}</div>`;
  }
  A.tbMove = (d) => mutate((s) => { const l = s.settings.tiebreakers, i = +d.i, j = i + +d.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; });
  A.tbDel = (d) => mutate((s) => { s.settings.tiebreakers.splice(+d.i, 1); });
  A.tbAdd = () => mutate((s) => { s.settings.tiebreakers.push($('#tbAdd').value); });

  function tabSettings() {
    const x = S.settings, u = unit(), L = started(), K = S.ties.length > 0;
    const isG = x.format === 'groups', isL = x.format === 'league', isK = x.format === 'ko', isS = x.format === 'swiss';
    const noteL = L ? '🔒 Réglages figés après le lancement du tournoi.' : '';
    let h = '';
    h += sec('gen', '🏷️ Général',
      txt('meta.subtitle', 'Sous-titre', { ph: 'Catégorie, édition, sponsor…' }) + txt('meta.location', 'Lieu') + fld('Date', `<input type="date" data-p="settings.date" data-t="str" value="${esc(x.date)}">`) +
      txt('meta.organizer', 'Organisateur') + txt('meta.logo', 'Logo (emoji ou lettres)', { max: 4 }) + color('meta.accent', 'Couleur principale') +
      sel('meta.sport', 'Sport / jeu', Object.entries(TP.SPORTS).map(([k, s]) => [k, s.icon + ' ' + s.label]), { hook: 'sport', dis: L, h: L ? '' : 'Applique les points, la durée et les périodes habituels du sport (modifiables ensuite).' }) +
      sel('settings.format', 'Format du tournoi', Object.entries(TP.FORMATS), { hook: 'format', dis: L }) +
      txt('meta.publicUrl', 'Adresse publique (QR codes)', { ph: location.origin, max: 120, h: 'À remplir seulement si l’adresse affichée dans la barre du navigateur n’est pas celle que les spectateurs doivent utiliser.' }), '', noteL ? '' : '');
    h += sec('pts', '⭐ Points & bonus',
      chk('settings.allowDraw', 'Match nul possible', { dis: L }) + num('settings.ptsWin', 'Points : victoire', { min: 0, f: 1, step: 0.5 }) + (x.allowDraw ? num('settings.ptsDraw', 'Points : match nul', { min: 0, f: 1, step: 0.5 }) : '') + num('settings.ptsLoss', 'Points : défaite', { min: 0, f: 1, step: 0.5 }) +
      num('settings.ptsForfeitLoss', 'Points de l’équipe forfait', { f: 1, step: 0.5 }) + num('settings.forfeitScore', `Score accordé par forfait (${u}s)`, { min: 0 }) +
      num('settings.ptsPerGoal', `Points par ${u} marqué`, { f: 1, step: 0.1, min: 0 }) +
      num('settings.bonusBigWin', 'Bonus victoire large', { f: 1, step: 0.5, min: 0 }) + num('settings.bigWinMargin', `… à partir de (écart en ${u}s)`, { min: 1 }) +
      num('settings.bonusScore', 'Bonus offensif', { f: 1, step: 0.5, min: 0 }) + num('settings.bonusScoreMin', `… à partir de (${u}s marqués)`, { min: 1 }) +
      num('settings.bonusCleanSheet', `Bonus défensif (aucun ${u} encaissé)`, { f: 1, step: 0.5, min: 0 }) +
      num('settings.bonusNarrowLoss', 'Bonus défaite courte', { f: 1, step: 0.5, min: 0 }) + num('settings.narrowLossMargin', `… écart maximum (${u}s)`, { min: 1 }) +
      chk('settings.liveStandings', 'Classement provisoire pendant les matchs en cours'));
    h += sec('tb', '⚖️ Départage', tbEditor() + num('settings.fpYellow', 'Fair-play : points par carton jaune', { min: 0 }) + num('settings.fpRed', 'Fair-play : points par carton rouge', { min: 0 }));
    if (isG || isL) {
      h += sec('grp', '🧩 Poules',
        (isG ? num('settings.nbGroups', 'Nombre de poules', { min: 1, max: 16, dis: L }) : '') +
        sel('settings.groupMode', 'Répartition des équipes', [['random', 'Tirage au sort'], ['seeded', 'Par têtes de série (serpent)'], ['manual', 'Manuelle (onglet Équipes)']], { dis: L }) +
        sel('settings.groupNames', 'Noms des poules', [['letters', 'Poule A, B, C…'], ['numbers', 'Poule 1, 2, 3…']], { dis: L }) +
        sel('settings.groupLegs', 'Matchs par adversaire', [['1', 'Aller simple'], ['2', 'Aller-retour']], { t: 'int', dis: L }) +
        (isG ? chk('settings.koEnabled', 'Phase finale après les poules', { dis: L }) + (x.koEnabled ? num('settings.qualPerGroup', 'Qualifiés par poule', { min: 1, max: 8 }) + num('settings.wildcards', 'Repêchés (meilleurs suivants)', { min: 0, max: 16, h: 'Les meilleurs classés juste derrière les qualifiés, toutes poules confondues.' }) : '') : ''), noteL);
    }
    if (isG || isK) {
      const kn = K ? '🔒 La phase finale est déjà générée.' : '';
      h += sec('ko', '🏆 Phase finale',
        (isG && !x.koEnabled ? '<small class="mut wide">Activez la phase finale dans « Poules ».</small>' : '') +
        sel('settings.koSeeding', 'Placement dans le tableau', [['seeded', 'Têtes de série (1er vs dernier, évite les mêmes poules)'], ['cross', 'Croisé classique (1er A vs 2e B) — poules paires'], ['random', 'Tirage au sort']], { dis: K }) +
        sel('settings.koLegs', 'Confrontations (tours normaux)', [['1', 'Match sec'], ['2', 'Aller-retour']], { t: 'int', dis: K }) +
        sel('settings.finalLegs', 'Finale', [['1', 'Match sec'], ['2', 'Aller-retour']], { t: 'int', dis: K }) +
        sel('settings.placement', 'Matchs de classement', [['none', 'Aucun'], ['third', 'Petite finale (3e place)'], ['top8', 'Petite finale + places 5 à 8']], { dis: K, h: 'Les places 5 à 8 demandent un tableau d’au moins 8 équipes sans exemptions.' }) +
        chk('settings.koPens', 'Tirs au but en cas d’égalité', { h: 'Sinon, vous désignez le vainqueur manuellement.' }) +
        chk('settings.awayGoals', 'Règle des buts à l’extérieur (aller-retour)') +
        sel('settings.koType', 'Type de tableau', [['single', 'Élimination directe'], ['double', 'Double élimination (tableau des perdants)']], { dis: K, h: 'En double élimination, chaque équipe doit perdre deux fois pour être éliminée. Match sec uniquement, pas de petite finale.' }) +
        (x.koType === 'double' ? chk('settings.gfReset', 'Grande finale avec « reset »', { dis: K, h: 'Si le gagnant du tableau des perdants gagne la grande finale, un deuxième match est joué.' }) : ''), kn);
    }
    if (isS) h += sec('sw', '🔀 Système suisse', num('settings.swissRounds', 'Nombre de rondes', { min: 1, max: 15, dis: L }) + sel('settings.swissFirst', 'Première ronde', [['random', 'Au hasard'], ['seed', 'Par têtes de série (haut vs bas)']], { dis: L }) + sel('settings.swissBye', 'Exempt (nombre impair)', [['win', 'Compte comme une victoire'], ['draw', 'Compte comme un nul'], ['none', 'Aucun point']]), noteL);
    h += sec('plan', '📅 Planning',
      chk('settings.schedule', 'Planning automatique (heures et terrains)', { dis: L }) +
      fld('Heure de début', `<input type="time" data-p="settings.startTime" data-t="str" value="${esc(x.startTime)}">`) +
      area('settings.fields', 'Terrains (un par ligne)', { lines: 1, rows: 3, h: 'Ex : Terrain 1, Terrain 2… Les matchs sont répartis sur les terrains disponibles.' }).replace('data-t="lines"', 'data-t="lines" data-h="fields"') +
      chk('settings.autoShift', '⏱ Retard : décaler automatiquement les matchs suivants du terrain') + num('settings.shiftTol', 'Retard minimum pour décaler (min)', { min: 1, max: 30, h: 'Si un match démarre plus tard que prévu, les suivants glissent d’autant (le match en retard n’est pas reporté).' }) +
      chk('settings.callUpOn', '📣 Prévenir les équipes du prochain match (écran, téléphones des spectateurs, alerte)') + num('settings.callUpMin', 'Prévenir combien de minutes avant la fin du match en cours ?', { min: 1, max: 30, h: 'Ex : 5 = « Préparez-vous » apparaît 5 minutes avant la fin, avec le terrain. Désactivez la case pour ne rien afficher.' }) +
      num('settings.matchMin', ((isG && x.koEnabled) || isK) ? (isK ? 'Durée d’un match (min)' : 'Durée d’un match de poule (min)') : 'Durée d’un match (min)', { min: 1, h: 'Durée planifiée : le programme, le chrono et la prévision de fin s’en servent.' }) +
      per('settings.periods', ((isG && x.koEnabled) || isK) ? 'Poules : une ou deux mi-temps ?' : 'Une ou deux mi-temps ?', false) +
      (((isG && x.koEnabled) || isK) ? num('settings.koMin', 'Phase finale : durée d’un match (min)', { min: 0, max: 240, h: '0 = même durée que ci-dessus. Ex : 5 min en poule, 10 min à partir des quarts.' }) + per('settings.koPer', 'Phase finale : une ou deux mi-temps ?', true) + num('settings.finalMin', 'Finale : durée (min)', { min: 0, max: 240, h: '0 = comme la phase finale. Ex : 15 min.' }) + per('settings.finalPer', 'Finale : une ou deux mi-temps ?', true) +
        '<details style="margin:.4em 0"><summary class="mut" style="cursor:pointer">Détail par tour (facultatif)</summary>' + num('settings.r16Min', 'Huitièmes de finale (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.r16Per', 'Huitièmes de finale : mi-temps', true) + num('settings.qfMin', 'Quarts de finale (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.qfPer', 'Quarts de finale : mi-temps', true) + num('settings.sfMin', 'Demi-finales (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.sfPer', 'Demi-finales : mi-temps', true) + num('settings.thirdMin', 'Match pour la 3e place / classement (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.thirdPer', 'Match pour la 3e place / classement : mi-temps', true) + '</details>' : '') +
      num('settings.breakMin', 'Pause entre deux matchs (min)', { min: 0 }) +
      fld('Pause de midi : début', `<input type="time" data-p="settings.lunchStart" data-t="str" value="${esc(x.lunchStart || '12:30')}">`) + num('settings.lunchMin', 'Pause de midi : durée (min, 0 = aucune)', { min: 0, max: 240 }) + progBox() +
      num('settings.restGap', 'Matchs de repos minimum par équipe', { min: 0, max: 5, h: 'Évite d’enchaîner une équipe quand c’est possible.' }) +
      ((isG || isK) ? num('settings.koPauseMin', 'Pause avant la phase finale (min)', { min: 0 }) : ''), L ? 'Les horaires déjà créés se modifient dans l’onglet Matchs.' : '');
    h += sec('live', '⏱️ Match en direct',
      '<div class="hint" style="margin:.3em 0">Mi-temps et durées : voir « Planning » ci-dessus (une période dure la durée du match ÷ le nombre de périodes).</div>' +
      chk('settings.clockDown', 'Chrono à rebours (temps restant)') + chk('settings.clockContinuous', 'Chrono continu entre les périodes (45′ → 90′)') +
      chk('settings.trackScorers', `Suivre les ${u}s (événements, buteurs)`) + chk('settings.askScorer', 'Demander le nom du joueur à chaque marque') + chk('settings.cards', 'Cartons jaunes / rouges') +
      num('settings.autoEndAt', `Fin automatique à X ${u}s (0 = désactivé)`, { min: 0, h: 'Ex : 13 en pétanque, 10 au baby-foot.' }));
    h += sec('reg', '📝 Inscriptions & capitaines',
      chk('settings.regOpen', 'Inscriptions en ligne ouvertes', { h: 'Lien et QR code dans l’onglet Partage. Seulement avant le lancement.' }) +
      chk('settings.regAuto', 'Accepter automatiquement (sans validation)') + num('settings.maxTeams', 'Nombre maximum d’équipes (0 = illimité)', { min: 0, max: 128 }) +
      chk('settings.regPlayers', 'Exiger la liste des joueurs à l’inscription') +
      sel('settings.reportMode', 'Score saisi par les capitaines', [['off', 'Désactivé'], ['validate', 'Les deux saisissent, vous validez'], ['auto', 'Validation automatique si les deux scores concordent']], { h: 'Pour les tournois sans arbitre. Chaque capitaine a un lien personnel (onglet Partage).' }));
    h += sec('plyr', '🧑‍🤝‍🧑 Joueurs & suspensions',
      chk('settings.suspensions', 'Suspensions automatiques', { h: 'Active le suivi des cartons par joueur. Les joueurs suspendus sont signalés dans les listes.' }) +
      num('settings.suspYellows', 'Jaunes cumulés pour un match de suspension', { min: 1, max: 10 }) + num('settings.suspRed', 'Matchs de suspension après un rouge', { min: 0, max: 10 }));
    h += sec('snd', '🔊 Sons & compte à rebours',
      chk('display.sounds.on', 'Sons sur l’écran projeté', { h: 'Le navigateur de l’écran demande un clic une première fois pour autoriser le son.' }) + num('display.sounds.vol', 'Volume (0 à 1)', { f: 1, min: 0, max: 1, step: 0.1 }) +
      sel('display.sounds.goal', 'Son de but', SOUNDS) + sel('display.sounds.end', 'Son de fin de match', SOUNDS) + sel('display.sounds.start', 'Son de coup d’envoi', SOUNDS) + sel('display.sounds.count', 'Son du compte à rebours', SOUNDS) +
      txt('display.sounds.goalUrl', 'Musique de but personnalisée (adresse https://…mp3)', { max: 300 }) + txt('display.sounds.endUrl', 'Son de fin personnalisé (adresse)', { max: 300 }) + txt('display.sounds.startUrl', 'Son de début personnalisé (adresse)', { max: 300 }) +
      num('settings.countdownSec', 'Compte à rebours avant le coup d’envoi (secondes, 0 = aucun)', { min: 0, max: 60 }));
    h += sec('soc', '🎉 Public interactif',
      chk('public.predictions', '🔮 Pronostics + classement des pronostiqueurs') + num('settings.predExact', 'Points : score exact', { min: 0 }) + num('settings.predOutcome', 'Points : bon résultat', { min: 0 }) +
      chk('public.mvp', '⭐ Vote du joueur du match (nécessite les listes de joueurs)') + chk('public.photos', '📸 Mur de photos (les photos passent par l’onglet Demandes)') +
      sel('public.theme', 'Thème de la page spectateurs', [['', 'Le même que l’écran projeté'], ...THEMES]) +
      chk('public.showMenu', '🍔 Afficher la buvette sur la page spectateurs') + chk('public.showStats', '📈 Afficher statistiques et palmarès') +
      txt('public.diplomaText', 'Texte des diplômes', { max: 120 }) + txt('public.signature', 'Signature des diplômes', { max: 80, ph: 'Le comité d’organisation' }));
    h += sec('menu', '🍔 Menu & buvette',
      txt('menu.hours', 'Horaires', { ph: 'Ouvert 10h – 18h', max: 80 }) + txt('menu.note', 'Note (plat du jour, promo…)', { max: 120 }) +
      area('menu.items', 'Articles (un par ligne : « Nom | prix »)', { lines: 1, rows: 6, ph: 'Sandwich | 4 €\nBoisson | 1,50 €' }));
    h += sec('pub', '📱 Infos publiques',
      area('public.info', 'Informations pour les spectateurs', { rows: 5, ph: 'Adresse, buvette, parking, règlement, programme de la journée…' }) +
      chk('public.showScorers', 'Afficher les buteurs') + chk('public.showBracket', 'Afficher le tableau final') + chk('public.showSchedule', 'Afficher le planning complet') + chk('public.allowFollow', 'Autoriser « suivre mon équipe » (alertes)'));
    return `<h2 class="sec">⚙️ Paramètres <small class="mut">enregistrés automatiquement, appliqués en direct</small></h2><div class="card row nw" style="justify-content:space-between;align-items:center;margin-bottom:.8em"><span>${isSimple() ? '🟢 <b>Mode simple</b> : seulement l’essentiel.' : '🛠️ <b>Mode avancé</b> : tous les réglages.'}</span><button class="btn sm" data-a="toggleSimple">${isSimple() ? 'Passer en mode avancé' : 'Passer en mode simple'}</button></div>${h}`;
  }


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

  /* ============ Onglet : Affichage ============ */
  function tabDisplay() {
    const d = S.display, u = UI.baseUrl(S) + '/d/' + ID;
    const cur = d.mode === 'auto' ? 'auto' : d.mode === 'pin' ? 'pin' : 'match';
    const lives = S.matches.filter((m) => !m.bye && m.a && m.b).sort(TP.sortByTime);
    return `<h2 class="sec">📺 Écran d’affichage <small class="mut">second écran / vidéoprojecteur</small></h2>
    <div class="grid g2">
      <div class="card"><h3>Ce qui est affiché</h3>
        <div class="seg" style="margin-bottom:.8em"><button class="${cur === 'auto' ? 'on' : ''}" data-a="scene" data-v="auto">🔄 Défilement auto</button><button class="${cur === 'pin' ? 'on' : ''}" data-a="scene" data-v="${d.scene || 'live'}">📌 Écran fixe</button><button class="${cur === 'match' ? 'on' : ''}" data-a="pinMatchPick">🎯 Match plein écran</button></div>
        ${sel('display.scene', 'Écran fixe', Object.entries(SCENES))}
        ${fld('Match plein écran', `<select data-p="display.pinMatch" data-t="str" data-h="pinmode"><option value="">–</option>${lives.map((m) => `<option value="${m.id}" ${d.pinMatch === m.id ? 'selected' : ''}>${esc(TP.fmtT(m.t))} · ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</option>`).join('')}</select>`, 'Choisir un match le passe en plein écran.')}
        <h3 style="margin-top:1em">Défilement automatique</h3>
        ${Object.entries(SCENES).filter(([k]) => k !== 'podium').map(([k, l]) => chk('display.scenes.' + k, l)).join('')}
        ${num('display.sceneSec', 'Durée par écran (secondes)', { min: 4, max: 120 })}
        ${chk('display.liveFirst', 'Revenir au direct entre chaque écran quand un match est en cours')}
        ${num('display.perPage', 'Lignes par page (listes)', { min: 3, max: 30 })}
      </div>
      <div class="card"><h3>Apparence & animations</h3>
        ${sel('display.theme', 'Thème', THEMES)}
        ${fld('Taille du texte', `<input type="range" min="0.6" max="1.6" step="0.05" data-p="display.scale" data-t="float" value="${d.scale}">`)}
        ${chk('display.showQR', 'Petit QR code en permanence (coin de l’écran)')}
        ${chk('display.ticker', 'Bandeau d’annonces et derniers résultats')}
        ${chk('display.showClock', 'Afficher l’heure')}
        ${chk('display.goalOverlay', 'Animation plein écran à chaque but / fin de match')}
        ${num('display.overlaySec', 'Durée de l’animation (secondes)', { min: 2, max: 20 })}
        ${area('display.message', 'Message plein écran (écran « Message »)', { rows: 3, ph: 'Bienvenue ! Pause déjeuner jusqu’à 13h30…' })}
        ${num('display.sponsorSec', 'Durée d’affichage de chaque partenaire (secondes)', { min: 2, max: 60 })}
        ${sponsorStats()}
        ${chk('display.sponsorBand', 'Bandeau de partenaires qui défile en bas de l’écran (en permanence)')}
        ${num('display.sponsorBandSec', 'Vitesse du défilement : secondes par partenaire (plus petit = plus rapide)', { min: 2, max: 20 })}
        ${chk('public.showSponsors', 'Afficher aussi le bandeau défilant sur le téléphone des spectateurs')}
        ${sponsorEditor()}
        ${imageTool()}
        <div class="row"><button class="btn" data-a="fx">🎉 Lancer des confettis</button><button class="btn" data-a="flash">⚡ Message éclair</button></div>
      </div>
    </div>
    <div class="card" style="margin-top:1em"><div class="row"><h3 style="margin:0">Aperçu</h3><span class="sp"></span><a class="btn sm" href="/d/${ID}" target="_blank">Ouvrir en plein écran ↗</a><button class="btn sm" data-a="copy" data-v="${esc(u)}">Copier le lien</button></div><div class="prev" id="prev" style="margin-top:.7em"></div></div>`;
  }
  HOOK.pinmode = (s, v) => { if (v) s.display.mode = 'match'; };
  A.pinMatchPick = () => { const sel0 = $('[data-p="display.pinMatch"]'); if (S.display.pinMatch) mutate((s) => { s.display.mode = 'match'; }); else { UI.toast('Choisissez d’abord un match dans la liste', 'warn'); if (sel0) sel0.focus(); } };
  A.fx = () => mutate((s) => { s.event = { id: TP.uid('e'), type: 'fx', fx: 'confetti', ts: now() }; }, { noHist: true });
  A.flash = async () => { const v = await ask('Message éclair', 'Texte affiché 6 secondes en plein écran', ''); if (!v) return; mutate((s) => { s.event = { id: TP.uid('e'), type: 'flash', ts: now(), title: v, sub: '' }; }, { noHist: true }); };
  A.copy = (d) => { (navigator.clipboard ? navigator.clipboard.writeText(d.v) : Promise.reject()).then(() => UI.toast('Lien copié', 'ok'), () => { prompt('Copiez le lien :', d.v); }); };
  function mountPreview() {
    const box = $('#prev'); if (!box) return;
    const f = document.createElement('iframe');
    f.src = '/d/' + ID + '?preview=1'; f.setAttribute('loading', 'lazy');
    box.appendChild(f);
    const fit = () => { f.style.transform = `scale(${box.clientWidth / 1280})`; };
    fit(); new ResizeObserver(fit).observe(box);
  }

  /* ============ Onglet : Partage ============ */
  function tabShare() {
    const base = UI.baseUrl(S), w = `${base}/w/${ID}`, d = `${base}/d/${ID}`, c = `${location.origin}/c/${ID}#k=${token}`, r = `${base}/r/${ID}`;
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
    return `${closeCard()}<h2 class="sec">🔗 Partage</h2>
    ${local ? `<div class="stage done" style="margin-bottom:1em"><div><b>⚠ Vous êtes sur « ${esc(location.hostname)} »</b><br><small>Les téléphones des spectateurs ne pourront pas ouvrir cette adresse. ${lanInfo && lanInfo.lan.length ? 'Utilisez l’adresse réseau local ci-dessous (même Wi‑Fi) ou publiez l’appli sur Render.' : 'Publiez l’appli sur Internet (Render) ou connectez-vous via l’adresse réseau de l’ordinateur.'}</small></div>${(lanInfo ? lanInfo.lan : []).map((u) => `<button class="btn sm" data-a="setBase" data-v="${esc(u)}">Utiliser ${esc(u)}</button>`).join('')}</div>` : ''}
    <div class="grid g2">
      <div class="card" style="text-align:center"><h3>📱 Spectateurs</h3><div class="qrbox" id="qrW"></div><p style="margin:.6em 0 .2em"><b>${esc(w)}</b></p><small class="mut">Code : <b>${ID}</b></small><div class="row" style="justify-content:center;margin-top:.7em"><button class="btn sm" data-a="copy" data-v="${esc(w)}">Copier</button><button class="btn sm" data-a="poster">🖨️ Imprimer l’affiche</button></div></div>
      <div class="card"><h3>📺 Écran d’affichage</h3><p class="mut">À ouvrir sur le second écran / vidéoprojecteur, en plein écran (touche F11).</p><p style="margin:.5em 0;word-break:break-all"><b>${esc(d)}</b></p><div class="row"><a class="btn pri" href="/d/${ID}" target="_blank">Ouvrir ↗</a><button class="btn" data-a="copy" data-v="${esc(d)}">Copier le lien</button></div><p style="margin-top:.6em">${pres.display ? `<span class="chip ok">${pres.display} écran(s) connecté(s)</span>` : '<span class="chip">Aucun écran connecté</span>'}</p>
        <hr style="border:0;border-top:1px solid var(--line);margin:1em 0">
        <h3>🎛️ Lien de contrôle <small class="mut">(secret)</small></h3><p class="mut">Pour piloter depuis un second appareil (tablette d’arbitre, téléphone). Quiconque a ce lien peut tout modifier.</p><div class="row"><button class="btn" data-a="copy" data-v="${esc(c)}">Copier le lien de contrôle</button></div>
        <hr style="border:0;border-top:1px solid var(--line);margin:1em 0">
        <h3>🖨️ Rapport imprimable</h3><div class="row"><a class="btn" href="/r/${ID}" target="_blank">Planning, résultats & classements ↗</a></div></div>
    </div>` + shareExtra();
  }
  let spData = null;


  function progBox() {
    const x = S.settings, ms = S.matches.filter((m) => !m.bye), n = ms.length;
    if (!n) return '<div class="lockn">Le programme complet (nombre de matchs, heure de fin) sera calculé dès que le tournoi sera lancé.</div>';
    const ts = ms.filter((m) => m.t != null).map((m) => m.t), end = ts.length ? Math.max(...ms.filter((m) => m.t != null).map((m) => m.t + TP.matchDur(S, m))) : null, e = TP.estimateProgram(x, n);
    return `<div class="card" style="margin:.6em 0"><b>📋 Programme</b><div>${n} matchs sur ${Math.max(1, (x.fields || []).length)} terrain(s) · premier match ${TP.fmtT(TP.parseT(x.startTime))} · fin prévue <b>${TP.fmtT(end != null ? end : e.end)}</b>${x.lunchMin > 0 ? ` · pause ${TP.fmtT(TP.parseT(x.lunchStart))}–${TP.fmtT(TP.parseT(x.lunchStart) + +x.lunchMin)}` : ''}</div>
      ${started() ? '<div class="row" style="margin-top:.5em"><button class="btn" data-a="replan">🔄 Recalculer tout le programme avec ces réglages</button></div>' : ''}</div>`;
  }
  A.replan = () => { if (!confirm('Recalculer les horaires de tous les matchs non terminés avec les réglages actuels ?')) return; mutate((s) => TP.reschedule(s, TP.parseT(s.settings.startTime))); UI.toast('Programme recalculé', 'ok'); };

  function imageTool() {
    const im = (S.menu || {}).image;
    return `<div class="fld"><label class="f">🖼️ Image à l’écran <small class="mut">(ex : la carte de la buvette, un plan, une affiche)</small></label>
      ${im ? `<div class="row nw" style="gap:.6rem;align-items:center;margin-bottom:.5rem"><img src="${esc(im)}" alt="" style="max-height:7em;max-width:12em;border-radius:8px;background:#fff2"><div class="col" style="gap:.4rem"><div class="row nw" style="align-items:center;gap:.4rem"><button class="btn pri" data-a="showImage">📺 Afficher à l’écran maintenant</button><input type="number" id="imgSec" min="3" max="60" value="12" style="width:4.5em"><span class="mut">s</span></div><button class="btn sm ghost" data-a="imgDel">Supprimer l’image</button></div></div>` : '<div class="mut" style="margin-bottom:.4rem">Aucune image.</div>'}
      <label class="btn" style="cursor:pointer">📷 ${im ? 'Remplacer' : 'Choisir'} l’image<input type="file" accept="image/*" data-imgfile hidden></label>
      <small class="mut" style="display:block;margin-top:.3rem">L’image apparaît aussi dans l’onglet Buvette des spectateurs et dans l’écran « Buvette » du défilement.</small></div>`;
  }
  A.showImage = () => { const sec = Math.min(60, Math.max(3, parseInt(($('#imgSec') || {}).value, 10) || 12)); mutate((s) => { if (s.menu.image) s.event = { id: TP.uid('e'), type: 'image', ts: now(), title: '', sub: '', src: s.menu.image, sec }; }, { noHist: true }); UI.toast('Image envoyée à l’écran', 'ok'); };
  A.imgDel = () => mutate((s) => { s.menu.image = ''; });
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!(t.dataset && t.dataset.imgfile != null && t.files[0])) return;
    try { const url = await shrinkLogo(t.files[0], 1000, 140000); if (url.length > 190000) return UI.toast('Image trop lourde', 'warn'); mutate((s) => { s.menu.image = url; }); } catch (x) { UI.toast('Image illisible', 'warn'); }
  });

  function closeCard() {
    if (!started()) return '';
    if (S.meta.closed) return `<div class="card" style="border:2px solid #64748b;margin-bottom:1em"><h3>🏁 Tournoi clôturé</h3><p class="mut">Clôturé le ${new Date(S.meta.closed).toLocaleString('fr-FR')}. Spectateurs, arbitres, co‑animateurs, capitaines et alertes sont exclus ; l’écran affiche le podium.</p><div class="row" style="gap:.5rem;flex-wrap:wrap"><a class="btn pri" href="/p/${ID}?m=report" target="_blank">📄 Compte rendu PDF</a><button class="btn" data-a="reopenT">↺ Rouvrir le tournoi</button></div></div>`;
    return `<div class="card" style="margin-bottom:1em"><h3>🏁 Clôturer le tournoi</h3><p class="mut">À la fin : ferme les accès (spectateurs, arbitres, co‑animateurs, capitaines, inscriptions, alertes téléphone), affiche le podium sur l’écran et enregistre l’édition au palmarès. Vous gardez la main et pouvez rouvrir.</p><div class="row" style="gap:.5rem;flex-wrap:wrap"><button class="btn bad" data-a="closeT">🏁 Clôturer le tournoi</button><a class="btn" href="/p/${ID}?m=report" target="_blank">📄 Compte rendu PDF</a></div></div>`;
  }
  A.closeT = () => {
    if (!confirm('Clôturer le tournoi ?\n\nTous les accès sont fermés : spectateurs, arbitres, co-animateurs, capitaines, inscriptions et alertes téléphone. Seul cet écran de contrôle reste actif.\nVous pourrez le rouvrir.')) return;
    mutate((s) => { s.meta.closed = now(); s.settings.regOpen = false; if (TP.isFinished(s)) TP.archiveEdition(s); });
    UI.toast('Tournoi clôturé 🏁', 'ok', 5000); render();
  };
  A.reopenT = () => { mutate((s) => { s.meta.closed = 0; }); UI.toast('Tournoi rouvert', 'ok'); render(); };
  function sponsorEditor() {
    const l = S.display.sponsors || [];
    return `<div class="fld"><label class="f">Partenaires <small class="mut">(${l.length}) — texte, logo envoyé depuis l’appareil ou adresse https://…</small></label>
      ${l.map((x, i) => `<div class="row nw" style="align-items:center;gap:.5rem;margin-bottom:.35rem"><div style="width:6em;height:2.6em;display:grid;place-items:center;background:#fff2;border-radius:8px;overflow:hidden">${TP.safeLogo(x) ? `<img src="${esc(TP.safeLogo(x))}" alt="" style="max-height:2.4em;max-width:5.8em">` : `<small>${esc(x).slice(0, 14)}</small>`}</div>
        ${TP.safeLogo(x) ? `<span class="mut" style="flex:1">Logo</span>` : `<input type="text" data-spedit="${i}" value="${esc(x)}" maxlength="80" style="flex:1">`}
        <button class="btn sm ghost" data-a="spMove" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn sm ghost" data-a="spMove" data-i="${i}" data-d="1" ${i === l.length - 1 ? 'disabled' : ''}>↓</button><button class="btn sm ghost" data-a="spDel" data-i="${i}">✕</button></div>`).join('') || '<div class="mut" style="margin-bottom:.4rem">Aucun partenaire pour l’instant.</div>'}
      <div class="row nw" style="gap:.4rem;flex-wrap:wrap"><input type="text" id="spNew" placeholder="Nom ou adresse https:// d’un logo" maxlength="400" style="flex:1;min-width:12em"><button class="btn" data-a="spAdd">+ Ajouter</button>
        <label class="btn" style="cursor:pointer">📷 Logo depuis l’appareil<input type="file" accept="image/*" data-spfile hidden></label></div></div>`;
  }
  A.spAdd = () => { const i = $('#spNew'), v = (i.value || '').trim(); if (!v) return; if (/^https?:/i.test(v) && !TP.safeLogo(v)) return UI.toast('Adresse d’image invalide (https:// obligatoire)', 'warn'); mutate((s) => { s.display.sponsors = (s.display.sponsors || []).concat(v).slice(0, 30); }); i.value = ''; };
  A.spDel = (d) => mutate((s) => { s.display.sponsors.splice(+d.i, 1); });
  A.spMove = (d) => mutate((s) => { const l = s.display.sponsors, i = +d.i, j = i + +d.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.spedit != null) { const v = t.value.trim(), i = +t.dataset.spedit; mutate((s) => { if (v) s.display.sponsors[i] = v; else s.display.sponsors.splice(i, 1); }); return; }
    if (t.dataset && t.dataset.spfile != null && t.files[0]) {
      try { const url = await shrinkLogo(t.files[0], 200); mutate((s) => { s.display.sponsors = (s.display.sponsors || []).concat(url).slice(0, 30); }); } catch (x) { UI.toast('Image illisible', 'warn'); }
    }
  });
  function sponsorStats() {
    if (!spData) { fetch(`/api/t/${ID}/sponsors`, { headers: { 'X-Token': token } }).then((r) => r.json()).then((j) => { spData = j; if (tab === 'display') render(true); }).catch(() => { spData = {}; }); return ''; }
    const l = Object.entries(spData).sort((a, b) => b[1].sec - a[1].sec);
    return l.length ? `<div class="fld"><label class="f">Passages des partenaires à l’écran</label><table class="st"><thead><tr><th class="tn">Partenaire</th><th>Passages</th><th>Durée</th></tr></thead><tbody>${l.map(([n, v]) => `<tr><td class="tn">${esc(n.slice(0, 40))}</td><td>${v.shows}</td><td>${Math.round(v.sec / 60 * 10) / 10} min</td></tr>`).join('')}</tbody></table><a class="btn sm" href="/api/t/${ID}/sponsors.csv?k=${token}">⬇ Export CSV</a></div>` : '';
  }
  A.setBase = (d) => mutate((s) => { s.meta.publicUrl = d.v; });
  A.poster = () => {
    const w = `${UI.baseUrl(S)}/w/${ID}`;
    const p = document.createElement('div');
    p.className = 'poster';
    p.innerHTML = `<h1>${esc(S.meta.logo)} ${esc(S.meta.name)}</h1><p>Suivez le tournoi en direct sur votre téléphone</p><div class="qrbox" id="qrP"></div><p><b>${esc(w)}</b></p>`;
    document.body.appendChild(p);
    UI.qr(p.querySelector('#qrP'), w, 420);
    document.body.classList.add('printing');
    setTimeout(() => { window.print(); document.body.classList.remove('printing'); p.remove(); }, 400);
  };


  /* ============ Onglet : Demandes (inscriptions, scores, photos) ============ */
  async function loadInbox() {
    try {
      const r = await fetch(`/api/t/${ID}/inbox`, { headers: { 'X-Token': token }, cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      const n = j.items.length, newer = n > inboxN;
      inboxItems = j.items; inboxN = n; updateHeader();
      if (newer) UI.toast('📥 Nouvelle demande reçue', 'ok');
      if (tab === 'inbox') render(true);
    } catch (e) { /* */ }
  }
  function tabInbox() {
    const l = inboxItems;
    const reg = (it) => `<div class="card inb"><div><b>📝 ${esc(it.name)}</b><br><small class="mut">${esc(it.captain || '—')}${it.contact ? ' · ' + esc(it.contact) : ''}${it.players ? ' · ' + TP.parsePlayers(it.players).length + ' joueur(s)' : ''}</small></div><div class="row"><button class="btn ok" data-a="inb" data-id="${it.id}" data-act="accept">✔ Accepter</button><button class="btn bad" data-a="inb" data-id="${it.id}" data-act="reject">✕ Refuser</button></div></div>`;
    const sc = (it) => {
      const m = TP.match(S, it.match); if (!m) return '';
      const a = it.a ? `${it.a.sa}–${it.a.sb}` : '…', b = it.b ? `${it.b.sa}–${it.b.sb}` : '…';
      const val = it.a || it.b;
      return `<div class="card inb"><div><b>⚽ ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</b><br><small class="mut">${esc(TP.sideName(S, m, 'a'))} dit : <b>${a}</b> · ${esc(TP.sideName(S, m, 'b'))} dit : <b>${b}</b> · ${it.status === 'conflict' ? '<span style="color:var(--bad)">⚠ désaccord</span>' : it.status === 'agree' ? '<span style="color:var(--ok)">✔ concordants</span>' : 'un seul score'}</small></div><div class="row">${[it.a, it.b].filter(Boolean).filter((v, i, ar) => ar.findIndex((w) => w.sa === v.sa && w.sb === v.sb) === i).map((v) => `<button class="btn ok" data-a="inb" data-id="${it.id}" data-act="apply" data-sa="${v.sa}" data-sb="${v.sb}">Valider ${v.sa}–${v.sb}</button>`).join('')}<button class="btn ghost" data-a="inb" data-id="${it.id}" data-act="dismiss">Ignorer</button></div></div>`;
    };
    const ph = (it) => `<div class="card inb"><img src="/api/t/${ID}/photo/${it.pid}?k=${token}" style="max-height:140px;border-radius:8px" alt=""><div><b>📸 ${esc(it.name)}</b><br><small class="mut">${esc(it.caption || '')}</small></div><div class="row"><button class="btn ok" data-a="inb" data-id="${it.id}" data-act="approve">Afficher</button><button class="btn bad" data-a="inb" data-id="${it.id}" data-act="reject">Supprimer</button></div></div>`;
    const part = (t, f) => { const x = l.filter((i) => i.type === t); return x.length ? x.map(f).join('') : ''; };
    return `<h2 class="sec">📥 Demandes <small class="mut">${l.length} en attente</small></h2>
      ${l.length ? '' : '<div class="empty"><b>📭</b>Rien à valider pour le moment. Les inscriptions, les scores saisis par les capitaines et les photos des spectateurs arrivent ici.</div>'}
      ${part('reg', reg)}${part('score', sc)}${part('photo', ph)}
      ${(S.wall || []).length ? `<h2 class="sec">🖼 Mur de photos <small class="mut">${S.wall.length} affichée(s)</small></h2><div class="row" style="flex-wrap:wrap">${S.wall.map((w) => `<div class="card" style="padding:.4em;text-align:center"><img src="/api/t/${ID}/photo/${w.id}" style="height:90px;border-radius:6px" alt=""><br><button class="btn sm bad" data-a="unwall" data-id="${w.id}">Retirer</button></div>`).join('')}</div>` : ''}`;
  }
  A.inb = async (d) => {
    const body = { action: d.act, sa: d.sa, sb: d.sb };
    const r = await fetch(`/api/t/${ID}/inbox/${d.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) return UI.toast(j.error || 'Erreur', 'bad');
    inboxItems = j.items; inboxN = j.items.length;
    if (d.act === 'accept') UI.toast('Équipe ajoutée', 'ok');
    render();
  };
  A.unwall = (d) => { mutate((s) => { s.wall = (s.wall || []).filter((w) => w.id !== d.id); }); fetch(`/api/t/${ID}/inbox/photo_${d.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ action: 'reject' }) }).catch(() => {}); };

  /* ============ Partage : arbitres, animateurs, capitaines ============ */
  async function loadKeys() {
    try { const r = await fetch(`/api/t/${ID}/keys`, { headers: { 'X-Token': token }, cache: 'no-store' }); if (r.ok) { keysData = await r.json(); if (tab === 'share') render(true); } } catch (e) { /* */ }
  }
  A.addKey = async (d) => {
    const label = await ask(d.role === 'admin' ? 'Nouvel animateur' : 'Nouvel arbitre', 'Nom (ex : Arbitre terrain 1)', '');
    if (label === null) return;
    const field = d.role === 'ref' ? (S.settings.fields.length > 1 ? await ask('Terrain de l’arbitre', 'Numéro du terrain (1 à ' + S.settings.fields.length + ') — vide = tous', '') : '') : '';
    if (field === null) return;
    const f = field === '' || isNaN(parseInt(field, 10)) ? null : Math.max(0, parseInt(field, 10) - 1);
    const r = await fetch(`/api/t/${ID}/keys`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ role: d.role, label, field: f }) });
    if (!r.ok) return UI.toast('Erreur', 'bad'); await loadKeys();
  };
  A.importRefs = () => {
    modal(`<h3>📥 Liste d’arbitres</h3><p class="mut">Un arbitre par ligne. Après un point-virgule, vous pouvez ajouter un terrain et des disponibilités : <code>Marie ; 1 ; 9h-12h, 14h-17h</code> ou <code>Jean ; 14h-18h</code>. Sans disponibilité, l’arbitre est libre toute la journée. Vous pouvez coller des colonnes depuis Excel.</p><textarea id="refs_txt" rows="9" style="width:100%" placeholder="Marie ; 1 ; 9h-12h&#10;Jean ; 14h-18h&#10;Luc ; 2"></textarea><div class="acts"><button class="btn" data-a="closeModal">Annuler</button><button class="btn pri" data-a="doImportRefs">Importer</button></div>`);
  };
  A.doImportRefs = async () => {
    const list = TP.parseRefList($('#refs_txt').value); if (!list.length) return UI.toast('Aucun nom', 'bad');
    closeModal(); let made = 0, skipped = 0; const add = [];
    for (const r of list) {
      if ((S.refs || []).some((x) => x.name.toLowerCase() === r.name.toLowerCase()) || add.some((x) => x.name.toLowerCase() === r.name.toLowerCase())) { skipped++; continue; }
      const f = r.field != null && r.field < S.settings.fields.length ? r.field : null;
      const have = keysData && keysData.keys.some((k) => k.role === 'ref' && k.label.toLowerCase() === r.name.toLowerCase());
      if (!have) { try { const q = await fetch(`/api/t/${ID}/keys`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ role: 'ref', label: r.name, field: f }) }); if (!q.ok) { skipped++; continue; } } catch (e) { skipped++; continue; } }
      add.push(Object.assign({ id: TP.uid('r'), name: r.name, field: f }, r.avail ? { avail: r.avail } : {})); made++;
    }
    if (add.length) mutate((s) => { s.refs = (s.refs || []).concat(add); });
    await loadKeys();
    UI.toast(`${made} arbitre(s) ajouté(s)${skipped ? ' · ' + skipped + ' ignoré(s) (déjà présents ou erreur)' : ''}`, made ? 'ok' : 'bad', 4500);
  };
  A.delRef = async (d) => {
    const r = (S.refs || []).find((x) => x.id === d.id); if (!r || !confirm(`Retirer ${r.name} de la liste (son accès sera supprimé et ses matchs désaffectés) ?`)) return;
    const k = keysData && keysData.keys.find((x) => x.role === 'ref' && x.label === r.name);
    if (k) { try { await fetch(`/api/t/${ID}/keys/${k.key}`, { method: 'DELETE', headers: { 'X-Token': token } }); } catch (e) { /* */ } }
    mutate((s) => { s.refs = (s.refs || []).filter((x) => x.id !== d.id); s.matches.forEach((m) => { if (m.ref === d.id) delete m.ref; }); });
    await loadKeys();
  };
  A.assignRefs = (d) => {
    let res; mutate((s) => { res = TP.assignReferees(s, d.m, false); });
    UI.toast(`${res.done} match(s) affecté(s)${res.missing ? ' · ' + res.missing + ' sans arbitre disponible (ajoutez des arbitres)' : ''}`, res.missing ? 'warn' : 'ok', 5000);
  };
  A.editRef = async (d) => {
    const r = (S.refs || []).find((x) => x.id === d.id); if (!r) return;
    const av = await ask('Disponibilités de ' + r.name, 'Ex : 9h-12h, 14h-17h (vide = libre toute la journée)', TP.fmtAvail(r.avail));
    if (av === null) return;
    const list = av ? TP.parseAvail(av) : [];
    if (av && !list.length) return UI.toast('Format non reconnu. Exemple : 9h-12h, 14h-17h', 'bad', 4500);
    let f = r.field;
    if (S.settings.fields.length > 1) { const x = await ask('Terrain de ' + r.name, 'Numéro du terrain (1 à ' + S.settings.fields.length + ') — vide = tous', r.field != null ? String(r.field + 1) : ''); if (x === null) return; f = x === '' || isNaN(parseInt(x, 10)) ? null : Math.max(0, Math.min(S.settings.fields.length - 1, parseInt(x, 10) - 1)); }
    mutate((s) => { const q = (s.refs || []).find((y) => y.id === d.id); if (q) { if (list.length) q.avail = list; else delete q.avail; q.field = f; } });
    UI.toast('Disponibilités enregistrées. Relancez la répartition pour en tenir compte.', 'ok', 4500);
  };
  /* Tableau d'affectation : glisser un arbitre (ou une équipe) sur un match, ou le toucher puis toucher le match */
  let rbMode = 'list', rbSel = null;
  function rbRender() {
    const el = document.getElementById('rbBody'); if (!el) return;
    const team = rbMode === 'teams', key = team ? 'refTeam' : 'ref';
    const load = {}; S.matches.forEach((m) => { if (m[key]) load[m[key]] = (load[m[key]] || 0) + 1; });
    const pool = team ? S.teams.map((t) => ({ id: t.id, name: t.name, sub: '' })) : (S.refs || []).map((r) => ({ id: r.id, name: r.name, sub: (r.avail && r.avail.length ? ' · ' + TP.fmtAvail(r.avail) : '') + (r.field != null ? ' · ' + TP.fieldName(S, r.field) : '') }));
    const chips = pool.map((c) => `<div class="pchip ${rbSel === c.id ? 'sel' : ''}" draggable="true" data-rc="${c.id}">${esc(c.name)}<small>${load[c.id] || 0} match(s)${esc(c.sub)}</small></div>`).join('') || '<small class="mut">' + (team ? 'Aucune équipe.' : 'Aucun arbitre : importez une liste d’abord.') + '</small>';
    const rows = S.matches.filter((m) => !m.bye && m.t != null && m.status === 'scheduled' && m.a !== undefined).sort(TP.sortByTime).slice(0, 300).map((m) => {
      const k = m.refTeam ? 'team' : m.ref ? 'ref' : null, id = m.refTeam || m.ref;
      const cf = k ? TP.refConflicts(S, m, k, id) : [];
      const asg = k ? `<span class="pchip ${cf.length ? 'bad' : ''}" style="width:auto;display:inline-block;cursor:default">${k === 'team' ? '👥 ' : '🎽 '}${esc(TP.refName(S, m))} <button class="btn sm ghost" data-a="rbClear" data-m="${m.id}" aria-label="Retirer">✕</button></span>${cf.length ? ' <small style="color:#f87171">⚠ ' + esc(cf.join(' · ')) + '</small>' : ''}` : '<small class="mut">— déposez ici —</small>';
      return `<div class="rbrow" data-rm="${m.id}" style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;padding:.4rem .5rem;border-top:1px solid var(--line);${k ? '' : 'background:#ffffff08'}"><b>${TP.fmtT(m.t)}</b><span class="mut">${esc(TP.fieldName(S, m.field))}</span><span style="flex:1;min-width:8em">${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</span><span>${asg}</span></div>`;
    }).join('') || '<small class="mut">Aucun match à venir.</small>';
    el.innerHTML = `<div class="row" style="margin-bottom:.5rem"><button class="btn sm ${team ? '' : 'pri'}" data-a="rbMode" data-m="list">🎽 Arbitres</button><button class="btn sm ${team ? 'pri' : ''}" data-a="rbMode" data-m="teams">👥 Équipes</button></div>
      <small class="mut">Glissez un nom sur un match. Sur téléphone : touchez le nom, puis le match. ⚠ signale un conflit (indisponible, autre terrain, déjà pris à la même heure).</small>
      <div class="ptray" style="margin:.5rem 0">${chips}</div><div style="max-height:52vh;overflow:auto">${rows}</div>`;
  }
  A.refBoard = () => { rbSel = null; modal(`<h3>🧩 Affecter les arbitres</h3><div id="rbBody"></div><div class="acts"><button class="btn pri" data-a="closeModal">Terminé</button></div>`); rbRender(); };
  A.rbMode = (d) => { rbMode = d.m === 'teams' ? 'teams' : 'list'; rbSel = null; rbRender(); };
  A.rbClear = (d) => { mutate((s) => { TP.assignRef(s, d.m, 'ref', null); }); rbRender(); };
  function rbPut(cid, mid) {
    if (!cid || !mid) return; let cf = [];
    mutate((s) => { cf = TP.assignRef(s, mid, rbMode === 'teams' ? 'team' : 'ref', cid) || []; });
    rbSel = null; rbRender(); if (cf.length) UI.toast('⚠ ' + cf.join(' · '), 'warn', 4000);
  }
  document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('[data-rc]'); if (c) { e.dataTransfer.setData('text/plain', 'rc:' + c.dataset.rc); e.dataTransfer.effectAllowed = 'move'; } });
  document.addEventListener('dragover', (e) => { if (e.target.closest && e.target.closest('[data-rm]')) e.preventDefault(); });
  document.addEventListener('drop', (e) => { const r = e.target.closest && e.target.closest('[data-rm]'); if (!r) return; const v = e.dataTransfer.getData('text/plain'); if (v.indexOf('rc:') !== 0) return; e.preventDefault(); rbPut(v.slice(3), r.dataset.rm); });
  document.addEventListener('click', (e) => {
    if (!document.getElementById('rbBody') || (e.target.closest && e.target.closest('[data-a]'))) return;
    const c = e.target.closest('[data-rc]'), r = e.target.closest('[data-rm]');
    if (c) { rbSel = rbSel === c.dataset.rc ? null : c.dataset.rc; rbRender(); } else if (r && rbSel) rbPut(rbSel, r.dataset.rm);
  });
  A.fairSched = () => { let n = 0; mutate((s) => { n = TP.reschedule(s); }); UI.toast(n ? 'Planning rééquilibré : ' + n + ' match(s) replanifié(s)' : 'Aucun match à replanifier', n ? 'ok' : 'warn', 4000); };
  A.clearRefs = () => { if (!confirm('Effacer toutes les affectations d’arbitres des matchs à venir ?')) return; mutate((s) => { TP.clearReferees(s, true); }); };
  A.delKey = async (d) => { if (!confirm('Retirer cet accès ?')) return; await fetch(`/api/t/${ID}/keys/${d.k}`, { method: 'DELETE', headers: { 'X-Token': token } }); await loadKeys(); };
  A.showQR = (d) => { const m = modal(`<h3>${esc(d.t || 'QR code')}</h3><div class="qrbox" id="qrM" style="margin:1em auto"></div><p style="word-break:break-all;text-align:center"><small>${esc(d.v)}</small></p><div class="acts"><button class="btn" data-a="copy" data-v="${esc(d.v)}">Copier le lien</button><button class="btn pri" id="mq">Fermer</button></div>`); UI.qr(m.querySelector('#qrM'), d.v, 260); m.querySelector('#mq').onclick = closeModal; };
  function shareExtra() {
    const base = UI.baseUrl(S), L = (p) => `${base}${p}/${ID}`;
    const keyRow = (k) => { const u = `${base}/${k.role === 'admin' ? 'c' : 'a'}/${ID}${k.role === 'admin' ? '#k=' + k.key : '?k=' + k.key}`; return `<div class="row" style="justify-content:space-between;padding:.35em 0;border-top:1px solid var(--line)"><span>${k.role === 'admin' ? '🎛️' : '🎽'} <b>${esc(k.label)}</b>${k.field != null ? ' · ' + esc(TP.fieldName(S, k.field)) : ''} <span class="mut" title="Code de reconnexion">🔑 <b style="letter-spacing:.12em">${esc(k.code || '')}</b></span></span><span class="row"><button class="btn sm" data-a="copy" data-v="${esc(u)}">Lien</button><button class="btn sm" data-a="showQR" data-v="${esc(u)}" data-t="${esc(k.label)}">QR</button><button class="btn sm bad" data-a="delKey" data-k="${k.key}">✕</button></span></div>`; };
    const caps = keysData ? S.teams.map((t) => { const u = `${base}/k/${ID}?team=${t.id}&k=${keysData.captains[t.id]}`; return `<div class="row" style="justify-content:space-between;padding:.3em 0;border-top:1px solid var(--line)"><span>${UI.tm(S, t.id)} <span class="mut" title="Code de reconnexion">🔑 <b style="letter-spacing:.12em">${esc((keysData.captainCodes || {})[t.id] || '')}</b></span></span><span class="row"><button class="btn sm" data-a="copy" data-v="${esc(u)}">Lien</button><button class="btn sm" data-a="showQR" data-v="${esc(u)}" data-t="${esc(t.name)}">QR</button></span></div>`; }).join('') : '<small class="mut">Chargement…</small>';
    const fields = S.settings.fields.map((f, i) => `<div class="row" style="justify-content:space-between;padding:.3em 0;border-top:1px solid var(--line)"><span>📟 ${esc(f)}</span><span class="row"><a class="btn sm" href="/f/${ID}?t=${i + 1}" target="_blank">Ouvrir ↗</a><button class="btn sm" data-a="copy" data-v="${esc(L('/f') + '?t=' + (i + 1))}">Lien</button></span></div>`).join('');
    const refLoad = {}; S.matches.forEach((m) => { if (m.ref) refLoad[m.ref] = (refLoad[m.ref] || 0) + 1; });
    const teamLoad = {}; S.matches.forEach((m) => { if (m.refTeam) teamLoad[m.refTeam] = (teamLoad[m.refTeam] || 0) + 1; });
    const tl = S.teams.map((t) => teamLoad[t.id] || 0), teamLoadLine = Object.keys(teamLoad).length ? `<small class="mut">👥 Rotation des équipes : chacune arbitre de ${Math.min(...tl)} à ${Math.max(...tl)} match(s), jamais le sien ni pendant qu’elle joue.</small>` : '';
    const assigned = S.matches.filter((m) => m.ref || m.refTeam).length, todoN = S.matches.filter((m) => !m.bye && m.t != null && m.status === 'scheduled').length;
    const pinCard = !isOwner ? '' : `<div class="card"><h3>🔑 Reconnexion rapide</h3><p class="mut">Quelqu'un est déconnecté (nouveau téléphone, lien perdu) ? Il ouvre la page d’accueil ou le bouton « Me reconnecter » de la page du tournoi et saisit son code. Chaque arbitre, co-animateur et capitaine a le sien (ci-dessous, et sur les fiches imprimées).</p>
        <div class="row" style="justify-content:space-between;align-items:center"><span>🎛️ <b>Votre code animateur</b><br><small class="mut">À garder pour vous : il donne le contrôle complet.</small></span><span style="font-size:1.5rem;font-weight:800;letter-spacing:.18em;font-family:var(--fh)">${keysData && keysData.pin ? esc(keysData.pin.slice(0, 4) + '-' + keysData.pin.slice(4)) : '…'}</span></div></div>`;
    const refCard = `<div class="card"><h3>📋 Affectation des arbitres</h3><p class="mut">Importez la liste de vos arbitres (un accès personnel est créé pour chacun), puis laissez l’application répartir les matchs équitablement, sans chevauchement. Ou faites arbitrer les équipes entre elles.</p>
        ${(S.refs || []).map((r) => `<div class="row" style="justify-content:space-between;padding:.25em 0;border-top:1px solid var(--line)"><span>🎽 <b>${esc(r.name)}</b>${r.field != null ? ' · ' + esc(TP.fieldName(S, r.field)) : ''}${r.avail && r.avail.length ? ' · 🕒 ' + esc(TP.fmtAvail(r.avail)) : ''}</span><span class="row"><small class="mut">${refLoad[r.id] || 0} match(s)</small><button class="btn sm ghost" data-a="editRef" data-id="${r.id}" aria-label="Disponibilités">🕒</button><button class="btn sm ghost" data-a="delRef" data-id="${r.id}" aria-label="Retirer">✕</button></span></div>`).join('') || '<small class="mut">Aucun arbitre dans la liste.</small>'}
        <div class="col" style="margin-top:.7em"><button class="btn" data-a="importRefs">📥 Importer une liste d’arbitres</button>
        <button class="btn pri" data-a="assignRefs" data-m="list" ${(S.refs || []).length && todoN ? '' : 'disabled'}>⚙ Répartir les matchs entre les arbitres</button>
        <button class="btn" data-a="assignRefs" data-m="teams" ${S.teams.length > 2 && todoN ? '' : 'disabled'}>👥 Les équipes s’arbitrent entre elles</button>
        <button class="btn" data-a="refBoard" ${todoN ? '' : 'disabled'}>🧩 Affecter par glisser-déposer</button>
        ${teamLoadLine}<button class="btn ghost" data-a="clearRefs" ${assigned ? '' : 'disabled'}>↺ Effacer les affectations (${assigned})</button>
        <small class="mut">Chaque arbitre voit ses matchs en premier sur son téléphone. Le nom de l’arbitre apparaît sur les cartes de match et les feuilles de match. Relancez la répartition après un changement de planning.</small></div></div>`;
    return `<div class="grid g2" style="margin-top:1em">
      ${pinCard}
      ${refCard}
      <div class="card"><h3>🎽 Arbitres & co‑animateurs</h3><p class="mut">Un arbitre n’entre que les buts, cartons et le chrono (de son terrain). Un co‑animateur a accès à tout, sauf à ces clés et à la suppression.</p>${keysData ? (keysData.keys.map(keyRow).join('') || '<small class="mut">Aucun accès créé.</small>') : '<small class="mut">Chargement…</small>'}<div class="row" style="margin-top:.7em"><button class="btn" data-a="addKey" data-role="ref">+ Arbitre</button><button class="btn" data-a="addKey" data-role="admin">+ Co‑animateur</button></div></div>
      <div class="card"><h3>📝 Inscriptions en ligne</h3><p class="mut">${S.settings.regOpen ? '✅ Ouvertes' : '🔒 Fermées (activez-les dans Paramètres → Inscriptions)'}</p><p style="word-break:break-all"><b>${esc(L('/i'))}</b></p><div class="row"><button class="btn" data-a="copy" data-v="${esc(L('/i'))}">Copier</button><button class="btn" data-a="showQR" data-v="${esc(L('/i'))}" data-t="Inscriptions">QR code</button></div></div>
      <div class="card"><h3>👥 Capitaines <small class="mut">saisie du score</small></h3>${S.teams.length ? caps : '<small class="mut">Aucune équipe.</small>'}</div>
      <div class="card"><h3>📟 Tableaux d’affichage des terrains</h3><p class="mut">Un écran par terrain : score et chrono du match en cours.</p>${fields}
        <hr style="border:0;border-top:1px solid var(--line);margin:1em 0"><h3>🖨️ Diplômes & affiches</h3><div class="row" style="flex-wrap:wrap"><a class="btn" href="/p/${ID}?m=access#k=${token}" target="_blank">🔑 QR arbitres &amp; co‑animateurs</a> <a class="btn" href="/p/${ID}?m=diplomas" target="_blank">Diplômes</a><a class="btn" href="/p/${ID}?m=podium" target="_blank">Affiche podium</a><a class="btn" href="/p/${ID}?m=qr" target="_blank">Affiche QR</a><a class="btn" href="/p/${ID}?m=sheets" target="_blank">📋 Feuilles de match</a><a class="btn" href="/p/${ID}?m=history" target="_blank">📜 Palmarès (PDF / image)</a></div></div></div>`;
  }
  function mountShareQR() { /* QR de la carte spectateurs déjà géré dans render() */ }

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
    const slot = (S.settings.matchMin || 15) + (S.settings.breakMin || 0);
    const times = new Set(ms.filter((m) => m.t != null).map((m) => m.t));
    let lo = Math.min(...times, 1e9), hi = Math.max(...times, -1);
    if (hi < 0) { lo = 540; hi = 540 + slot * 3; }
    for (let t = lo; t <= hi + slot * 2; t += slot) times.add(t);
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
