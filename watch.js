/* Tournoi Pro — suivi spectateurs (mobile) */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = TP.esc;
  const ID = location.pathname.split('/')[2];
  let S = null, net = null, tab = sessionStorage.getItem('tp_wtab') || 'home';
  let follow = []; try { follow = JSON.parse(localStorage.getItem('tp_follow_' + ID) || '[]'); } catch (e) { /* */ }
  let seenEvent = null, open = null, soc = { board: [], mvp: {}, wall: [] }, myPred = { name: '', picks: {} }, installEv = null;
  let CIDV = ''; try { CIDV = localStorage.getItem('tp_cid') || ''; if (!CIDV) { CIDV = 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('tp_cid', CIDV); } } catch (e) { CIDV = 'v' + Math.random().toString(36).slice(2) + 'xxxx'; }
  let votedMap = {}; try { votedMap = JSON.parse(localStorage.getItem('tp_vote_' + ID) || '{}'); } catch (e) { /* */ }
  const api = (p, body) => fetch(`/api/t/${ID}/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));
  const now = () => (net ? net.now() : Date.now());
  const saveFollow = () => { try { localStorage.setItem('tp_follow_' + ID, JSON.stringify(follow)); } catch (e) { /* */ } };

  function tabs() {
    const p = S.public, t = [['home', '🏠 Accueil']];
    if (S.phase !== 'setup') {
      t.push(['live', '🔴 Direct'], ['table', '📊 Classements']);
      if (p.showSchedule) t.push(['sched', '📅 Planning']);
      if (S.ties.length && p.showBracket) t.push(['bracket', '🏆 Tableau']);
      if (S.settings.trackScorers && p.showScorers) t.push(['scorers', '⚽ Buteurs']);
    }
    if (p.predictions && !S.meta.closed) t.push(['pred', '🔮 Pronos']);
    if (p.mvp && S.phase !== 'setup' && !S.meta.closed) t.push(['mvp', '⭐ Joueur du match']);
    if (p.photos && !S.meta.closed) t.push(['photos', '📸 Photos']);
    if (p.showMenu && (((S.menu || {}).items || []).length || TP.safeLogo((S.menu || {}).image))) t.push(['menu', '🍔 Buvette']);
    if (p.showStats && S.phase !== 'setup') t.push(['stats', '📈 Stats']);
    if (p.showStats && (S.history || []).length) t.push(['hist', '📜 Palmarès']);
    if (p.allowFollow && !S.meta.closed) t.splice(1, 0, ['mine', '⭐ Mon équipe']);
    t.push(['teams', '👥 Équipes'], ['info', 'ℹ️ Infos']);
    return t;
  }
  const sect = (h, b) => `<h2>${h}</h2>${b}`;
  const mcs = (l) => l.map((m) => UI.mc(S, m, { now: now(), follow })).join('') || '<div class="empty">Rien pour le moment.</div>';

  function home() {
    const lives = TP.liveMatches(S), c = TP.champion(S);
    let h = '';
    if (S.phase === 'setup') return `<div class="card"><h3>Le tournoi n’a pas encore commencé</h3><p class="mut">${S.teams.length} équipe(s) inscrite(s). Cette page se mettra à jour toute seule.</p></div>`;
    if (c) h += `<div class="card" style="text-align:center"><div style="font-size:3rem">🏆</div><h3>Champion : ${esc(TP.tname(S, c))}</h3></div>`;
    h += '<div class="mut" data-eta hidden style="text-align:center;font-weight:600"></div>';
    h += sect('🔴 En direct', lives.length ? mcs(lives) : '<div class="empty">Aucun match en cours.</div>');
    const mine = follow.length ? TP.upcoming(S, 99).filter((m) => follow.includes(m.a) || follow.includes(m.b)).slice(0, 3) : [];
    if (mine.length) h += sect('⭐ Mes équipes', mcs(mine));
    h += sect('⏭ À suivre', mcs(TP.upcoming(S, 4)));
    h += sect('✅ Derniers résultats', mcs(TP.recent(S, 4)));
    h += feedHtml();
    return h;
  }
  function liveTab() {
    const l = TP.liveMatches(S);
    const nf = (S.settings.fields || []).length;
    let live = mcs(l);
    if (nf > 1 && l.length) live = [...new Set(l.map((m) => m.field == null ? -1 : m.field))].sort((a, b) => a - b).map((f) => `<h3 style="margin:.6em 0 .3em">📍 ${esc(f < 0 ? 'Terrain' : TP.fieldName(S, f))}</h3>` + mcs(l.filter((m) => (m.field == null ? -1 : m.field) === f))).join('');
    return sect('En direct', live) + sect('À suivre', mcs(TP.upcoming(S, 5)));
  }
  function table() {
    return `<div class="cols" style="display:flex;flex-direction:column;gap:.8rem">${UI.allStandings(S, { follow })}</div>`;
  }
  function sched() {
    const all = S.matches.filter((m) => !m.bye && m.a !== undefined);
    const f = follow.length ? all.filter((m) => follow.includes(m.a) || follow.includes(m.b)) : all;
    const l = f.sort(TP.sortByTime);
    return (follow.length ? '<div class="mut">Filtré sur vos équipes suivies (onglet Équipes pour changer)</div>' : '') + mcs(l);
  }
  function teamsTab() {
    let h = S.public.allowFollow ? sect('Suivre mon équipe', `<div class="follow">${S.teams.map((t) => `<button class="${follow.includes(t.id) ? 'on' : ''}" data-f="${t.id}">${follow.includes(t.id) ? '⭐' : '☆'} ${esc(t.name)}</button>`).join('')}</div><small class="mut">Vous recevrez une notification dans cette page quand elles marquent ou jouent.</small>`) : '';
    h += sect('Équipes', `<div class="card">${S.teams.map((t) => `<div style="padding:.35rem 0">${UI.tm(S, t.id)}</div>`).join('') || '<span class="mut">Aucune équipe</span>'}</div>`);
    return h;
  }
  function infoTab() {
    const base = UI.baseUrl(S), x = S.settings;
    return `<div class="card"><h3>${esc(S.meta.name)}</h3><div class="mut">${esc([S.meta.subtitle, S.meta.location, x.date, S.meta.organizer].filter(Boolean).join(' · '))}</div></div>
      ${S.public.info ? `<div class="card info">${esc(S.public.info)}</div>` : ''}
      <div class="card"><h3>Règlement du tournoi</h3><div class="info" style="font-size:.92rem">${esc(TP.rulesText(S))}</div></div>
      <div class="card" style="text-align:center"><h3>📲 Installer l’appli</h3><p class="mut">Ajoutez le suivi à l’écran d’accueil de votre téléphone.</p><button class="btn pri" data-install="1">Installer</button></div>
      <div class="card" style="text-align:center"><h3>Partager</h3><div class="qrbox" id="wq" style="display:inline-block;margin:.6rem 0"></div><div><button class="btn" data-share="1">Partager le lien</button> <a class="btn ghost" href="/r/${ID}" target="_blank">Version imprimable</a></div></div>`;
  }


  /* ---------- Mon équipe, commentaires, alertes ---------- */
  function mine() {
    const chooser = `<div class="card"><h3>⭐ Équipes suivies</h3><small class="mut">Touchez pour suivre ou ne plus suivre. Vous pouvez en choisir plusieurs.</small><div class="follow" style="margin-top:.5rem">${S.teams.map((t) => `<button class="${follow.includes(t.id) ? 'on' : ''}" data-f="${t.id}">${follow.includes(t.id) ? '⭐' : '☆'} ${esc(t.name)}</button>`).join('')}</div>${follow.length ? '<div style="margin-top:.6rem"><button class="btn sm ghost" data-unfollowall="1">✕ Ne plus rien suivre</button></div>' : ''}</div>`;
    if (!follow.length) return chooser;
    let h = chooser;
    follow.forEach((id) => {
      const t = TP.team(S, id); if (!t) return;
      const ms = S.matches.filter((m) => !m.bye && m.a && m.b && (m.a === id || m.b === id)).sort(TP.sortByTime);
      const nx = ms.find((m) => m.status !== 'done');
      const fieldName = (m) => (S.settings.fields.length > 1 && m.field != null ? ' · 📍 ' + esc(TP.fieldName(S, m.field)) : '');
      h += `<div class="card"><h3 style="display:flex;justify-content:space-between;gap:.5rem">${UI.tm(S, id)}<button class="btn sm ghost" data-f="${id}">Ne plus suivre</button></h3>${nx ? `<div style="margin:.4rem 0"><b>${nx.status === 'live' ? '🔴 En cours' : '⏭ Prochain match'}</b> : ${esc(TP.fmtT(nx.t))}${fieldName(nx)}<br>${esc(TP.sideName(S, nx, 'a'))} – ${esc(TP.sideName(S, nx, 'b'))}</div>` : '<div class="mut">Plus de match à jouer pour le moment.</div>'}</div>`;
      const ra = S.matches.filter((m) => m.refTeam === id && m.status !== 'done').sort(TP.sortByTime);
      if (ra.length) h += `<div class="card" style="border-color:#fbbf24"><h3>🎽 ${esc(t.name)} arbitre</h3>${ra.map((m) => `<div style="padding:.25rem 0"><b>${esc(TP.fmtT(m.t))}</b> · ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}${fieldName(m)}</div>`).join('')}</div>`;
      h += sect('Ses matchs', mcs(ms));
      const opp = [...new Set(ms.map((m) => (m.a === id ? m.b : m.a)))].filter(Boolean);
      if (opp.length) h += `<div class="card"><h3>Adversaires</h3>${opp.map((o) => `<div style="padding:.2rem 0">${UI.tm(S, o)}</div>`).join('')}</div>`;
    });
    if (S.phase !== 'setup') h += sect('Classements', `<div style="display:flex;flex-direction:column;gap:.8rem">${UI.allStandings(S, { follow })}</div>`);
    h += `<div class="card" style="text-align:center"><h3>🔔 Alertes sur le téléphone</h3><p class="mut">Recevez une notification quand votre équipe marque, même écran verrouillé.</p><button class="btn pri" data-pushon="1">Activer les alertes</button><div id="pushst" class="mut" style="margin-top:.4rem"></div></div>`;
    return h;
  }
  const feedHtml = () => ((S.feed || []).length ? sect('💬 En direct de la salle', (S.feed || []).slice(0, 6).map((f) => `<div class="card" style="padding:.6rem .8rem">${esc(f.text)} <small class="mut">${new Date(f.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small></div>`).join('')) : '');
  const b64u = (b) => Uint8Array.from(atob((b + '='.repeat((4 - b.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  // Après le choix d'équipes : demande l'autorisation puis abonne ce téléphone aux alertes (reçues écran éteint)
  async function alertsOn() {
    if (!follow.length || !window.Notification || !('PushManager' in window)) return pushSync(false);
    if (Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { /* */ } }
    if (Notification.permission === 'granted') return pushSync(true);
    pushSync(false);
  }
  async function pushSync(ask) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) { if (ask) UI.toast('Alertes non prises en charge par ce navigateur (sur iPhone : installez d’abord l’appli sur l’écran d’accueil).', 'warn', 7000); return; }
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        if (!ask) return;
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission !== 'granted') return UI.toast('Notifications refusées', 'warn');
        const k = (await (await fetch('/api/push/key')).json()).key;
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k) });
      }
      const r = await api('push', { sub: sub.toJSON(), teams: follow });
      const st = $('#pushst'); if (st) st.textContent = r.ok ? '✔ Alertes activées pour ' + follow.length + ' équipe(s)' : 'Erreur';
      if (ask && r.ok) UI.toast('Alertes activées 🔔', 'ok');
    } catch (e) { if (ask) UI.toast('Impossible d’activer les alertes', 'bad'); }
  }

  /* ---------- pronostics, vote, photos, buvette ---------- */
  function pred() {
    const open = S.matches.filter((m) => !m.bye && m.a && m.b && m.status === 'scheduled').sort(TP.sortByTime).slice(0, 12);
    const x = S.settings;
    let h = `<div class="card"><h3>🔮 Faites vos pronostics</h3><p class="mut">Devinez le score avant le coup d’envoi : ${x.predExact} pts pour le score exact, ${x.predOutcome} pt pour le bon résultat.</p>
      <div class="fld"><label>Votre pseudo</label><input type="text" id="pn" maxlength="20" value="${esc(myPred.name)}" placeholder="Ex : Lucas"></div></div>`;
    h += open.map((m) => { const p = myPred.picks[m.id] || ['', '']; return `<div class="card" data-pm="${m.id}"><div class="mut">${esc(TP.fmtT(m.t))} · ${esc(TP.matchLabel(S, m))}</div><div style="display:grid;grid-template-columns:1fr 3.5em auto 3.5em 1fr;gap:.4rem;align-items:center;text-align:center"><b>${esc(TP.sideName(S, m, 'a'))}</b><input type="number" inputmode="numeric" min="0" max="99" data-pk="a" value="${p[0]}"><span>–</span><input type="number" inputmode="numeric" min="0" max="99" data-pk="b" value="${p[1]}"><b>${esc(TP.sideName(S, m, 'b'))}</b></div></div>`; }).join('') || '<div class="empty">Plus de match à pronostiquer pour l’instant.</div>';
    if (open.length) h += '<button class="btn pri lg block" data-predsave="1">Enregistrer mes pronostics</button>';
    const mine = Object.entries(myPred.picks).map(([mid, pk]) => { const m = TP.match(S, mid); const v = m && TP.predPoints(S, m, pk); return v == null ? '' : `<div class="card" style="display:flex;justify-content:space-between"><span>${esc(TP.sideName(S, m, 'a'))} ${TP.effScore(m, S).join('–')} ${esc(TP.sideName(S, m, 'b'))} <small class="mut">(vous : ${pk[0]}–${pk[1]})</small></span><b>${v > 0 ? '+' + v : '0'}</b></div>`; }).join('');
    if (mine) h += `<h2>Mes points</h2>${mine}`;
    h += `<h2>🏅 Classement</h2><div class="card">${soc.board.length ? `<table class="st"><thead><tr><th>#</th><th class="tn">Pseudo</th><th>Pts</th></tr></thead><tbody>${soc.board.slice(0, 20).map((r, i) => `<tr ${r.cid === CIDV ? 'style="background:var(--panel2)"' : ''}><td class="pos">${i + 1}</td><td class="tn">${esc(r.name)}</td><td class="pts">${r.pts}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Personne n’a encore de points.</div>'}</div>`;
    return h;
  }
  function mvp() {
    const ms = S.matches.filter((m) => !m.bye && m.a && m.b && (m.status === 'live' || m.status === 'done')).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0)).slice(0, 8);
    if (!ms.length) return '<div class="empty"><b>⭐</b>Le vote ouvre dès le début d’un match.</div>';
    return ms.map((m) => {
      const r = soc.mvp[m.id], voted = votedMap[m.id];
      const pl = [...(TP.team(S, m.a).players || []), ...(TP.team(S, m.b).players || [])];
      if (!pl.length) return '';
      return `<div class="card"><div class="mut">${esc(TP.sideName(S, m, 'a'))} ${TP.effScore(m, S).join('–')} ${esc(TP.sideName(S, m, 'b'))}</div><h3>Votre joueur du match</h3>
        ${voted ? `<div class="mut">Merci pour votre vote ✔ (vous pouvez le changer)</div>` : ''}<div class="follow" style="margin:.5rem 0">${[['a', m.a], ['b', m.b]].map(([, id]) => (TP.team(S, id).players || []).map((p) => `<button class="${voted === p.id ? 'on' : ''}" data-vote="${p.id}" data-vm="${m.id}">${p.num != null ? '#' + p.num + ' ' : ''}${esc(p.name)}</button>`).join('')).join('')}</div>
        ${r ? `<small class="mut">En tête : <b>${esc(r.list[0].name)}</b> (${r.list[0].n}/${r.total})</small>` : ''}</div>`;
    }).join('') || '<div class="empty">Aucune liste de joueurs.</div>';
  }
  function photos() {
    return `<div class="card"><h3>📸 Mur de photos</h3><p class="mut">Envoyez vos meilleures photos : après validation par l’organisateur, elles défilent sur l’écran géant.</p>
      <div class="fld"><label>Votre prénom</label><input type="text" id="phn" maxlength="20"></div><div class="fld"><label>Légende (facultatif)</label><input type="text" id="phc" maxlength="80"></div>
      <label class="btn pri block" style="cursor:pointer">📷 Choisir / prendre une photo<input type="file" id="phf" accept="image/*" hidden></label><div id="phs" style="margin-top:.6rem"></div></div>
      ${(soc.wall || []).length ? `<h2>Déjà sur le mur</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">${soc.wall.map((w) => `<img src="/api/t/${ID}/photo/${w.id}" style="width:100%;border-radius:10px;aspect-ratio:1;object-fit:cover" alt="">`).join('')}</div>` : ''}`;
  }
  function menu() {
    const mn = S.menu || {};
    const mi = TP.safeLogo(mn.image);
    return `<div class="card"><h3>🍔 Buvette</h3>${mi ? `<img src="${esc(mi)}" alt="" style="width:100%;border-radius:12px;margin:.4rem 0">` : ''}${mn.hours ? `<div class="mut">${esc(mn.hours)}</div>` : ''}${mn.note ? `<div style="margin:.4rem 0;color:var(--acc2);font-weight:700">${esc(mn.note)}</div>` : ''}${(mn.items || []).map((l) => { const [n, p] = String(l).split('|').map((x) => x.trim()); return `<div style="display:flex;justify-content:space-between;padding:.35rem 0;border-top:1px solid var(--line)"><span>${esc(n)}</span><b>${esc(p || '')}</b></div>`; }).join('')}</div>`;
  }
  const stats = () => sect('Statistiques', UI.statsHtml(S));
  const hist = () => sect('Palmarès', `<div class="card">${UI.historyHtml(S)}</div>`);
  async function loadSocial() { try { const r = await fetch(`/api/t/${ID}/social`, { cache: 'no-store' }); if (r.ok) { soc = await r.json(); if (['pred', 'mvp', 'photos'].includes(tab) && !document.activeElement.matches('input')) render(); } } catch (e) { /* */ } }
  async function loadMine() { try { const r = await fetch(`/api/t/${ID}/pred?cid=${encodeURIComponent(CIDV)}`); if (r.ok) myPred = await r.json(); } catch (e) { /* */ } }
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); let q = 0.8, d = c.toDataURL('image/jpeg', q); while (d.length > 380000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); } res(d); };
      img.onerror = () => rej(new Error('image')); img.src = u;
    });
  }
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'phf' || !e.target.files[0]) return;
    const st = $('#phs'); st.textContent = 'Envoi…';
    try {
      const img = await shrink(e.target.files[0]);
      const r = await api('photo', { img, name: $('#phn').value, caption: $('#phc').value });
      st.innerHTML = r.ok ? '<div class="msg ok">✔ Photo envoyée ! Elle apparaîtra après validation.</div>' : `<div class="msg err">${esc(r.j.error || 'Erreur')}</div>`;
    } catch (er) { st.innerHTML = '<div class="msg err">Image illisible.</div>'; }
  });
  document.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-vote]');
    if (v) { const r = await api('vote', { cid: CIDV, match: v.dataset.vm, pid: v.dataset.vote }); if (r.ok) { votedMap[v.dataset.vm] = v.dataset.vote; try { localStorage.setItem('tp_vote_' + ID, JSON.stringify(votedMap)); } catch (x) { /* */ } UI.toast('Vote enregistré ⭐', 'ok'); loadSocial(); render(); } else UI.toast(r.j.error || 'Erreur', 'bad'); return; }
    if (e.target.closest('[data-predsave]')) {
      const name = $('#pn').value.trim(); if (name.length < 2) return UI.toast('Choisissez un pseudo', 'warn');
      const picks = {}; document.querySelectorAll('[data-pm]').forEach((c) => { const a = c.querySelector('[data-pk=a]').value, b = c.querySelector('[data-pk=b]').value; if (a !== '' && b !== '') picks[c.dataset.pm] = [a, b]; });
      const r = await api('pred', { cid: CIDV, name, picks });
      if (r.ok) { myPred = { name, picks: Object.assign({}, myPred.picks, r.j.picks) }; UI.toast(`${r.j.saved} pronostic(s) enregistré(s) ✔`, 'ok'); loadSocial(); } else UI.toast(r.j.error || 'Erreur', 'bad');
    }
    if (e.target.closest('[data-unfollowall]')) { follow = []; saveFollow(); pushSync(false); return render(); }
    if (e.target.closest('[data-pushon]')) return pushSync(true);
    if (e.target.closest('[data-install]')) { if (installEv) { installEv.prompt(); installEv = null; } else alert('Sur iPhone : touchez le bouton Partager puis « Sur l’écran d’accueil ». Sur Android : menu ⋮ puis « Installer l’application ».'); }
  });
  document.addEventListener('input', (e) => { const i = e.target; if (i.dataset && i.dataset.pk) { const c = i.closest('[data-pm]'), a = c.querySelector('[data-pk=a]').value, b = c.querySelector('[data-pk=b]').value; myPred.picks[c.dataset.pm] = [a, b]; } if (i.id === 'pn') myPred.name = i.value; });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; if (S) render(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  { const l = document.createElement('link'); l.rel = 'manifest'; l.href = `/manifest/${ID}.webmanifest`; document.head.appendChild(l); }
  const V = { mine, pred, mvp, photos, menu, stats, hist, home, live: liveTab, table, sched, bracket: () => UI.bracket(S, { follow }), scorers: () => sect('Meilleurs marqueurs', `<div class="card">${UI.scorers(S, 20)}</div>`), teams: teamsTab, info: infoTab };

  /* ---- première visite : choisir son équipe favorite ---- */
  function welcome() {
    let dis = false; try { dis = !!localStorage.getItem('tp_welcome_' + ID); } catch (e) { dis = true; }
    const old = document.getElementById('wel');
    if (dis || follow.length && !old || !S.public.allowFollow || S.teams.length < 2 || S.phase === 'setup') { if (old && (dis || S.phase === 'setup')) old.remove(); return; }
    if (old) { old.querySelectorAll('[data-w]').forEach((b) => { const on = follow.includes(b.dataset.w); b.className = on ? 'on' : ''; b.textContent = (on ? '⭐ ' : '☆ ') + TP.tname(S, b.dataset.w); }); return; }
    const d = document.createElement('div'); d.id = 'wel';
    d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#000c;display:flex;align-items:flex-end;justify-content:center;padding:0';
    d.innerHTML = `<div style="background:var(--panel,#111827);color:var(--tx,#fff);width:100%;max-width:560px;max-height:85vh;overflow:auto;border-radius:18px 18px 0 0;padding:1.2rem"><h2 style="margin:0 0 .3em">⭐ Quelle est votre équipe ?</h2><p class="mut" style="margin:0 0 .8em">Choisissez une ou plusieurs équipes : vous serez prévenu de leurs buts, de leurs matchs et quand c’est bientôt à elles de jouer — même écran éteint (acceptez les notifications).</p><div class="follow">${S.teams.map((t) => `<button data-w="${t.id}">☆ ${esc(t.name)}</button>`).join('')}</div><div class="row" style="margin-top:1em;gap:.5rem"><button class="btn pri" id="welOk" style="flex:1">Valider 🔔</button><button class="btn" id="welNo">Plus tard</button></div></div>`;
    document.body.appendChild(d);
  }
  const closeWel = () => { try { localStorage.setItem('tp_welcome_' + ID, '1'); } catch (e) { /* */ } const o = document.getElementById('wel'); if (o) o.remove(); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-w]');
    if (b) { const id = b.dataset.w; follow = follow.includes(id) ? follow.filter((x) => x !== id) : follow.concat(id); saveFollow(); return welcome(); }
    if (e.target.id === 'welOk') { alertsOn(); closeWel(); render(); }
    if (e.target.id === 'welNo') closeWel();
  });
  setInterval(() => { if (S && S.settings.callUpOn && $('#main') && !$('#main').hidden) render(); }, 15000);
  function render() {
    if (!S) return;
    welcome();
    UI.setAccent(S);
    document.body.dataset.theme = S.public.theme || S.display.theme || 'night';
    document.title = S.meta.name + ' — en direct';
    const lsel = document.getElementById('langsel');
    $('#hd').innerHTML = `<div class="lg">${esc(S.meta.logo)}</div><div><h1>${esc(S.meta.name)}</h1><small>${esc([S.meta.subtitle, S.meta.location].filter(Boolean).join(' · ') || TP.STAGE_LABEL[TP.stage(S)])}</small></div><div class="sp"></div><span class="st-dot ${net && net.ok === false ? 'off' : ''}" title="connexion"></span>`;
    if (lsel) $('#hd').appendChild(lsel);
    const T = tabs(); if (!T.some((t) => t[0] === tab)) tab = 'home';
    $('#nav').innerHTML = T.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('');
    { const on = $('#nav .on'); if (on && on.scrollIntoView) { const n = $('#nav'); n.scrollLeft = Math.max(0, on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2); } }
    $('#ann').innerHTML = UI.activeAnnouncements(S, now()).map((a) => `<div class="ann ${a.level}">📣 ${esc(a.text)}</div>`).join('');
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ['pred', 'photos'].includes(tab) && $('#main').contains(ae)) return;
    const y = scrollY;
    $('#main').innerHTML = (S.meta.closed ? `<div class="callb" style="background:#475569;animation:none">🏁 <b>Tournoi clôturé</b> — merci à tous ! Les résultats finaux restent consultables ci-dessous.</div>` : '') + (S.phase !== 'setup' && !S.meta.closed ? UI.callBanner(S, now(), null, follow) : '') + (S.public.showSponsors !== false && (S.display.sponsors || []).length ? `<div style="margin-bottom:.7rem">${UI.spBand(S.display.sponsors, S.display.sponsorBandSec)}</div>` : '') + V[tab]();
    scrollTo(0, y);
    if (tab === 'info') { const e = $('#wq'); if (e) UI.qr(e, `${UI.baseUrl(S)}/w/${ID}`, 180); }
  }

  /* notifications pour les équipes suivies */
  function notify(ev) {
    if (!ev || ev.id === seenEvent) return;
    const first = seenEvent === null; seenEvent = ev.id;
    if (first || now() - ev.ts > 20000 || !follow.length) return;
    const m = TP.match(S, ev.matchId); if (!m) return;
    if (!(follow.includes(m.a) || follow.includes(m.b))) return;
    const txt = `${ev.title} — ${ev.sub || ''}`;
    UI.toast('⭐ ' + txt, 'ok', 6000);
    try { navigator.vibrate && navigator.vibrate([200, 80, 200]); } catch (e) { /* */ }
    if (window.Notification && Notification.permission === 'granted' && document.hidden) new Notification(S.meta.name, { body: txt });
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; sessionStorage.setItem('tp_wtab', tab); scrollTo(0, 0); return render(); }
    const f = e.target.closest('[data-f]');
    if (f) {
      const id = f.dataset.f; follow = follow.includes(id) ? follow.filter((x) => x !== id) : follow.concat(id); saveFollow();
      alertsOn();
      return render();
    }
    if (e.target.closest('[data-share]')) {
      const u = `${UI.baseUrl(S)}/w/${ID}`;
      if (navigator.share) navigator.share({ title: S.meta.name, url: u }).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => UI.toast('Lien copié', 'ok'));
    }
  });

  net = UI.connect({
    id: ID, role: 'watch',
    onState: (st) => { const first = !S; S = st; if (first) { $('#boot').remove(); $('#hd').hidden = false; $('#nav').hidden = false; $('#main').hidden = false; } render(); notify(S.event); },
    onSocial: () => loadSocial(),
    onStatus: (s) => { const d = document.querySelector('.st-dot'); if (d) d.classList.toggle('off', s === 'off'); },
    onGone: () => { document.body.innerHTML = '<div class="empty" style="padding-top:25vh"><b>🛑</b>Ce tournoi n’existe pas ou a été supprimé.<br><br><a class="btn" href="/">Accueil</a></div>'; },
  });
  loadSocial(); loadMine();
  { const rl = document.getElementById('relog'); if (rl) rl.onclick = () => UI.loginOverlay(ID); }
  setInterval(() => { if (S) UI.tick(document, S, now()); }, 1000);
  setInterval(() => { if (S && UI.activeAnnouncements(S, now()).length !== document.querySelectorAll('#ann .ann').length) render(); }, 10000);
})();
