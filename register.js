/* Tournoi Pro — inscription d'une équipe en ligne */
(function () {
  'use strict';
  const esc = TP.esc, ID = location.pathname.split('/')[2], $app = document.getElementById('app');
  let S = null, done = null;
  function render() {
    const x = S.settings;
    let h = `<div class="mhead"><h1>${esc(S.meta.logo || '🏆')} ${esc(S.meta.name)}</h1><div class="sub">${esc([S.meta.subtitle, S.meta.location, x.date].filter(Boolean).join(' · '))}</div></div>`;
    if (done) return $app.innerHTML = h + `<div class="msg ok">${done === 'accepted' ? '✔ Votre équipe est inscrite !' : '✔ Demande envoyée ! L’organisateur doit la valider.'}</div><button class="btn block" id="again">Inscrire une autre équipe</button>`;
    if (!x.regOpen || S.phase !== 'setup') return $app.innerHTML = h + '<div class="empty"><b>🔒</b>Les inscriptions sont fermées.</div>';
    const full = x.maxTeams > 0 && S.teams.length >= x.maxTeams;
    if (full) return $app.innerHTML = h + '<div class="empty"><b>🈵</b>Le tournoi est complet.</div>';
    h += `<div class="mcard"><h3>Inscrire mon équipe</h3>
      <div class="fld"><label>Nom de l’équipe *</label><input type="text" id="nm" maxlength="40" autocomplete="off"></div>
      <div class="fld"><label>Capitaine</label><input type="text" id="cp" maxlength="40"></div>
      <div class="fld"><label>Téléphone ou e‑mail (visible uniquement par l’organisateur)</label><input type="text" id="ct" maxlength="60"></div>
      ${x.regPlayers ? '<div class="fld"><label>Joueurs * (un par ligne : « 10 Nom »)</label><textarea id="pl" rows="6" placeholder="10 Martin\n7 Durand"></textarea></div>' : '<div class="fld"><label>Joueurs (facultatif, un par ligne : « 10 Nom »)</label><textarea id="pl" rows="4"></textarea></div>'}
      <div id="er"></div><button class="btn pri lg block" id="go">Envoyer l’inscription</button>
      <small class="mut">${S.teams.length} équipe(s) déjà inscrite(s)${x.maxTeams ? ' sur ' + x.maxTeams : ''}.</small></div>`;
    $app.innerHTML = h;
  }
  $app.addEventListener('click', async (e) => {
    if (e.target.id === 'again') { done = null; return render(); }
    if (e.target.id !== 'go') return;
    const g = (i) => document.getElementById(i).value;
    const r = await fetch(`/api/t/${ID}/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: g('nm'), captain: g('cp'), contact: g('ct'), players: g('pl') }) });
    const j = await r.json();
    if (!r.ok) return document.getElementById('er').innerHTML = `<div class="msg err" style="margin-bottom:.6rem">${esc(j.error || 'Erreur')}</div>`;
    done = j.status; render();
  });
  UI.connect({ id: ID, role: 'preview', onState(s) { if (s.meta.closed) { document.body.innerHTML = UI.closedHtml(s); return; } S = s; UI.setAccent(s); document.title = 'Inscription — ' + s.meta.name; if (!done && document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; render(); }, onGone() { $app.innerHTML = '<div class="empty"><b>🛑</b>Tournoi introuvable.</div>'; } });
})();
