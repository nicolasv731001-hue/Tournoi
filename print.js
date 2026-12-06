/* Tournoi Pro — diplômes, affiche du podium, affiches QR (impression → PDF) */
(async function () {
  'use strict';
  const esc = TP.esc, ID = location.pathname.split('/')[2], out = document.getElementById('out');
  const r = await fetch('/api/t/' + ID, { cache: 'no-store' });
  if (!r.ok) return out.innerHTML = '<div class="empty">Tournoi introuvable</div>';
  const S = TP.hydrate((await r.json()).state);
  const mode = new URLSearchParams(location.search).get('m') || 'diplomas';
  const col = TP.safeColor(S.meta.accent);
  document.body.style.setProperty('--c', col);
  const fr = TP.finalRanking(S), base = UI.baseUrl(S), p = S.public || {};
  const place = (id) => { const x = fr.find((q) => q.ids.includes(id)); return x ? x.label : ''; };
  const medal = { '1er': '🥇', '2e': '🥈', '3e': '🥉' };
  const nm = (x) => (x ? x.ids.map((id) => TP.tname(S, id)).join(' / ') : '—');
  const ev = [S.meta.subtitle, S.meta.location, S.settings.date].filter(Boolean).join(' · ');
  const tabs = [['diplomas', 'Diplômes'], ['podium', 'Affiche podium'], ['qr', 'Affiche QR code'], ['sheets', 'Feuilles de match'], ['history', 'Palmarès']];
  document.getElementById('tabs').innerHTML = tabs.map(([k, l]) => `<a class="btn sm" href="?m=${k}" style="${k === mode ? 'background:#2563eb' : ''}">${l}</a>`).join(' ');
  document.title = S.meta.name + ' — impression';
  let h = '';
  if (mode === 'diplomas') {
    const teams = fr.length ? S.teams.slice().sort((a, b) => TP.finalRanking(S).findIndex((q) => q.ids.includes(a.id)) - TP.finalRanking(S).findIndex((q) => q.ids.includes(b.id))) : S.teams;
    h = teams.map((t) => `<div class="pg"><div class="frame"></div><div class="lg">${TP.safeLogo(t.logo) ? `<img src="${esc(TP.safeLogo(t.logo))}" style="height:28mm" alt="">` : esc(S.meta.logo || '🏆')}</div><h1>Diplôme</h1><div class="tx">${esc(p.diplomaText || 'Félicitations !')}</div><div class="tn">${esc(t.name)}</div>${place(t.id) ? `<div class="rk">${medal[place(t.id)] || ''} ${esc(place(t.id))}</div>` : ''}<div class="tx">${esc(S.meta.name)}</div><div class="tx" style="color:#64748b">${esc(ev)}</div><div class="sg">${esc(p.signature || S.meta.organizer || '')}</div></div>`).join('') || '<div class="empty">Aucune équipe.</div>';
  } else if (mode === 'podium') {
    h = `<div class="pg"><div class="frame"></div><div class="lg">${esc(S.meta.logo || '🏆')}</div><h1>${esc(S.meta.name)}</h1><div class="tx" style="color:#64748b">${esc(ev)}</div>
      ${fr.length ? `<div class="pod"><div class="p2"><span class="md">🥈</span>${esc(nm(fr[1]))}</div><div class="p1"><span class="md">🥇</span>${esc(nm(fr[0]))}</div><div class="p3"><span class="md">🥉</span>${esc(nm(fr[2]))}</div></div>` : '<div class="tx">Le classement final n’est pas encore disponible.</div>'}
      <div class="sg">${esc(p.signature || S.meta.organizer || '')}</div></div>`;
  } else if (mode === 'sheets') {
    const ms = S.matches.filter((m) => !m.bye && m.a && m.b).sort(TP.sortByTime);
    const plist = (t) => { const pl = (t && t.players) || []; const rows = pl.length ? pl : Array.from({ length: 10 }, () => ({ num: '', name: '' })); return `<table class="sh"><thead><tr><th>N°</th><th>Joueur</th><th>Buts</th><th>🟨</th><th>🟥</th></tr></thead><tbody>${rows.map((p) => `<tr><td>${esc(p.num == null ? '' : p.num)}</td><td style="text-align:left">${esc(p.name)}</td><td></td><td></td><td></td></tr>`).join('')}</tbody></table>`; };
    h = ms.map((m) => `<div class="pg sheet"><div class="frame"></div><h2 style="font-size:9mm;color:var(--c)">${esc(S.meta.name)}</h2><div class="tx" style="font-size:5mm">${esc(TP.matchLabel(S, m))} · ${esc(TP.fmtT(m.t))}${S.settings.fields.length > 1 && m.field != null ? ' · ' + esc(TP.fieldName(S, m.field)) : ''}</div>
      <div class="two"><div><div class="tn" style="font-size:9mm;margin:2mm 0">${esc(TP.sideName(S, m, 'a'))}</div>${plist(TP.team(S, m.a))}</div><div class="mid">SCORE<br><span>____ – ____</span><br><br><small>Mi-temps<br>____ – ____</small></div><div><div class="tn" style="font-size:9mm;margin:2mm 0">${esc(TP.sideName(S, m, 'b'))}</div>${plist(TP.team(S, m.b))}</div></div>
      <div class="tx" style="font-size:4.5mm;margin-top:3mm">Arbitre : ______________________ &nbsp; Signatures capitaines : ______________ &nbsp; ______________</div></div>`).join('') || '<div class="empty">Aucun match.</div>';
  } else if (mode === 'history') {
    const hist = (S.history || []).slice().reverse();
    h = `<div class="pg"><div class="frame"></div><div class="lg">${esc(S.meta.logo || '🏆')}</div><h1 style="font-size:14mm">Palmarès</h1><div class="tx" style="color:#64748b">${esc(S.meta.name)}</div>${hist.length ? `<table class="sh" style="width:200mm;font-size:5.5mm"><thead><tr><th>Édition</th><th>🥇 Champion</th><th>🥈 2e</th><th>🥉 3e</th></tr></thead><tbody>${hist.map((x) => `<tr><td>${esc(x.edition)} <small>${esc(x.date || '')}</small></td><td><b>${esc(x.champion || '—')}</b></td><td>${esc(x.runnerUp || '—')}</td><td>${esc(x.third || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="tx">Aucune édition archivée (Contrôle → Données → Enregistrer cette édition).</div>'}</div>`;
  } else {
    const url = base + '/w/' + ID;
    h = `<div class="pg"><div class="frame"></div><div class="lg">${esc(S.meta.logo || '🏆')}</div><h1>${esc(S.meta.name)}</h1><div class="tx">Suivez le tournoi en direct sur votre téléphone</div><div class="qrp"><div id="q1"></div></div><div class="tx" style="word-break:break-all">${esc(url)}</div></div>`;
    if (S.settings.regOpen) h += `<div class="pg"><div class="frame"></div><div class="lg">📝</div><h1>Inscriptions</h1><div class="tx">${esc(S.meta.name)}</div><div class="qrp"><div id="q2"></div></div><div class="tx" style="word-break:break-all">${esc(base + '/i/' + ID)}</div></div>`;
  }
  out.innerHTML = h;
  const bar = document.querySelector('.bar'), ib = document.createElement('button'); ib.className = 'btn'; ib.textContent = '🖼 Image pour les réseaux (PNG)'; bar.appendChild(ib);
  ib.onclick = () => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#0f172a'); g.addColorStop(1, col); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '700 64px Georgia, serif'; x.fillText(S.meta.name, 540, 140, 980);
    x.font = '34px Georgia, serif'; x.fillStyle = '#cbd5e1'; x.fillText(ev, 540, 200, 980);
    const lines = mode === 'history' ? (S.history || []).slice().reverse().slice(0, 8).map((q) => [q.edition + ' — ' + (q.champion || '—'), '#fde047']) : [['🥇 ' + nm(fr[0]), '#fde047'], ['🥈 ' + nm(fr[1]), '#e2e8f0'], ['🥉 ' + nm(fr[2]), '#fdba74']];
    x.font = '700 84px Georgia, serif'; if (mode === 'history') x.font = '700 54px Georgia, serif';
    lines.forEach(([t, c2], i) => { x.fillStyle = c2; x.fillText(t, 540, 420 + i * (mode === 'history' ? 110 : 220), 980); });
    x.fillStyle = '#e2e8f0'; x.font = '36px Georgia, serif'; x.fillText(p.signature || S.meta.organizer || '', 540, 1280, 980);
    const a = document.createElement('a'); a.download = 'palmares.png'; a.href = c.toDataURL('image/png'); a.click();
  };
  const q1 = document.getElementById('q1'), q2 = document.getElementById('q2');
  if (q1) UI.qr(q1, base + '/w/' + ID, 280);
  if (q2) UI.qr(q2, base + '/i/' + ID, 280);
})();
