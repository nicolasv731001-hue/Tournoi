/* Tournoi Pro — tableau d'affichage d'un terrain (?t=numéro du terrain, à partir de 1) */
(function () {
  'use strict';
  const esc = TP.esc, ID = location.pathname.split('/')[2], $app = document.getElementById('app');
  const F = Math.max(0, (parseInt(new URLSearchParams(location.search).get('t'), 10) || 1) - 1);
  let S = null, net = null;
  function render() {
    if (!S) return;
    const on = S.matches.filter((m) => !m.bye && m.a && m.b && m.field === F);
    const live = on.filter((m) => m.status === 'live').sort(TP.sortByTime)[0];
    const next = on.filter((m) => m.status === 'scheduled').sort(TP.sortByTime)[0];
    const last = on.filter((m) => m.status === 'done').sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0))[0];
    const m = live || (next && !last ? next : null) || (last && (!next || Date.now() - (last.endedAt || 0) < 120000) ? last : next);
    const head = `<div class="ft">${esc(S.meta.name)} · ${esc(TP.fieldName(S, F))}</div>` + (S.phase !== 'setup' ? UI.callBanner(S, net.now(), F) : '');
    if (!m) return $app.className = 'fb', $app.innerHTML = head + '<div class="fn">Pas de match</div>';
    const e = TP.effScore(m, S), isLive = m.status === 'live';
    $app.className = 'fb' + (isLive ? ' live' : '');
    $app.innerHTML = head + `<div class="fr"><div class="fn">${esc(TP.sideName(S, m, 'a'))}</div><div class="fs">${m.status === 'scheduled' ? '–' : e[0] + ' – ' + e[1]}</div><div class="fn">${esc(TP.sideName(S, m, 'b'))}</div></div>
      <div class="fc" id="fc">${isLive ? esc(TP.clockText(S, m, net.now())) : m.status === 'done' ? 'Terminé' : esc(TP.fmtT(m.t))}</div>
      <div class="fx">${esc(TP.matchLabel(S, m))}${m.status === 'scheduled' ? ' · prochain match' : ''}${TP.refName(S, m) && m.status !== 'done' ? ' · 🎽 ' + esc(TP.refName(S, m)) : ''}</div>
      ${next && next !== m ? `<div class="nx">Ensuite : ${esc(TP.fmtT(next.t))} — ${esc(TP.sideName(S, next, 'a'))} / ${esc(TP.sideName(S, next, 'b'))}</div>` : ''}`;
  }
  setInterval(() => { const c = document.getElementById('fc'); if (!S || !c || !$app.classList.contains('live')) return; const l = S.matches.find((m) => m.status === 'live' && m.field === F && !m.bye); if (l) c.textContent = TP.clockText(S, l, net.now()); }, 500);
  setInterval(() => { if (S) render(); }, 15000);
  net = UI.connect({ id: ID, role: 'display', onState(s) { if (s.meta.closed) { $app.className = 'fb'; $app.innerHTML = UI.closedHtml(s); S = null; return; } S = s; UI.setAccent(s); document.title = TP.fieldName(s, F) + ' — ' + s.meta.name; render(); }, onGone() { $app.innerHTML = '<div class="ft">Tournoi terminé</div>'; } });
})();
