/* Tournoi Pro — mode arbitre (téléphone) : buts, cartons, chrono d'un terrain */
(function () {
  'use strict';
  const esc = TP.esc, ID = location.pathname.split('/')[2], $app = document.getElementById('app');
  let KEY = new URLSearchParams(location.search).get('k') || '';
  if (KEY) { try { localStorage.setItem('tp_ref_' + ID, KEY); } catch (e) { /* */ } } else { try { KEY = localStorage.getItem('tp_ref_' + ID) || ''; } catch (e) { /* */ } }
  let S = null, net = null, me = null, sel = null, pend = null, busy = false;

  async function api(body) {
    if (busy) return; busy = true;
    try {
      const r = await fetch(`/api/t/${ID}/act`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': KEY }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) UI.toast(j.error || 'Erreur', 'bad'); else if (navigator.vibrate) navigator.vibrate(30);
    } catch (e) { UI.toast('Pas de connexion', 'bad'); }
    busy = false;
  }
  const myMatches = () => S.matches.filter((m) => !m.bye && m.a && m.b && (me.field == null || m.field === me.field));
  function current() {
    const l = myMatches();
    const ids = l.map((m) => m.id);
    if (sel && ids.includes(sel)) return TP.match(S, sel);
    const live = l.filter((m) => m.status === 'live').sort(TP.sortByTime)[0];
    if (live) return live;
    return l.filter((m) => m.status === 'scheduled').sort(TP.sortByTime)[0] || l.filter((m) => m.status === 'done').sort(TP.sortByTime).pop() || null;
  }
  function players(m, side) {
    const t = TP.team(S, side === 'a' ? m.a : m.b);
    return (t && t.players) || [];
  }
  function evText(m, e) {
    const nm = e.player || '';
    const t = TP.sideName(S, m, e.side);
    const ic = e.type === 'goal' ? '⚽' : e.type === 'red' ? '🟥' : e.type === 'yellow' ? '🟨' : '•';
    return `${ic} ${esc(nm || t)} <small>${esc(nm ? t : '')}</small>`;
  }
  function render() {
    if (!S) return;
    const m = current();
    let h = `<div class="mhead"><h1>🎽 ${esc(S.meta.name)}</h1><div class="sub">${esc(me.label || 'Arbitre')}${me.field != null ? ' · ' + esc(TP.fieldName(S, me.field)) : ''}</div></div>`;
    if (!m) { $app.innerHTML = h + '<div class="empty"><b>🕓</b>Aucun match à arbitrer pour le moment.</div>'; return; }
    const others = myMatches().filter((x) => x.id !== m.id && x.status !== 'done').sort(TP.sortByTime);
    const e = TP.effScore(m, S), now = net.now();
    h += `<div class="mcard rm"><div class="mut" style="text-align:center">${esc(TP.matchLabel(S, m))} · ${esc(TP.fmtT(m.t))}${m.status === 'live' ? ' · <b style="color:var(--live)">EN DIRECT</b>' : m.status === 'done' ? ' · terminé' : ''}</div>
      <div class="teams"><div class="nm">${esc(TP.sideName(S, m, 'a'))}</div><div class="sc"><span id="sa">${e[0]}</span> – <span id="sb">${e[1]}</span></div><div class="nm">${esc(TP.sideName(S, m, 'b'))}</div></div>
      <div class="clk" id="clk">${esc(TP.clockText(S, m, now))}</div>`;
    if (m.status === 'scheduled') h += `<button class="btn pri lg block" data-a="start">▶ Coup d’envoi</button>`;
    else if (m.status === 'live') {
      h += `<div class="row"><button class="btn ok" data-g="a">⚽ But ${esc(TP.sideName(S, m, 'a'))}</button><button class="btn ok" data-g="b">⚽ But ${esc(TP.sideName(S, m, 'b'))}</button></div>
      <div class="row"><button class="btn warn" data-c="a">🟨 Carton ${esc(TP.sideName(S, m, 'a'))}</button><button class="btn warn" data-c="b">🟨 Carton ${esc(TP.sideName(S, m, 'b'))}</button></div>
      <div class="row3"><button class="btn" data-a="${m.clock.run ? 'pause' : 'resume'}">${m.clock.run ? '⏸ Pause' : '▶ Reprise'}</button><button class="btn" data-a="nextPeriod">⏭ Période</button><button class="btn" data-a="minute" data-d="1">+1 min</button></div>
      <div class="row"><button class="btn ghost" data-m="a">− but A</button><button class="btn ghost" data-m="b">− but B</button></div>
      <button class="btn bad block" data-a="end">⏹ Fin du match</button>`;
    }
    const evs = (m.events || []).filter((v) => ['goal', 'yellow', 'red'].includes(v.type)).reverse();
    if (evs.length) h += `<div class="evl">${evs.map((v) => `<div><span>${v.min != null ? v.min + '′ ' : ''}${evText(m, v)}</span><button class="btn sm ghost" data-del="${v.id}">✕</button></div>`).join('')}</div>`;
    h += '</div>';
    if (others.length) h += `<div class="mcard"><h3>Autres matchs du terrain</h3>${others.slice(0, 6).map((x) => `<button class="btn block ghost" style="margin-bottom:.4rem;justify-content:space-between" data-sel="${x.id}"><span>${esc(TP.fmtT(x.t))} · ${esc(TP.sideName(S, x, 'a'))} – ${esc(TP.sideName(S, x, 'b'))}</span><span>${x.status === 'live' ? '🔴' : ''}</span></button>`).join('')}</div>`;
    $app.innerHTML = h;
    if (pend) sheet(m);
  }
  function sheet(m) {
    const { kind, side } = pend, pl = players(m, side), tn = TP.sideName(S, m, side);
    const sus = S.settings.suspensions ? TP.suspensions(S, side === 'a' ? m.a : m.b, m.id) : [];
    const d = document.createElement('div'); d.className = 'sheet';
    d.innerHTML = `<div><h3>${kind === 'goal' ? '⚽ But' : '🟨 Carton'} — ${esc(tn)}</h3>
      ${kind === 'card' ? `<div class="row" style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin:.5rem 0"><button class="btn warn on" data-ct="yellow" id="cy">🟨 Jaune</button><button class="btn ghost" data-ct="red" id="cr">🟥 Rouge</button></div>` : ''}
      <div class="pickers">${pl.map((p) => `<button data-p="${p.id}">${p.num != null && p.num !== '' ? '#' + esc(p.num) + ' ' : ''}${esc(p.name)}</button>`).join('')}</div>
      ${pl.length ? '' : '<div class="mut">Pas de liste de joueurs : vous pouvez saisir un nom (facultatif).</div>'}
      <div class="fld"><input type="text" id="pn" placeholder="Nom du joueur (facultatif)" maxlength="40"></div>
      <div class="row" style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem"><button class="btn" id="cx">Annuler</button><button class="btn pri" id="ok">Valider</button></div></div>`;
    document.body.appendChild(d);
    let pid = null, type = 'yellow';
    d.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { pid = b.dataset.p; d.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('on', x === b)); d.querySelector('#pn').value = ''; });
    d.querySelectorAll('[data-ct]').forEach((b) => b.onclick = () => { type = b.dataset.ct; d.querySelector('#cy').classList.toggle('on', type === 'yellow'); d.querySelector('#cr').className = 'btn ' + (type === 'red' ? 'bad on' : 'ghost'); d.querySelector('#cy').className = 'btn ' + (type === 'yellow' ? 'warn on' : 'ghost'); });
    d.querySelector('#cx').onclick = () => { pend = null; d.remove(); };
    d.querySelector('#ok').onclick = async () => {
      const body = { id: m.id, side, pid, player: d.querySelector('#pn').value };
      pend = null; d.remove();
      await api(Object.assign(body, kind === 'goal' ? { op: 'goal' } : { op: 'card', type }));
    };
    if (sus.length && kind === 'goal') { const w = document.createElement('div'); w.className = 'msg info'; w.textContent = 'Suspendus : ' + sus.map((s) => s.name).join(', '); d.firstChild.insertBefore(w, d.firstChild.children[1]); }
  }
  $app.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b || !S) return;
    const m = current(); if (!m) return;
    if (b.dataset.sel) { sel = b.dataset.sel; return render(); }
    if (b.dataset.a) {
      if (b.dataset.a === 'end' && !confirm('Terminer le match ?')) return;
      return api({ op: b.dataset.a, id: m.id, d: +b.dataset.d || 0 });
    }
    if (b.dataset.g) { if (players(m, b.dataset.g).length) { pend = { kind: 'goal', side: b.dataset.g }; return sheet(m); } return api({ op: 'goal', id: m.id, side: b.dataset.g }); }
    if (b.dataset.c) { pend = { kind: 'card', side: b.dataset.c }; return sheet(m); }
    if (b.dataset.m) return api({ op: 'minus', id: m.id, side: b.dataset.m });
    if (b.dataset.del) return api({ op: 'delEvent', id: m.id, ev: b.dataset.del });
  });
  setInterval(() => { if (!S) return; const m = current(); const c = document.getElementById('clk'); if (m && c) c.textContent = TP.clockText(S, m, net.now()); }, 500);

  async function start() {
    if (!KEY) return $app.innerHTML = '<div class="empty"><b>🔑</b>Lien arbitre incomplet. Demandez le lien ou le QR code à l’organisateur.</div>';
    const r = await fetch(`/api/t/${ID}/me`, { headers: { 'X-Token': KEY } });
    if (!r.ok) return $app.innerHTML = '<div class="empty"><b>🚫</b>Clé refusée ou tournoi introuvable.</div>';
    me = await r.json();
    net = UI.connect({ id: ID, role: 'referee', onState(s) { S = s; document.title = 'Arbitre — ' + s.meta.name; UI.setAccent(s); if (!document.querySelector('.sheet')) render(); }, onGone() { $app.innerHTML = '<div class="empty"><b>🛑</b>Ce tournoi a été supprimé.</div>'; } });
  }
  start();
})();
