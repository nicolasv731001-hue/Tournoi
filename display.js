/* Tournoi Pro — écran d'affichage (projection) */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = TP.esc;
  const ID = location.pathname.split('/')[2];
  const PREVIEW = /preview=1/.test(location.search);
  let S = null, net = null, idx = 0, sub = 0, lastKey = '', timer = null, seenEvent = null, ovlTimer = null, offBadge = null;
  const NAMES = { live: 'En direct', standings: 'Classements', next: 'Prochains matchs', results: 'Résultats', bracket: 'Phase finale', scorers: 'Meilleurs marqueurs', qr: 'Suivez en direct', sponsors: 'Partenaires', message: 'Information', podium: 'Podium' };
  const now = () => (net ? net.now() : Date.now());

  /* ---- scènes ---- */
  function head(t) { return `<div class="big-h">${esc(t)}</div>`; }
  const chunk = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };

  function sceneLive() {
    const ls = TP.liveMatches(S);
    if (!ls.length) return null;
    if (ls.length === 1) return { html: heroHTML(ls[0]) };
    return { html: head('En direct') + `<div class="livegrid" style="grid-template-columns:repeat(${ls.length > 4 ? 2 : 1},1fr)">${ls.slice(0, 8).map((m) => UI.mc(S, m, { now: now() })).join('')}</div>` };
  }
  function heroHTML(m) {
    const e = TP.effScore(m, S), col = (id) => { const t = TP.team(S, id); return t ? TP.safeColor(t.color) : '#64748b'; };
    const fld = S.settings.fields.length > 1 && m.field != null ? ' · ' + TP.fieldName(S, m.field) : '';
    const evs = (m.events || []).filter((v) => v.type === 'goal').slice(-6).map((v) => `⚽ ${v.min}′ ${esc(v.player || (v.side === 'a' ? TP.sideName(S, m, 'a') : TP.sideName(S, m, 'b')))}`).join(' &nbsp; ');
    const live = m.status === 'live';
    return `<div class="hero"><div class="meta">${esc(TP.matchLabel(S, m))}${esc(fld)}</div>
      <div class="row"><div class="t"><i style="background:${col(m.a)}"></i>${esc(TP.sideName(S, m, 'a'))}</div><div class="score"><span>${e[0]}</span><i>–</i><span>${e[1]}</span></div><div class="t"><i style="background:${col(m.b)}"></i>${esc(TP.sideName(S, m, 'b'))}</div></div>
      <div><div class="time">${live ? `<span data-clk="${m.id}">${TP.clockText(S, m, now())}</span> <small style="font-size:.4em">${esc(TP.periodLabel(S, m.clock.period) || '')}${m.clock.run ? '' : ' ⏸'}</small>` : m.status === 'done' ? 'Terminé' : TP.fmtT(m.t)}</div><div class="ev">${evs}</div></div></div>`;
  }
  function sceneStandings() {
    if (S.phase === 'setup') return null;
    const groups = S.swiss ? [null] : S.groups;
    const per = S.display.perPage;
    // une page = quelques poules selon leur taille
    const html = UI.allStandings(S, { follow: [] });
    return { html: head('Classements') + `<div class="cols">${html}</div>` };
  }
  function sceneNext() {
    const l = TP.upcoming(S, 60);
    if (!l.length) return null;
    const pages = chunk(l, Math.max(2, S.display.perPage));
    const p = pages[sub % pages.length];
    return { html: head('Prochains matchs') + `<div class="mlist">${p.map((m) => UI.mc(S, m, { now: now() })).join('')}</div>`, pages: pages.length };
  }
  function sceneResults() {
    const l = TP.recent(S, 60);
    if (!l.length) return null;
    const pages = chunk(l, Math.max(2, S.display.perPage));
    const p = pages[sub % pages.length];
    return { html: head('Derniers résultats') + `<div class="mlist">${p.map((m) => UI.mc(S, m, { now: now() })).join('')}</div>`, pages: pages.length };
  }
  function sceneBracket() {
    if (!S.ties || !S.ties.length) return null;
    return { html: head('Phase finale') + `<div style="overflow:hidden;flex:1">${UI.bracket(S, {})}</div>` };
  }
  function sceneScorers() {
    if (!S.settings.trackScorers || !TP.scorers(S).length) return null;
    return { html: head('Meilleurs marqueurs') + `<div class="card" style="max-width:60rem">${UI.scorers(S, Math.max(5, S.display.perPage))}</div>` };
  }
  function sceneQR() {
    return { html: `<div class="qrscene"><div class="qrbox" id="bigqr"></div><div><h2>Suivez le tournoi en direct sur votre téléphone</h2><p>Scannez le QR code · code <b>${ID}</b></p></div></div>`, after: () => UI.qr($('#bigqr'), `${UI.baseUrl(S)}/w/${ID}`, 340) };
  }
  function sceneSponsors() {
    const l = S.display.sponsors || [];
    if (!l.length) return null;
    return { html: head('Nos partenaires') + `<div class="sponsors">${l.map((x) => (/^https?:\/\//.test(x) ? `<img src="${esc(x)}" alt="">` : `<div>${esc(x)}</div>`)).join('')}</div>` };
  }
  function sceneMessage() { if (!S.display.message.trim()) return null; return { html: `<div class="msgbig">${esc(S.display.message)}</div>` }; }
  function scenePodium() {
    const fr = TP.finalRanking(S);
    if (!fr.length) return null;
    const pl = (i, c) => { const r = fr[i]; return r ? `<div class="pl ${c}"><div class="nm">${r.ids.map((id) => esc(TP.tname(S, id))).join(' / ')}</div><div class="blk">${i + 1}</div></div>` : ''; };
    return { html: `<div class="podium">${pl(1, 'p2')}${pl(0, 'p1')}${pl(2, 'p3')}</div>`, after: () => confetti() };
  }
  const SC = { live: sceneLive, standings: sceneStandings, next: sceneNext, results: sceneResults, bracket: sceneBracket, scorers: sceneScorers, qr: sceneQR, sponsors: sceneSponsors, message: sceneMessage, podium: scenePodium };

  function setupScene() {
    return { html: `<div class="qrscene"><div class="qrbox" id="bigqr"></div><div><h2>${esc(S.meta.name)}</h2><p>${S.teams.length} équipe(s) inscrite(s) · le tournoi va commencer</p><p>Scannez pour suivre en direct</p></div></div>`, after: () => UI.qr($('#bigqr'), `${UI.baseUrl(S)}/w/${ID}`, 320) };
  }

  /* ---- choix de la scène ---- */
  function playlist() {
    const sc = S.display.scenes, l = [];
    ['live', 'standings', 'next', 'results', 'bracket', 'scorers', 'qr', 'sponsors', 'message'].forEach((k) => { if (sc[k]) l.push(k); });
    if (TP.stage(S) === 'done' && !l.includes('podium')) l.unshift('podium');
    return l;
  }
  function pick() {
    if (S.phase === 'setup') return { name: 'qr', r: setupScene(), label: 'Bienvenue' };
    const d = S.display;
    if (d.mode === 'match') { const m = TP.match(S, d.pinMatch); if (m) return { name: 'match', r: { html: heroHTML(m) }, label: 'Match' }; }
    if (d.mode === 'pin') { const r = (SC[d.scene] || sceneLive)(); return { name: d.scene, r: r || { html: `<div class="msgbig">${esc(NAMES[d.scene] || '')}<br><small style="font-size:.4em;color:var(--mut)">Rien à afficher pour l’instant</small></div>` }, label: NAMES[d.scene] }; }
    // auto
    let pl = playlist();
    const hasLive = TP.liveMatches(S).length > 0;
    if (hasLive && d.liveFirst) { const o = []; pl.forEach((k) => { if (k === 'live') return; o.push('live', k); }); pl = o.length ? o : ['live']; }
    for (let t = 0; t < pl.length; t++) {
      const k = pl[(idx + t) % pl.length], r = SC[k]();
      if (r) { idx = (idx + t) % pl.length; return { name: k, r, label: NAMES[k] }; }
    }
    return { name: 'msg', r: { html: `<div class="msgbig">${esc(S.meta.name)}</div>` }, label: '' };
  }

  function draw(advance) {
    const p = pick();
    $('#stage').innerHTML = `<section class="scene">${p.r.html}</section>`;
    $('#stage').dataset.k = p.name;
    if (p.r.after) p.r.after();
    $('#scn').textContent = p.label || '';
    $('#scn').hidden = !p.label;
    return p;
  }

  function next() {
    clearTimeout(timer);
    if (!S) return;
    const d = S.display;
    const cur = $('#stage').dataset.k;
    if (d.mode === 'auto' && S.phase !== 'setup') {
      // pagination interne avant de changer de scène
      const p = pick();
      if (p.r.pages && sub + 1 < p.r.pages) sub++; else { sub = 0; idx++; }
    }
    draw();
    timer = setTimeout(next, Math.max(4, d.sceneSec) * 1000);
    void cur;
  }
  function refresh() { // état modifié : rafraîchit sans avancer
    const p = draw();
    void p;
  }

  /* ---- en-tête, bandeau, coin ---- */
  function buildChrome() {
    const m = S.meta;
    $('#hd').innerHTML = `<div class="lg">${esc(m.logo)}</div><h1>${esc(m.name)}${m.subtitle || m.location ? `<small>${esc([m.subtitle, m.location].filter(Boolean).join(' · '))}</small>` : ''}</h1><div class="sp"></div><span class="scn" id="scn"></span>${S.display.showClock ? '<div class="clk" id="wall"></div>' : ''}`;
    UI.setAccent(S);
    document.body.dataset.theme = S.display.theme;
    document.documentElement.style.fontSize = (16 * (S.display.scale || 1) * Math.max(0.5, Math.min(2.2, innerWidth / 1280))) + 'px';
    $('#tick').hidden = !S.display.ticker;
    $('#corner').hidden = !S.display.showQR || (S.phase === 'setup') || $('#stage').dataset.k === 'qr';
    document.title = m.name + ' — Affichage';
  }
  function tickerHTML() {
    if (!S.display.ticker) return;
    const an = UI.activeAnnouncements(S, now()).map((a) => `<b>📣</b>${esc(a.text)}`);
    const rs = TP.recent(S, 8).map((m) => `<b>${esc(m.stage === 'ko' ? '🏆' : '⚽')}</b>${esc(TP.sideName(S, m, 'a'))} ${TP.effScore(m, S)[0]}–${TP.effScore(m, S)[1]} ${esc(TP.sideName(S, m, 'b'))}`);
    const nx = TP.upcoming(S, 3).map((m) => `<b>⏭ ${TP.fmtT(m.t)}</b>${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}`);
    const txt = [...an, ...rs, ...nx].join('');
    const key = txt;
    if (key === lastKey) return;
    lastKey = key;
    const dur = Math.max(20, txt.replace(/<[^>]+>/g, '').length * 0.18);
    $('#tick').innerHTML = txt ? `<span class="in" style="animation-duration:${dur}s">${txt}</span>` : '';
  }
  function corner() {
    const el = $('#corner');
    if (el.dataset.u === UI.baseUrl(S) + ID) return;
    el.dataset.u = UI.baseUrl(S) + ID;
    el.innerHTML = '<div class="qrbox" id="cq"></div>Suivre en direct';
    UI.qr($('#cq'), `${UI.baseUrl(S)}/w/${ID}`, 110);
  }

  /* ---- événements plein écran ---- */
  function handleEvent(ev) {
    if (!ev || ev.id === seenEvent) return;
    const first = seenEvent === null; seenEvent = ev.id;
    if (first || PREVIEW || now() - ev.ts > 15000) return;
    if (ev.type === 'fx') return confetti();
    const d = S.display;
    if (!d.goalOverlay && ev.type !== 'flash' && ev.type !== 'announce') return;
    const color = ev.color || '#3b82f6';
    let h = '';
    if (ev.type === 'goal') h = `<div><div class="t1">${esc(ev.title)}</div><div class="t2">${esc(ev.team || '')}</div><div class="sc">${esc(ev.a)} ${ev.sa} – ${ev.sb} ${esc(ev.b)}</div><div class="t3">${esc(ev.sub || '')}</div></div>`;
    else if (ev.type === 'flash' || ev.type === 'announce') h = `<div><div class="t1" style="font-size:6rem">${esc(ev.title || '')}</div>${ev.sub ? `<div class="t2">${esc(ev.sub)}</div>` : ''}</div>`;
    else h = `<div><div class="t1" style="font-size:7rem">${esc(ev.title)}</div><div class="t2">${esc(ev.sub || '')}</div></div>`;
    const o = $('#ovl');
    o.style.setProperty('--oc', TP.safeColor(color));
    o.innerHTML = h; o.hidden = false;
    clearTimeout(ovlTimer);
    ovlTimer = setTimeout(() => { o.hidden = true; }, (ev.type === 'flash' ? 6 : d.overlaySec) * 1000);
    if (ev.type === 'goal' || ev.type === 'end') confetti(ev.type === 'goal' ? 90 : 160);
    beep(ev.type);
  }
  let actx;
  function beep(type) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') return;
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = type === 'goal' ? 660 : 440; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(.15, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + .6);
      o.start(); o.stop(actx.currentTime + .6);
    } catch (e) { /* */ }
  }
  let parts = [], raf = 0;
  function confetti(n) {
    const c = $('#fx'), x = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const cols = ['#ffd700', '#ff3d54', '#3b82f6', '#22c55e', '#fff', '#a855f7'];
    for (let i = 0; i < (n || 140); i++) parts.push({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * .4, vx: (Math.random() - .5) * 4, vy: 3 + Math.random() * 5, s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[i % cols.length] });
    if (raf) return;
    (function loop() {
      x.clearRect(0, 0, c.width, c.height);
      parts.forEach((p) => { p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
      parts = parts.filter((p) => p.y < c.height + 20);
      if (parts.length) raf = requestAnimationFrame(loop); else { raf = 0; x.clearRect(0, 0, c.width, c.height); }
    })();
  }

  /* ---- démarrage ---- */
  let lastSig = '';
  function onState(st, kind) {
    const first = !S;
    S = st;
    if (first) { $('#boot').remove(); $('#app').hidden = false; }
    buildChrome(); corner(); tickerHTML();
    const d = S.display;
    const sig = JSON.stringify([d.mode, d.scene, d.pinMatch, d.scenes, d.message, d.sponsors, d.perPage, S.phase]);
    if (first || sig !== lastSig) { lastSig = sig; sub = 0; clearTimeout(timer); draw(); timer = setTimeout(next, Math.max(4, d.sceneSec) * 1000); }
    else refresh();
    handleEvent(S.event);
  }
  net = UI.connect({
    id: ID, role: PREVIEW ? 'preview' : 'display', onState,
    onStatus: (s) => { if (s === 'off') { if (!offBadge) { offBadge = document.createElement('div'); offBadge.className = 'off'; offBadge.textContent = 'Reconnexion…'; document.body.appendChild(offBadge); } } else if (offBadge) { offBadge.remove(); offBadge = null; } },
    onGone: () => { document.body.innerHTML = '<div class="empty" style="padding-top:30vh"><b>🛑</b>Tournoi introuvable ou supprimé</div>'; },
  });
  setInterval(() => { if (!S) return; UI.tick(document, S, now()); const w = $('#wall'); if (w) w.textContent = new Date(now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }, 500);
  setInterval(() => { if (S) tickerHTML(); }, 20000);
  window.addEventListener('resize', () => { if (S) buildChrome(); });
  document.addEventListener('mousemove', () => { document.body.classList.add('mouse'); clearTimeout(window._mm); window._mm = setTimeout(() => document.body.classList.remove('mouse'), 2500); });
  document.addEventListener('click', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) { /* */ } });
  document.addEventListener('keydown', (e) => { if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } });
})();
