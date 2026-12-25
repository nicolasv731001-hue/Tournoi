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
  const tabs = [['diplomas', 'Diplômes'], ['podium', 'Affiche podium'], ['qr', 'Affiche QR code'], ['sheets', 'Feuilles de match'], ['access', 'QR arbitres / co-animateurs'], ['report', 'Compte rendu'], ['history', 'Palmarès']];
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
      <div class="tx" style="font-size:4.5mm;margin-top:3mm">Arbitre : ${TP.refName(S, m) ? '<b>' + esc(TP.refName(S, m)) + '</b>' : '______________________'} &nbsp; Signatures capitaines : ______________ &nbsp; ______________</div></div>`).join('') || '<div class="empty">Aucun match.</div>';
  } else if (mode === 'history') {
    const hist = (S.history || []).slice().reverse();
    h = `<div class="pg"><div class="frame"></div><div class="lg">${esc(S.meta.logo || '🏆')}</div><h1 style="font-size:14mm">Palmarès</h1><div class="tx" style="color:#64748b">${esc(S.meta.name)}</div>${hist.length ? `<table class="sh" style="width:200mm;font-size:5.5mm"><thead><tr><th>Édition</th><th>🥇 Champion</th><th>🥈 2e</th><th>🥉 3e</th></tr></thead><tbody>${hist.map((x) => `<tr><td>${esc(x.edition)} <small>${esc(x.date || '')}</small></td><td><b>${esc(x.champion || '—')}</b></td><td>${esc(x.runnerUp || '—')}</td><td>${esc(x.third || '—')}</td></tr>`).join('')}</tbody></table>` : '<div class="tx">Aucune édition archivée (Contrôle → Données → Enregistrer cette édition).</div>'}</div>`;
  } else if (mode === 'access') {
    let K = (location.hash.match(/k=([A-Za-z0-9]+)/) || [])[1] || ''; try { K = K || localStorage.getItem('tp_token_' + ID) || ''; } catch (e) { /* */ }
    let ks = []; try { const rk = await fetch('/api/t/' + ID + '/keys', { headers: { 'X-Token': K }, cache: 'no-store' }); if (rk.ok) ks = (await rk.json()).keys || []; } catch (e) { /* */ }
    window.__acc = ks.map((k) => k.role === 'admin' ? base + '/c/' + ID + '#k=' + k.key : base + '/a/' + ID + '?k=' + k.key);
    h = ks.length ? ks.map((k, i) => `<div class="pg"><div class="frame"></div><div class="lg">${k.role === 'admin' ? '🎛️' : '🎽'}</div><h1>${k.role === 'admin' ? 'Co‑animateur' : 'Arbitre'}</h1><div class="tx">${esc(S.meta.name)}<br><b>${esc(k.label)}</b>${k.field != null ? ' · ' + esc(TP.fieldName(S, k.field)) : ''}${k.code ? '<br><span style="font-size:.8em">Code de reconnexion : <b style="letter-spacing:.15em">' + esc(k.code) + '</b></span>' : ''}</div><div class="qrp"><div class="qa" data-i="${i}"></div></div><div class="tx" style="font-size:4.5mm;color:#b91c1c">Personnel — ne pas diffuser</div></div>`).join('') : '<div class="empty" style="color:#111">Aucune clé arbitre ou co‑animateur (ou clé organisateur absente). Créez‑les dans l’onglet Partage, puis rouvrez cette page depuis l’écran de contrôle.</div>';
  } else if (mode === 'report') {
    document.head.insertAdjacentHTML('beforeend', '<style>@page{size:A4 portrait;margin:0}.pg.rep{width:210mm;height:297mm;justify-content:flex-start;padding:14mm 14mm 10mm;text-align:left;align-items:stretch}.rep h1{font-size:13mm;text-align:center;letter-spacing:.04em;margin:2mm 0}.rep h2{font-size:7mm;color:var(--c);margin:5mm 0 2mm;border-bottom:.6mm solid var(--c);padding-bottom:1mm;text-transform:none}.rep table{width:100%;border-collapse:collapse;font-size:3.6mm}.rep td,.rep th{padding:1.1mm 1.6mm;border-bottom:.2mm solid #e2e8f0;text-align:center}.rep th{background:#f1f5f9;font-size:3.2mm}.rep .l{text-align:left}.rep .awg{display:grid;grid-template-columns:1fr 1fr;gap:3mm}.rep .aw{border:.4mm solid #cbd5e1;border-radius:3mm;padding:3mm 4mm;background:#f8fafc}.rep .aw small{display:block;color:#64748b;font-size:3.2mm}.rep .aw b{display:block;font-size:5mm;margin:.6mm 0}.rep .aw span{font-size:3.6mm;color:#334155}.rep .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin:3mm 0}.rep .kp div{text-align:center;border:.4mm solid #cbd5e1;border-radius:3mm;padding:3mm}.rep .kp b{display:block;font-size:9mm;color:var(--c)}.rep .pd{display:flex;justify-content:center;align-items:flex-end;gap:4mm;margin:4mm 0}.rep .pd div{text-align:center;padding:4mm;border-radius:3mm 3mm 0 0;background:#f1f5f9;min-width:50mm;font-weight:700;font-size:5mm}.rep .pd .a{height:34mm;background:#fde68a}.rep .pd .b{height:26mm}.rep .pd .c{height:20mm;background:#fed7aa}.rep .ft{margin-top:auto;font-size:3.2mm;color:#64748b;text-align:center;padding-top:3mm}.rep .mr{padding:1.4mm 0;border-bottom:.2mm solid #e2e8f0;break-inside:avoid}.rep .mr .mh{font-size:3mm;color:#64748b}.rep .mr .ms{display:grid;grid-template-columns:1fr auto 1fr;gap:4mm;font-size:4.2mm;font-weight:700}.rep .mr .ms span:first-child{text-align:right}.rep .mr .ms span:nth-child(2){text-align:center;min-width:22mm;color:var(--c)}.rep .mr .mh{text-align:center}.rep .mr .mg{display:grid;grid-template-columns:1fr 1fr;gap:4mm;font-size:3.2mm;color:#334155}.rep .mr .mg div:first-child{text-align:right}.rep .mr .mg div:last-child{text-align:left}</style>');
    let soc = {}; try { const rs = await fetch('/api/t/' + ID + '/social', { cache: 'no-store' }); if (rs.ok) soc = await rs.json(); } catch (e) { /* */ }
    const st = TP.stats(S), sc = TP.scorers(S), tn = (id) => TP.tname(S, id), fmtN = (n) => String(n).replace('.', ',');
    const topG = sc.length ? sc.filter((x) => x.goals === sc[0].goals) : [];
    const per = Object.values(st.per).filter((r) => r.p);
    // gardiens : un seul gardien (G) déclaré par équipe → ses statistiques
    const gks = []; S.teams.forEach((t) => { const g = (t.players || []).filter((q) => q.gk); const r = st.per[t.id]; if (g.length === 1 && r && r.p) gks.push({ name: g[0].name, team: t.id, ga: r.ga, p: r.p, cs: r.cs, avg: r.ga / r.p }); });
    gks.sort((a, b) => a.avg - b.avg || b.cs - a.cs);
    const bestD = per.length ? per.slice().sort((a, b) => a.ga / a.p - b.ga / b.p || b.cs - a.cs)[0] : null;
    const cardsBy = {}; S.matches.forEach((m) => (m.events || []).forEach((q) => { if (q.type !== 'yellow' && q.type !== 'red') return; const id = q.side === 'a' ? m.a : m.b; if (!id) return; cardsBy[id] = (cardsBy[id] || 0) + (q.type === 'red' ? 3 : 1); }));
    const fair = per.map((r) => ({ id: r.id, pts: cardsBy[r.id] || 0, p: r.p })).sort((a, b) => a.pts - b.pts || b.p - a.p);
    const fairBest = fair.length ? fair.filter((x) => x.pts === fair[0].pts) : [];
    const unb = per.filter((r) => r.l === 0 && r.p >= 2), mostW = per.length ? per.slice().sort((a, b) => b.w - a.w || b.gf - a.gf)[0] : null;
    const mt = (x) => x ? `${TP.sideName(S, x.m, 'a')} ${TP.effScore(x.m, S).join('–')} ${TP.sideName(S, x.m, 'b')}` : '';
    const mv = {}; Object.values(soc.mvp || {}).forEach((o) => o.list.forEach((q) => { const k = q.pid; mv[k] = mv[k] || { name: q.name, team: q.team, n: 0, titles: 0 }; mv[k].n += q.n; })); Object.values(soc.mvp || {}).forEach((o) => { if (o.list[0] && mv[o.list[0].pid]) mv[o.list[0].pid].titles++; });
    const mvp = Object.values(mv).sort((a, b) => b.titles - a.titles || b.n - a.n)[0];
    const pb = (soc.board || [])[0];
    const aw = (ic, label, main, sub) => main ? `<div class="aw"><small>${ic} ${esc(label)}</small><b>${esc(main)}</b><span>${esc(sub || '')}</span></div>` : '';
    const awards = [
      aw('🏆', 'Champion', fr[0] ? nm(fr[0]) : '', fr[1] ? 'Finaliste : ' + nm(fr[1]) : ''),
      aw('⚽', 'Meilleur buteur', topG.length ? topG.map((x) => x.player).join(' / ') : '', topG.length ? `${topG[0].goals} but(s)${topG.length === 1 ? ' · ' + tn(topG[0].team) : ' (ex æquo)'}` : ''),
      gks.length ? aw('🧤', 'Meilleur gardien', gks[0].name, `${tn(gks[0].team)} · ${gks[0].ga} but(s) encaissé(s) en ${gks[0].p} match(s) · ${gks[0].cs} sans encaisser`) : aw('🧤', 'Meilleure défense', bestD ? tn(bestD.id) : '', bestD ? `${bestD.ga} but(s) encaissé(s) en ${bestD.p} match(s) · ${bestD.cs} sans encaisser` : ''),
      S.settings.cards ? aw('🤝', 'Équipe la plus fair-play', fairBest.length ? fairBest.slice(0, 3).map((x) => tn(x.id)).join(' / ') : '', fairBest.length ? (fairBest[0].pts === 0 ? 'Aucun carton' : fairBest[0].pts + ' point(s) de pénalité') : '') : '',
      aw('🔥', 'Meilleure attaque', st.attack ? tn(st.attack.id) : '', st.attack ? st.attack.gf + ' but(s) marqué(s)' : ''),
      aw('🏅', 'Plus de victoires', mostW ? tn(mostW.id) : '', mostW ? mostW.w + ' victoire(s) en ' + mostW.p + ' match(s)' : ''),
      aw('🛡️', unb.length > 1 ? 'Équipes invaincues' : 'Équipe invaincue', unb.length ? unb.slice(0, 3).map((r) => tn(r.id)).join(' / ') : '', ''),
      aw('💥', 'Plus large victoire', st.big && st.big.diff > 0 ? 'écart de ' + st.big.diff : '', st.big && st.big.diff > 0 ? mt(st.big) : ''),
      aw('🎆', 'Match le plus prolifique', st.high ? st.high.total + ' buts' : '', st.high ? mt(st.high) : ''),
      aw('⭐', 'Joueur du tournoi (vote du public)', mvp ? mvp.name : '', mvp ? `${tn(mvp.team)} · ${mvp.titles} titre(s) de joueur du match, ${mvp.n} vote(s)` : ''),
      aw('🔮', 'Meilleur pronostiqueur', pb ? pb.name : '', pb ? pb.pts + ' pts' : '')
    ].filter(Boolean).join('');
    const rowsOf = (rs) => rs.map((r, i) => `<tr><td>${i + 1}</td><td class="l">${esc(tn(r.id))}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('');
    const tbl = (title, rs) => `<h2>${esc(title)}</h2><table><thead><tr><th>#</th><th class="l">Équipe</th><th>J</th><th>G</th><th>N</th><th>P</th><th>BP</th><th>BC</th><th>Diff</th><th>Pts</th></tr></thead><tbody>${rowsOf(rs)}</tbody></table>`;
    const tables = S.swiss ? tbl('Classement (système suisse)', TP.swissRank(S)) : S.groups.map((g, gi) => tbl(g.name, TP.groupRank(S, gi))).join('');
    const done = S.matches.filter((m) => m.status === 'done' && !m.bye && m.a && m.b).sort(TP.sortByTime);
    const evl = (m, side) => (m.events || []).filter((q) => q.side === side && q.type === 'goal').map((q) => `${esc(q.player || 'but')}${q.min != null ? ' ' + q.min + '′' : ''}${(q.pts || 1) > 1 ? ' (' + q.pts + ' pts)' : ''}`);
    const crd = (m, side) => (m.events || []).filter((q) => q.side === side && (q.type === 'yellow' || q.type === 'red')).map((q) => `${q.type === 'red' ? '🟥' : '🟨'} ${esc(q.player || '')}${q.min != null ? ' ' + q.min + '′' : ''}`);
    const mblock = (m) => { const e = TP.effScore(m, S), side = (s) => [evl(m, s).length ? '⚽ ' + evl(m, s).join(', ') : '', crd(m, s).join(', ')].filter(Boolean).join('<br>');
      const has = side('a') || side('b') || (m.sets && m.sets.length) || m.forfeit || m.note;
      return { cost: has ? 2.3 : 1.4, html: `<div class="mr"><div class="mh">${esc(TP.matchLabel(S, m))}${m.t != null ? ' · ' + esc(TP.fmtT(m.t)) : ''}${(S.settings.fields || []).length > 1 && m.field != null ? ' · ' + esc(TP.fieldName(S, m.field)) : ''}</div><div class="ms"><span>${esc(TP.sideName(S, m, 'a'))}</span><span>${e[0]} – ${e[1]}${m.pa != null && m.pb != null ? ' <small>(tab ' + m.pa + '–' + m.pb + ')</small>' : ''}</span><span>${esc(TP.sideName(S, m, 'b'))}</span></div>${m.sets && m.sets.length ? `<div class="mh" style="text-align:center">Sets : ${m.sets.map((q) => q.join('-')).join(' · ')}</div>` : ''}${m.forfeit ? '<div class="mh" style="text-align:center">Forfait</div>' : ''}${side('a') || side('b') ? `<div class="mg"><div>${side('a')}</div><div>${side('b')}</div></div>` : ''}</div>` }; };
    const chunks = []; let cur = [], acc = 0;
    done.forEach((m) => { const b = mblock(m); if (acc + b.cost > 27) { chunks.push(cur); cur = []; acc = 0; } cur.push(b.html); acc += b.cost; });
    if (cur.length) chunks.push(cur);
    const head = (t) => `<h1>${esc(t)}</h1>`;
    const foot = (n) => `<div class="ft">${esc(S.meta.name)} · compte rendu · page ${n}</div>`;
    const spons = (S.display.sponsors || []).filter((x) => !TP.safeLogo(x) || !/^data:/.test(x));
    let pn = 1;
    h = `<div class="pg rep"><div class="frame"></div><div style="text-align:center"><div class="lg" style="font-size:16mm">${esc(S.meta.logo || '🏆')}</div>${head(S.meta.name)}<div class="tx" style="margin:0 auto;color:#475569">Compte rendu du tournoi${ev ? ' · ' + esc(ev) : ''}</div></div>
      <div class="kp"><div><b>${S.teams.length}</b>équipes</div><div><b>${st.played}</b>matchs joués</div><div><b>${st.goals}</b>${esc(((TP.SPORTS[S.meta.sport] || {}).unit || 'but') + 's')} marqués</div><div><b>${fmtN(st.avg)}</b>par match</div></div>
      ${fr.length >= 3 ? `<h2>Podium</h2><div class="pd"><div class="b">🥈<br>${esc(nm(fr[1]))}</div><div class="a">🥇<br>${esc(nm(fr[0]))}</div><div class="c">🥉<br>${esc(nm(fr[2]))}</div></div>` : fr.length ? `<h2>Vainqueur</h2><div class="pd"><div class="a">🥇<br>${esc(nm(fr[0]))}</div></div>` : ''}
      <h2>Distinctions</h2><div class="awg">${awards}</div>${foot(pn++)}</div>
    <div class="pg rep"><div class="frame"></div>${head('Classements')}${fr.length ? `<h2>Classement final</h2><table><tbody>${fr.slice(0, 16).map((x) => `<tr><td style="width:16mm"><b>${esc(x.label)}</b></td><td class="l">${esc(nm(x))}</td></tr>`).join('')}</tbody></table>` : ''}${tables}${foot(pn++)}</div>
    ${chunks.map((ch, i) => `<div class="pg rep"><div class="frame"></div>${head(i ? 'Résultats détaillés (suite)' : 'Résultats détaillés')}${i ? '' : '<div class="tx" style="font-size:3.4mm;color:#64748b;max-width:none">Score et buteurs de chaque match.</div>'}${ch.join('')}${foot(pn++)}</div>`).join('')}
    <div class="pg rep"><div class="frame"></div>${head('Buteurs et statistiques')}<h2>Meilleurs buteurs</h2>${sc.length ? `<table><thead><tr><th>#</th><th class="l">Joueur</th><th class="l">Équipe</th><th>Buts</th></tr></thead><tbody>${sc.slice(0, 12).map((x, i) => `<tr><td>${i + 1}</td><td class="l">${esc(x.player)}</td><td class="l">${esc(tn(x.team))}</td><td><b>${x.goals}</b></td></tr>`).join('')}</tbody></table>` : '<p>Aucun buteur enregistré.</p>'}
      <h2>Discipline</h2><p>${st.yellow} carton(s) jaune(s) · ${st.red} carton(s) rouge(s)</p>${gks.length ? `<h2>Gardiens</h2><table><thead><tr><th class="l">Gardien</th><th class="l">Équipe</th><th>Matchs</th><th>Encaissés</th><th>Sans encaisser</th></tr></thead><tbody>${gks.slice(0, 8).map((q) => `<tr><td class="l">${esc(q.name)}</td><td class="l">${esc(tn(q.team))}</td><td>${q.p}</td><td>${q.ga}</td><td>${q.cs}</td></tr>`).join('')}</tbody></table>` : '<p style="color:#64748b">Astuce : indiquez « (G) » après le nom d’un gardien dans l’onglet Équipes pour obtenir le meilleur gardien.</p>'}
      ${S.settings.cards ? `<h2>Fair-play</h2><table><thead><tr><th class="l">Équipe</th><th>Pénalité</th></tr></thead><tbody>${fair.slice(0, 10).map((x) => `<tr><td class="l">${esc(tn(x.id))}</td><td>${x.pts}</td></tr>`).join('')}</tbody></table>` : ''}${foot(pn++)}</div>`
      + `<div class="pg rep"><div class="frame"></div>${head('Remerciements')}<div class="tx" style="max-width:none;margin:8mm 0">Merci aux joueuses et joueurs, aux équipes, aux arbitres, aux bénévoles et au public pour cette belle journée${S.meta.organizer ? '. L’organisation : ' + esc(S.meta.organizer) : ''}.</div>${spons.length ? `<h2>Nos partenaires</h2><div class="tx">${spons.map(esc).join(' · ')}</div>` : ''}<div class="sg" style="margin-top:auto">${esc(p.signature || S.meta.organizer || '')}</div>${foot(pn++)}</div>`;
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
  document.querySelectorAll('.qa').forEach((e) => UI.qr(e, window.__acc[+e.dataset.i], 280));
})();
