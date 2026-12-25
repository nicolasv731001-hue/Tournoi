/* Tournoi Pro — espace capitaine : saisie du score de ses matchs */
(function () {
  'use strict';
  const esc = TP.esc, ID = location.pathname.split('/')[2], $app = document.getElementById('app');
  const q = new URLSearchParams(location.search);
  let TEAM = q.get('team') || '', KEY = q.get('k') || '';
  if (TEAM && KEY) { try { localStorage.setItem('tp_cap_' + ID, JSON.stringify([TEAM, KEY])); } catch (e) { /* */ } }
  else { try { const o = JSON.parse(localStorage.getItem('tp_cap_' + ID) || 'null'); if (o) { TEAM = o[0]; KEY = o[1]; } } catch (e) { /* */ } }
  let S = null, rep = { mode: 'off', reports: {} }, net = null, msg = {};
  if (!TEAM || !KEY) { UI.login($app, ID, { msg: 'Saisissez le code de votre équipe pour retrouver vos matchs et envoyer vos scores.' }); return; }

  async function loadRep() {
    try { const r = await fetch(`/api/t/${ID}/report?team=${encodeURIComponent(TEAM)}&key=${encodeURIComponent(KEY)}`, { cache: 'no-store' }); if (r.ok) rep = await r.json(); } catch (e) { /* */ }
    render();
  }
  function render() {
    if (!S) return;
    const t = TP.team(S, TEAM);
    if (!t) return $app.innerHTML = '<div class="empty"><b>🚫</b>Équipe introuvable. Vérifiez votre lien.</div>';
    let h = `<div class="mhead"><h1>${esc(S.meta.logo || '🏆')} ${esc(t.name)}</h1><div class="sub">${esc(S.meta.name)} · espace capitaine</div><div style="margin-top:.4rem"><button class="btn sm ghost" data-logout="tp_cap_${ID}" data-to="/">⎋ Se déconnecter</button></div></div>`;
    if (rep.mode === 'off') h += '<div class="msg info">La saisie des scores par les capitaines est désactivée pour ce tournoi.</div>';
    const mine = S.matches.filter((m) => !m.bye && m.a && m.b && (m.a === TEAM || m.b === TEAM)).sort(TP.sortByTime);
    const todo = mine.filter((m) => m.status !== 'done'), done = mine.filter((m) => m.status === 'done');
    const ra = S.matches.filter((m) => m.refTeam === TEAM && m.status !== 'done').sort(TP.sortByTime);
    if (ra.length) h += `<div class="msg info" style="border:2px solid #fbbf24"><b>🎽 Votre équipe arbitre :</b>${ra.map((m) => `<div>${esc(TP.fmtT(m.t))} · ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}${S.settings.fields.length > 1 && m.field != null ? ' · ' + esc(TP.fieldName(S, m.field)) : ''}</div>`).join('')}</div>`;
    h += '<h2>Mes matchs</h2>';
    h += todo.map((m) => card(m)).join('') || '<div class="empty">Aucun match à venir.</div>';
    if (done.length) h += '<h2>Terminés</h2>' + done.map((m) => `<div class="mcard">${esc(TP.sideName(S, m, 'a'))} <b>${TP.effScore(m, S)[0]} – ${TP.effScore(m, S)[1]}</b> ${esc(TP.sideName(S, m, 'b'))}</div>`).join('');
    $app.innerHTML = h;
  }
  function card(m) {
    const r = rep.reports[m.id], me = m.a === TEAM ? 'a' : 'b';
    let st = '';
    if (r) st = r.conflict ? '<div class="msg err">⚠ Les deux scores ne correspondent pas : l’organisateur va trancher.</div>' : r.mine ? (r.other ? '<div class="msg ok">✔ Scores concordants — en attente de validation.</div>' : '<div class="msg info">Votre score est enregistré. En attente de l’autre capitaine.</div>') : '';
    const v = r && r.mine ? r.mine : [0, 0];
    const dis = rep.mode === 'off' ? 'disabled' : '';
    return `<div class="mcard" data-m="${m.id}"><div class="mut">${esc(TP.fmtT(m.t))} · ${esc(TP.fieldName(S, m.field))} · ${esc(TP.matchLabel(S, m))}${m.status === 'live' ? ' · 🔴 en cours' : ''}</div>
      <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:.5rem;align-items:center;text-align:center;margin:.6rem 0"><div class="big" style="font-size:1.4rem">${esc(TP.sideName(S, m, 'a'))}</div><div></div><div class="big" style="font-size:1.4rem">${esc(TP.sideName(S, m, 'b'))}</div>
      <input type="number" inputmode="numeric" min="0" max="999" value="${v[0]}" data-s="a" ${dis} style="text-align:center;font-size:1.8rem"><b>–</b><input type="number" inputmode="numeric" min="0" max="999" value="${v[1]}" data-s="b" ${dis} style="text-align:center;font-size:1.8rem"></div>
      <button class="btn pri block" data-send="${m.id}" ${dis}>Envoyer le score final</button>${msg[m.id] ? `<div class="msg ${msg[m.id][0]}" style="margin-top:.5rem">${esc(msg[m.id][1])}</div>` : ''}${st}</div>`;
  }
  $app.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-send]'); if (!b) return;
    const c = b.closest('.mcard'), id = b.dataset.send;
    const sa = c.querySelector('[data-s=a]').value, sb = c.querySelector('[data-s=b]').value;
    if (!confirm('Envoyer le score final ' + sa + ' – ' + sb + ' ?')) return;
    const r = await fetch(`/api/t/${ID}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ match: id, team: TEAM, key: KEY, sa, sb }) });
    const j = await r.json();
    msg[id] = r.ok ? ['ok', j.status === 'applied' ? 'Score validé automatiquement ✔' : 'Score envoyé ✔'] : ['err', j.error || 'Erreur'];
    await loadRep();
  });
  net = UI.connect({ id: ID, role: 'watch', onState(s) { if (s.meta.closed) { document.body.innerHTML = UI.closedHtml(s); return; } S = s; UI.setAccent(s); document.title = 'Capitaine — ' + s.meta.name; loadRep(); }, onGone() { $app.innerHTML = '<div class="empty"><b>🛑</b>Tournoi supprimé.</div>'; } });
})();
