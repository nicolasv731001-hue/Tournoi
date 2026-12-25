/* Tournoi Pro — écran d'affichage (projection) */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = TP.esc;
  const ID = location.pathname.split('/')[2];
  const PREVIEW = /preview=1/.test(location.search);
  let soc = { board: [], mvp: {}, wall: [] }, wallI = 0, S = null, net = null, idx = 0, sub = 0, lastKey = '', timer = null, seenEvent = null, ovlTimer = null, offBadge = null;
  const NAMES = { menu: 'Buvette', wall: 'Mur de photos', mvp: 'Joueur du match', predictions: 'Pronostics', history: 'Palmarès', live: 'En direct', standings: 'Classements', next: 'Prochains matchs', results: 'Résultats', bracket: 'Phase finale', scorers: 'Meilleurs marqueurs', qr: 'Suivez en direct', sponsors: 'Partenaires', message: 'Information', podium: 'Podium' };
  const now = () => (net ? net.now() : Date.now());

  /* ---- scènes ---- */
  function head(t) { return `<div class="big-h">${esc(t)}</div>`; }
  const chunk = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };

  function sceneLive() {
    const ls = TP.liveMatches(S);
    if (!ls.length) return null;
    if (ls.length === 1) return { html: heroHTML(ls[0]) };
    const nf = (S.settings.fields || []).length;
    if (nf > 1) {
      const fs = [...new Set(ls.map((m) => m.field == null ? -1 : m.field))].sort((a, b) => a - b);
      const mx = Math.max(...fs.map((f) => ls.filter((m) => (m.field == null ? -1 : m.field) === f).length)), sz = mx <= 1 && fs.length <= 2 ? 'xl' : mx <= 2 && fs.length <= 3 ? 'lg' : '';
      return { html: head('En direct') + `<div class="livegrid ${sz}" style="grid-template-columns:repeat(${Math.min(fs.length, 3)},1fr);align-items:start">${fs.map((f) => `<div class="fcol"><div class="fhead">📍 ${esc(f < 0 ? 'Terrain' : TP.fieldName(S, f))}</div>${ls.filter((m) => (m.field == null ? -1 : m.field) === f).slice(0, 3).map((m) => UI.mc(S, m, { now: now() })).join('')}</div>`).join('')}</div>` };
    }
    return { html: head('En direct') + `<div class="livegrid ${ls.length <= 2 ? 'lg' : ''}" style="grid-template-columns:repeat(${ls.length > 4 ? 2 : 1},1fr)">${ls.slice(0, 8).map((m) => UI.mc(S, m, { now: now() })).join('')}</div>` };
  }
  const logoOr = (id, c) => { const t = TP.team(S, id), lg = t && TP.safeLogo(t.logo); return lg ? `<img class="tl" src="${esc(lg)}" alt="">` : `<i style="background:${c}"></i>`; };
  function heroHTML(m) {
    const e = TP.effScore(m, S), col = (id) => { const t = TP.team(S, id); return t ? TP.safeColor(t.color) : '#64748b'; };
    const fld = S.settings.fields.length > 1 && m.field != null ? ' · ' + TP.fieldName(S, m.field) : '';
    const evs = (m.events || []).filter((v) => ['goal', 'yellow', 'red'].includes(v.type)).slice(-6).map((v) => `${v.type === 'goal' ? '⚽' : v.type === 'red' ? '🟥' : '🟨'} ${v.min}′ ${esc(v.player || (v.side === 'a' ? TP.sideName(S, m, 'a') : TP.sideName(S, m, 'b')))}`).join(' &nbsp; ');
    const live = m.status === 'live';
    return `<div class="hero"><div class="meta">${esc(TP.matchLabel(S, m))}${esc(fld)}</div>
      <div class="row"><div class="t">${logoOr(m.a, col(m.a))}${esc(TP.sideName(S, m, 'a'))}</div><div class="score"><span>${e[0]}</span><i>–</i><span>${e[1]}</span></div><div class="t">${logoOr(m.b, col(m.b))}${esc(TP.sideName(S, m, 'b'))}</div></div>
      <div><div class="time">${live ? `<span data-clk="${m.id}">${TP.clockText(S, m, now())}</span> <small style="font-size:.4em">${esc(TP.periodLabel(S, m.clock.period, m) || '')}${m.clock.run ? '' : ' ⏸'}</small>` : m.status === 'done' ? 'Terminé' : TP.fmtT(m.t)}</div><div class="ev">${evs}</div></div></div>`;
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
    const x = l[sub % l.length];
    const sk = x + '|' + sub, tn = Date.now();
    if (!PREVIEW && !(window._sp && window._sp[0] === sk && tn - window._sp[1] < 3000)) { window._sp = [sk, tn]; try { navigator.sendBeacon(`/api/t/${ID}/sponsor`, new Blob([JSON.stringify({ name: /^data:/.test(x) ? 'Logo ' + (function (s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36).slice(0, 5); })(x) : x, sec: S.display.sponsorSec || 6 })], { type: 'application/json' })); } catch (e) { /* */ } }
    return { html: head('Nos partenaires') + `<div class="sponsors one">${TP.safeLogo(x) ? `<img src="${esc(TP.safeLogo(x))}" alt="" style="max-height:60vh;max-width:80vw">` : `<div style="font-size:7rem">${esc(x)}</div>`}</div>`, pages: l.length, sec: S.display.sponsorSec || 6 };
  }
  function sceneShoot() {
    const so = S.shootout, m = so && TP.match(S, so.mid); if (!m) return null;
    const row = (side) => { const k = so[side]; const n = Math.max(5, k.length); let c = ''; for (let i = 0; i < n; i++) c += `<span class="kick ${i < k.length ? (k[i] ? 'ok' : 'ko') : ''}">${i < k.length ? (k[i] ? '⚽' : '✕') : ''}</span>`; return `<div class="krow"><div class="kn">${esc(TP.sideName(S, m, side))}</div><div class="ks">${c}</div><div class="kt">${k.filter(Boolean).length}</div></div>`; };
    return { html: head('🥅 Tirs au but') + `<div class="shoot">${row('a')}${row('b')}</div>` };
  }
  function sceneMessage() { if (!S.display.message.trim()) return null; return { html: `<div class="msgbig">${esc(S.display.message)}</div>` }; }
  function scenePodium() {
    const fr = TP.finalRanking(S);
    if (!fr.length) return null;
    const pl = (i, c) => { const r = fr[i]; return r ? `<div class="pl ${c}"><div class="nm">${r.ids.map((id) => esc(TP.tname(S, id))).join(' / ')}</div><div class="blk">${i + 1}</div></div>` : ''; };
    return { html: `<div class="podium">${pl(1, 'p2')}${pl(0, 'p1')}${pl(2, 'p3')}</div>`, after: () => confetti() };
  }

  /* ---- scènes sociales ---- */
  function sceneMenu() {
    const mn = S.menu || {};
    const mi = TP.safeLogo(mn.image);
    if (!(mn.items || []).length && !mn.note && !mi) return null;
    const rows = (mn.items || []).map((l) => { const [n, p] = String(l).split('|').map((x) => x.trim()); return `<div class="mrow"><span>${esc(n)}</span><i></i><b>${esc(p || '')}</b></div>`; }).join('');
    return { html: head('🍔 Buvette') + `<div class="menu">${mn.hours ? `<div class="mh">${esc(mn.hours)}</div>` : ''}${mn.note ? `<div class="mnote">${esc(mn.note)}</div>` : ''}<div class="mrows">${rows}</div>${mi ? `<img src="${esc(mi)}" alt="" style="max-height:62vh;max-width:90vw;border-radius:14px;margin-top:1rem">` : ''}</div>` };
  }
  function sceneWall() {
    const w = soc.wall || [];
    if (!w.length) return null;
    const p = w[sub % w.length];
    return { html: `<div class="wallp"><img src="/api/t/${ID}/photo/${p.id}" alt="">${p.cap ? `<div class="cap">${esc(p.cap)}</div>` : ''}<div class="by">📸 ${esc(p.name || '')}</div></div>`, pages: w.length };
  }
  function sceneMvp() {
    if (!S.public.mvp) return null;
    const done = TP.recent(S, 20).filter((m) => soc.mvp[m.id]);
    if (!done.length) return null;
    const m = done[sub % done.length], r = soc.mvp[m.id], top = r.list[0];
    return { html: head('⭐ Joueur du match') + `<div class="mvp"><div class="mm">${esc(TP.sideName(S, m, 'a'))} ${TP.effScore(m, S).join(' – ')} ${esc(TP.sideName(S, m, 'b'))}</div><div class="mn">${esc(top.name)}</div><div class="mt">${UI.tm(S, top.team)} · ${Math.round(100 * top.n / r.total)} % des ${r.total} vote(s)</div><div class="mo">${r.list.slice(1, 4).map((x) => `${esc(x.name)} (${x.n})`).join(' · ')}</div></div>`, pages: done.length };
  }
  function scenePred() {
    if (!S.public.predictions || !(soc.board || []).length) return null;
    return { html: head('🔮 Classement des pronostics') + `<div class="card" style="max-width:56rem"><table class="st"><thead><tr><th>#</th><th class="tn">Pronostiqueur</th><th>Exacts</th><th>Pts</th></tr></thead><tbody>${soc.board.slice(0, Math.max(5, S.display.perPage)).map((r, i) => `<tr><td class="pos">${i + 1}</td><td class="tn"><b>${esc(r.name)}</b></td><td>${r.exact}</td><td class="pts">${r.pts}</td></tr>`).join('')}</tbody></table></div><p style="margin-top:1rem;font-size:1.6rem;text-align:center">Jouez sur ${esc(UI.baseUrl(S))}/w/${ID}</p>` };
  }
  function sceneHistory() {
    if (!(S.history || []).length) return null;
    return { html: head('📜 Palmarès') + `<div class="card" style="max-width:70rem">${UI.historyHtml(S)}</div>` };
  }
  async function loadSocial() { try { const r = await fetch(`/api/t/${ID}/social`, { cache: 'no-store' }); if (r.ok) { soc = await r.json(); if (S) refresh(); } } catch (e) { /* */ } }
  const SC = { menu: sceneMenu, wall: sceneWall, mvp: sceneMvp, predictions: scenePred, history: sceneHistory, live: sceneLive, standings: sceneStandings, next: sceneNext, results: sceneResults, bracket: sceneBracket, scorers: sceneScorers, qr: sceneQR, sponsors: sceneSponsors, message: sceneMessage, podium: scenePodium };

  function setupScene() {
    return { html: `<div class="qrscene"><div class="qrbox" id="bigqr"></div><div><h2>${esc(S.meta.name)}</h2><p>${S.teams.length} équipe(s) inscrite(s) · le tournoi va commencer</p><p>Scannez pour suivre en direct</p></div></div>`, after: () => UI.qr($('#bigqr'), `${UI.baseUrl(S)}/w/${ID}`, 320) };
  }

  /* Écran de veille : jamais d'écran vide quand il n'y a rien à montrer */
  function sceneIdle() {
    const nx = TP.upcoming(S, 1)[0], F = (S.settings.fields || []).length > 1;
    const t = nx ? `<div class="idl-n">Prochain match · <b>${TP.fmtT(nx.t)}</b></div><div class="idl-m">${esc(TP.sideName(S, nx, 'a'))} <i>–</i> ${esc(TP.sideName(S, nx, 'b'))}</div>${F && nx.field != null ? `<div class="idl-n">📍 ${esc(TP.fieldName(S, nx.field))}</div>` : ''}` : `<div class="idl-n">${S.meta.closed ? 'Merci à toutes et à tous' : 'Prochaines annonces bientôt'}</div>`;
    return { html: `<div class="idle"><div class="idl-in"><div class="idl-c" id="idleclk"></div><div class="idl-h">${esc(S.meta.name)}</div>${t}<div class="idl-e" data-eta hidden></div></div></div>` };
  }
  /* ---- choix de la scène ---- */
  function playlist() {
    const sc = S.display.scenes, l = [];
    ['live', 'standings', 'next', 'results', 'bracket', 'scorers', 'predictions', 'mvp', 'wall', 'menu', 'history', 'qr', 'sponsors', 'message'].forEach((k) => { if (sc[k]) l.push(k); });
    if (TP.stage(S) === 'done' && !l.includes('podium')) l.unshift('podium');
    return l;
  }
  function pick() {
    if (S.meta.closed && S.phase !== 'setup') { const r = scenePodium(); if (r) return { name: 'podium', r, label: 'Tournoi clôturé' }; }
    if (S.shootout) { const r = sceneShoot(); if (r) return { name: 'shoot', r, label: 'Tirs au but' }; }
    if (S.phase === 'setup') return { name: 'qr', r: setupScene(), label: 'Bienvenue' };
    const d = S.display;
    if (d.mode === 'match') { const m = TP.match(S, d.pinMatch); if (m) return { name: 'match', r: { html: heroHTML(m) }, label: 'Match' }; }
    if (d.mode === 'pin') { const r = (SC[d.scene] || sceneLive)(); return { name: d.scene, r: r || sceneIdle(), label: NAMES[d.scene] }; }
    // auto
    let pl = playlist();
    const hasLive = TP.liveMatches(S).length > 0;
    if (hasLive && d.liveFirst) { const o = []; pl.forEach((k) => { if (k === 'live') return; o.push('live', k); }); pl = o.length ? o : ['live']; }
    for (let t = 0; t < pl.length; t++) {
      const k = pl[(idx + t) % pl.length], r = SC[k]();
      if (r) { idx = (idx + t) % pl.length; return { name: k, r, label: NAMES[k] }; }
    }
    return { name: 'idle', r: sceneIdle(), label: '' };
  }

  /* Rien ne doit être coupé ni caché : si la scène dépasse, on réduit son échelle pour tout faire tenir */
  function fit() {
    const st = $('#stage'), sc = st && st.querySelector('.scene'); if (!sc || sc.querySelector('.idle')) return;
    const over = () => { const r = st.getBoundingClientRect(); let bad = false; sc.querySelectorAll('*').forEach((e) => { if (bad) return; const b = e.getBoundingClientRect(); if (b.width && b.height && (b.bottom > r.bottom + 1 || b.right > r.right + 1)) bad = true; }); return bad; };
    sc.style.zoom = ''; let z = 1;
    for (let i = 0; i < 18 && z > 0.45 && over(); i++) { z = Math.max(0.45, z - 0.04); sc.style.zoom = z.toFixed(2); }
  }
  window.addEventListener('resize', () => { if (S) fit(); });
  function draw(advance) {
    const p = pick();
    $('#stage').innerHTML = `<section class="scene">${p.r.html}</section>`;
    $('#stage').dataset.k = p.name;
    if (p.r.after) p.r.after();
    fit();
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
    const pp = $('#stage').dataset.k === 'sponsors' ? (S.display.sponsorSec || 6) : d.sceneSec;
    timer = setTimeout(next, Math.max(2, pp) * 1000);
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
    spBand(); callB();
    $('#corner').hidden = !S.display.showQR || (S.phase === 'setup') || $('#stage').dataset.k === 'qr';
    document.title = m.name + ' — Affichage';
  }
  function callB() { if (!S) return; const h = S.phase === 'setup' || PREVIEW ? '' : UI.callBanner(S, now()); if ($('#callb').innerHTML !== h) $('#callb').innerHTML = h; }
  setInterval(callB, 4000);
  let spKey = '';
  function spBand() {
    const el = $('#spb'), on = S.display.sponsorBand && (S.display.sponsors || []).length && $('#stage').dataset.k !== 'sponsors';
    el.hidden = !on; if (!on) { spKey = ''; return; }
    const k = JSON.stringify([S.display.sponsors, S.display.sponsorBandSec]); if (k === spKey) return; spKey = k;
    el.innerHTML = UI.spBand(S.display.sponsors, S.display.sponsorBandSec);
  }
  function tickerHTML() {
    if (!S.display.ticker) return;
    const an = UI.activeAnnouncements(S, now()).map((a) => `<b>📣</b>${esc(a.text)}`);
    const rs = TP.recent(S, 8).map((m) => `<b>${esc(m.stage === 'ko' ? '🏆' : '⚽')}</b>${esc(TP.sideName(S, m, 'a'))} ${TP.effScore(m, S)[0]}–${TP.effScore(m, S)[1]} ${esc(TP.sideName(S, m, 'b'))}`);
    const fd = (S.feed || []).slice(0, 3).map((f) => `<b>💬</b>${esc(f.text)}`);
    const nx = TP.upcoming(S, 3).map((m) => `<b>⏭ ${TP.fmtT(m.t)}</b>${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}`);
    const txt = [...an, ...fd, ...rs, ...nx].join('');
    const key = txt;
    if (key === lastKey) return;
    lastKey = key;
    const dur = Math.max(20, txt.replace(/<[^>]+>/g, '').length * 0.18);
    const unit = txt ? `<span class="u">${txt}</span>`.repeat(Math.max(2, Math.ceil(2400 / Math.max(200, txt.replace(/<[^>]+>/g, '').length * 11)) * 2)) : '';
    $('#tick').innerHTML = txt ? `<span class="in" style="animation-duration:${dur}s">${unit}</span>` : `<span class="idle">${esc(S.meta.name)} · ${esc(S.meta.location || '')}</span>`;
  }
  function corner() {
    const el = $('#corner');
    if (el.dataset.u === UI.baseUrl(S) + ID) return;
    el.dataset.u = UI.baseUrl(S) + ID;
    el.innerHTML = '<div class="qrbox" id="cq"></div><div class="qt"><b>Suivez en direct</b><span>Scannez avec votre téléphone</span></div>';
    UI.qr($('#cq'), `${UI.baseUrl(S)}/w/${ID}`, 124);
  }

  /* ---- événements plein écran ---- */
  function handleEvent(ev) {
    if (!ev || ev.id === seenEvent) return;
    const first = seenEvent === null; seenEvent = ev.id;
    if (first || PREVIEW || now() - ev.ts > (ev.type === 'countdown' ? (ev.sec + 2) * 1000 : 15000)) return;
    if (ev.type === 'fx') return confetti();
    if (ev.type === 'countdown') return countdown(ev);
    if (ev.type === 'raffle') return raffle(ev);
    const d = S.display;
    if (ev.type === 'callup') return;
    if (ev.type === 'image') {
      const src = TP.safeLogo(ev.src); if (!src) return;
      const o = $('#ovl'); o.style.setProperty('--oc', '#000'); o.innerHTML = `<img src="${esc(src)}" alt="" style="max-width:94vw;max-height:94vh;border-radius:18px;box-shadow:0 10px 60px #000a">`; o.hidden = false;
      clearTimeout(ovlTimer); ovlTimer = setTimeout(() => { o.hidden = true; }, Math.min(60, Math.max(3, +ev.sec || 12)) * 1000); return;
    }
    if (!d.goalOverlay && ev.type !== 'flash' && ev.type !== 'announce') return;
    const color = ev.color || '#3b82f6';
    let h = '';
    if (ev.type === 'goal') h = `<div><div class="t1">${esc(ev.title)}</div><div class="t2">${esc(ev.team || '')}</div><div class="sc">${esc(ev.a)} ${ev.sa} – ${ev.sb} ${esc(ev.b)}</div><div class="t3">${esc(ev.sub || '')}</div></div>`;
    else if (ev.type === 'card') h = `<div><div class="t1" style="font-size:7rem">${ev.card === 'red' ? '🟥' : '🟨'} ${esc(ev.title)}</div><div class="t2">${esc(ev.team || '')}</div><div class="t3" style="font-size:2.6rem">${esc(ev.sub || '')}</div></div>`;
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
  function tone(f, t0, dur, type, vol, f2) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, actx.currentTime + t0); if (f2) o.frequency.linearRampToValueAtTime(f2, actx.currentTime + t0 + dur);
    o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, actx.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol, actx.currentTime + t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t0 + dur);
    o.start(actx.currentTime + t0); o.stop(actx.currentTime + t0 + dur + 0.05);
  }
  const JINGLES = {
    horn: (v) => { tone(196, 0, 1.4, 'sawtooth', v * .5); tone(247, 0, 1.4, 'sawtooth', v * .4); tone(294, 0.02, 1.4, 'square', v * .2); },
    whistle: (v) => { for (let i = 0; i < 6; i++) tone(2700 + (i % 2) * 250, i * 0.09, 0.08, 'sine', v * .5); tone(2800, 0.6, 0.6, 'sine', v * .5); },
    beep: (v) => tone(880, 0, 0.25, 'sine', v * .6),
    chime: (v) => { [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.14, 0.5, 'triangle', v * .5)); },
  };
  function playSound(kind) { // kind : goal | end | start | count
    const sd = S && S.display.sounds; if (!sd || !sd.on || PREVIEW) return;
    const url = sd[kind + 'Url'];
    try {
      if (url && /^https?:\/\//.test(url)) { const a = new Audio(url); a.volume = Math.max(0, Math.min(1, sd.vol)); a.play().catch(() => {}); return; }
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') { showSoundHint(); return; }
      const j = JINGLES[sd[kind]]; if (j) j(Math.max(0, Math.min(1, sd.vol)));
    } catch (e) { /* */ }
  }
  function showSoundHint() {
    if ($('#sndh')) return;
    const d = document.createElement('div'); d.id = 'sndh'; d.className = 'off'; d.textContent = '🔇 Cliquez sur l’écran pour activer le son'; document.body.appendChild(d);
    document.addEventListener('click', () => d.remove(), { once: true });
  }
  const beep = (type) => playSound(type === 'goal' ? 'goal' : type === 'end' ? 'end' : type === 'start' ? 'start' : '');
  function raffle(ev) {
    const o = $('#ovl'), names = ev.names && ev.names.length ? ev.names : [ev.winner]; let i = 0;
    o.style.setProperty('--oc', '#a855f7'); o.hidden = false;
    const t0 = Date.now(), spin = setInterval(() => {
      const el = Date.now() - t0;
      if (el > 4500) { clearInterval(spin); o.innerHTML = `<div><div class="t2">🎉 Le gagnant est</div><div class="t1" style="font-size:8rem">${esc(ev.winner)}</div></div>`; confetti(220); playSound('goal'); clearTimeout(ovlTimer); ovlTimer = setTimeout(() => { o.hidden = true; }, 9000); return; }
      o.innerHTML = `<div><div class="t2">🎲 Tirage au sort…</div><div class="t1" style="font-size:7rem">${esc(names[i++ % names.length])}</div></div>`; playSound('count');
    }, 180);
    clearTimeout(ovlTimer);
  }
  let cdI = null;
  function countdown(ev) {
    clearInterval(cdI);
    const o = $('#ovl'); let last = -1;
    const step = () => {
      const rem = ev.sec - Math.floor((now() - ev.ts) / 1000);
      if (rem === last) return; last = rem;
      if (rem <= 0) { clearInterval(cdI); o.hidden = true; return; }
      o.style.setProperty('--oc', '#f59e0b');
      o.innerHTML = `<div><div class="t2">${esc(ev.title || 'Coup d’envoi dans')}</div><div class="t1" style="font-size:16rem">${rem}</div></div>`; o.hidden = false;
      if (rem <= 5 || rem === ev.sec) playSound('count');
    };
    step(); cdI = setInterval(step, 250);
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
  loadSocial();
  net = UI.connect({
    id: ID, role: PREVIEW ? 'preview' : 'display', onState, onSocial: () => loadSocial(),
    onStatus: (s) => { if (s === 'off') { if (!offBadge) { offBadge = document.createElement('div'); offBadge.className = 'off'; offBadge.textContent = 'Reconnexion…'; document.body.appendChild(offBadge); } } else if (offBadge) { offBadge.remove(); offBadge = null; } },
    onGone: () => { document.body.innerHTML = '<div class="empty" style="padding-top:30vh"><b>🛑</b>Tournoi introuvable ou supprimé</div>'; },
  });
  setInterval(() => { if (!S) return; UI.tick(document, S, now()); const ic = $('#idleclk'); if (ic) ic.textContent = new Date(now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); const w = $('#wall'); if (w) w.textContent = new Date(now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }, 500);
  setInterval(() => { if (S) tickerHTML(); }, 20000);
  window.addEventListener('resize', () => { if (S) buildChrome(); });
  document.addEventListener('mousemove', () => { document.body.classList.add('mouse'); clearTimeout(window._mm); window._mm = setTimeout(() => document.body.classList.remove('mouse'), 2500); });
  document.addEventListener('click', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) { /* */ } });
  document.addEventListener('keydown', (e) => { if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } });
})();
