/* Tournoi Pro — écran de contrôle (animateur) — partie 1/6 : Socle : utilitaires, état et synchronisation, en-tête, champs de formulaire.
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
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
      const r = await fetch('/api/t/' + ID, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json', 'X-Token': token, 'X-Client': CID }, net && net.rev ? { 'X-Base-Rev': String(net.rev) } : {}), body });
      if (r.status === 403 || r.status === 401) return fatal('Clé de contrôle refusée', 'Ouvrez le lien de contrôle complet (avec la clé) fourni à la création du tournoi.');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      try { const d = await r.clone().json(); if (d && d.merged && d.conflicts) UI.toast(`Un autre animateur a modifié ${d.conflicts > 1 ? 'les mêmes données' : 'la même donnée'} au même moment : votre version a été gardée.`, 'warn', 6000); } catch (e) { /* */ }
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
    level(s, v, c) { const t = s.teams[+c.path.split('.')[1]]; if (t && !TP.setLevel(s, t, v)) UI.toast(`Niveau « ${t.level} » gardé, mais je ne sais pas où le classer : ajoutez-le dans « Ordre des niveaux » pour qu’il compte dans le tirage`, 'warn', 7000); },
    levels(s) { s.teams.forEach((t) => { if (t.level) t.seed = TP.levelRank(s, t.level); }); },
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
