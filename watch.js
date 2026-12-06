/* Tournoi Pro — suivi spectateurs (mobile) */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = TP.esc;
  const ID = location.pathname.split('/')[2];
  let S = null, net = null, tab = sessionStorage.getItem('tp_wtab') || 'home';
  let follow = []; try { follow = JSON.parse(localStorage.getItem('tp_follow_' + ID) || '[]'); } catch (e) { /* */ }
  let seenEvent = null, open = null;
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
    h += sect('🔴 En direct', lives.length ? mcs(lives) : '<div class="empty">Aucun match en cours.</div>');
    const mine = follow.length ? TP.upcoming(S, 99).filter((m) => follow.includes(m.a) || follow.includes(m.b)).slice(0, 3) : [];
    if (mine.length) h += sect('⭐ Mes équipes', mcs(mine));
    h += sect('⏭ À suivre', mcs(TP.upcoming(S, 4)));
    h += sect('✅ Derniers résultats', mcs(TP.recent(S, 4)));
    return h;
  }
  function liveTab() {
    const l = TP.liveMatches(S);
    return sect('En direct', mcs(l)) + sect('À suivre', mcs(TP.upcoming(S, 5)));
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
      <div class="card" style="text-align:center"><h3>Partager</h3><div class="qrbox" id="wq" style="display:inline-block;margin:.6rem 0"></div><div><button class="btn" data-share="1">Partager le lien</button> <a class="btn ghost" href="/r/${ID}" target="_blank">Version imprimable</a></div></div>`;
  }
  const V = { home, live: liveTab, table, sched, bracket: () => UI.bracket(S, { follow }), scorers: () => sect('Meilleurs marqueurs', `<div class="card">${UI.scorers(S, 20)}</div>`), teams: teamsTab, info: infoTab };

  function render() {
    if (!S) return;
    UI.setAccent(S);
    document.title = S.meta.name + ' — en direct';
    $('#hd').innerHTML = `<div class="lg">${esc(S.meta.logo)}</div><div><h1>${esc(S.meta.name)}</h1><small>${esc([S.meta.subtitle, S.meta.location].filter(Boolean).join(' · ') || TP.STAGE_LABEL[TP.stage(S)])}</small></div><div class="sp"></div><span class="st-dot ${net && net.ok === false ? 'off' : ''}" title="connexion"></span>`;
    const T = tabs(); if (!T.some((t) => t[0] === tab)) tab = 'home';
    $('#nav').innerHTML = T.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('');
    $('#ann').innerHTML = UI.activeAnnouncements(S, now()).map((a) => `<div class="ann ${a.level}">📣 ${esc(a.text)}</div>`).join('');
    const y = scrollY;
    $('#main').innerHTML = V[tab]();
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
      if (follow.length && window.Notification && Notification.permission === 'default') Notification.requestPermission();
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
    onStatus: (s) => { const d = document.querySelector('.st-dot'); if (d) d.classList.toggle('off', s === 'off'); },
    onGone: () => { document.body.innerHTML = '<div class="empty" style="padding-top:25vh"><b>🛑</b>Ce tournoi n’existe pas ou a été supprimé.<br><br><a class="btn" href="/">Accueil</a></div>'; },
  });
  setInterval(() => { if (S) UI.tick(document, S, now()); }, 1000);
  setInterval(() => { if (S && UI.activeAnnouncements(S, now()).length !== document.querySelectorAll('#ann .ann').length) render(); }, 10000);
})();
