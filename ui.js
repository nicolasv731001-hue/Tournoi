/* Tournoi Pro — rendu partagé (contrôle, affichage, spectateurs, rapport) + connexion temps réel */
(function () {
  'use strict';
  const { esc, fmtT } = TP;
  const UI = (window.UI = {});

  UI.fmtPts = (v) => String(Math.round(v * 100) / 100);

  UI.tm = (S, id, ph) => {
    const t = TP.team(S, id);
    if (!t) return `<span class="tm ph"><span class="nm">${esc(ph || 'À déterminer')}</span></span>`;
    const lg = TP.safeLogo(t.logo);
    return `<span class="tm">${lg ? `<img class="tlogo" src="${esc(lg)}" alt="">` : `<i class="dot" style="background:${TP.safeColor(t.color)}"></i>`}<span class="nm">${esc(t.name)}</span></span>`;
  };
  UI.sideTm = (S, m, side) => {
    const id = side === 'a' ? m.a : m.b;
    return id ? UI.tm(S, id) : `<span class="tm ph"><span class="nm">${esc(TP.sideName(S, m, side))}</span></span>`;
  };

  UI.activeAnnouncements = (S, now) => (S.announcements || []).filter((a) => !a.ttl || now - a.ts < a.ttl * 1000).sort((a, b) => b.ts - a.ts);

  // Carte de match
  UI.mc = (S, m, o) => {
    o = o || {};
    const now = o.now || Date.now(), e = TP.effScore(m, S), x = S.settings;
    const cls = m.status === 'live' ? 'live' : m.status === 'done' ? 'done' : 'sched';
    const field = x.fields && x.fields.length > 1 && m.field != null ? TP.fieldName(S, m.field) : '';
    const meta = [m.t != null && m.status !== 'done' ? fmtT(m.t) : '', field].filter(Boolean).join(' · ');
    let mid, wa = '', wb = '';
    if (m.status === 'scheduled') mid = `<div class="vs">${m.t != null ? fmtT(m.t) : 'vs'}</div>`;
    else {
      mid = `<div class="sc"><b>${e[0]}</b><i>–</i><b>${e[1]}</b></div>`;
      if (m.status === 'done') { if (e[0] > e[1]) { wa = 'w'; wb = 'l'; } else if (e[1] > e[0]) { wb = 'w'; wa = 'l'; } }
    }
    let extra = '';
    if (m.status === 'live') {
      const pl = TP.periodLabel(S, m.clock.period);
      extra = `<div class="clk"><span class="pulse"></span><span data-clk="${m.id}">${TP.clockText(S, m, now)}</span>${pl ? `<small>${esc(pl)}</small>` : ''}${m.clock.run ? '' : '<small>⏸</small>'}</div>`;
    } else if (m.status === 'done') {
      const bits = [];
      if (m.forfeit) bits.push('Forfait');
      if (m.pa != null && m.pb != null) bits.push(`tab ${m.pa}–${m.pb}`);
      const t = m.tie ? TP.tie(S, m.tie) : null;
      if (t && t.legs > 1 && t.agg) bits.push(`Total ${t.agg[0]}–${t.agg[1]}`);
      if (bits.length) extra = `<div class="sub">${esc(bits.join(' · '))}</div>`;
    }
    const fav = o.follow && (o.follow.includes(m.a) || o.follow.includes(m.b)) ? ' fav' : '';
    return `<div class="mc ${cls}${fav}" data-m="${m.id}"><div class="mc-h"><span>${esc(TP.matchLabel(S, m))}</span><span>${esc(meta)}</span></div><div class="mc-b"><div class="side a ${wa}">${UI.sideTm(S, m, 'a')}</div>${mid}<div class="side b ${wb}">${UI.sideTm(S, m, 'b')}</div></div>${extra}</div>`;
  };

  UI.tick = (root, S, now) => {
    root.querySelectorAll('[data-clk]').forEach((el) => { const m = TP.match(S, el.dataset.clk); if (m) el.textContent = TP.clockText(S, m, now); });
  };

  // Tableau de classement
  UI.standings = (S, rows, o) => {
    o = o || {};
    const x = S.settings, draw = x.allowDraw, swiss = !!S.swiss;
    const follow = o.follow || [];
    const head = `<tr><th>#</th><th class="tn">Équipe</th><th>J</th><th>V</th>${draw ? '<th>N</th>' : ''}<th>D</th><th>+/−</th>${swiss ? '<th title="Buchholz">Bu</th>' : ''}<th>Pts</th></tr>`;
    const body = rows.map((r) => {
      const cls = [o.qual && r.rank <= o.qual ? 'q' : o.wild && o.qual && r.rank <= o.qual + o.wild ? 'w' : '', follow.includes(r.id) ? 'me' : ''].join(' ').trim();
      return `<tr class="${cls}" data-t="${r.id}"><td class="pos">${r.rank}</td><td class="tn">${UI.tm(S, r.id)}${r.live ? '<i class="lv"></i>' : ''}</td><td>${r.p}</td><td>${r.w}</td>${draw ? `<td>${r.d}</td>` : ''}<td>${r.l}</td><td>${r.diff > 0 ? '+' : ''}${r.diff}</td>${swiss ? `<td>${UI.fmtPts(r.buch)}</td>` : ''}<td class="pts">${UI.fmtPts(r.pts)}</td></tr>`;
    }).join('');
    return `<table class="st"><thead>${head}</thead><tbody>${body}</tbody></table>`;
  };

  UI.standingsLegend = (S) => {
    const x = S.settings;
    if (!(x.format === 'groups' && x.koEnabled)) return '';
    return `<div class="legend"><span><i style="background:var(--ok)"></i>Qualifié${x.qualPerGroup > 1 ? 's' : ''}</span>${x.wildcards ? '<span><i style="background:var(--warn)"></i>Repêchage possible</span>' : ''}${x.liveStandings ? '<span><i style="background:var(--live);border-radius:50%"></i>Match en cours (provisoire)</span>' : ''}</div>`;
  };

  // Bloc « tous les classements » (poules / championnat / suisse)
  UI.allStandings = (S, o) => {
    o = o || {};
    const x = S.settings;
    if (S.swiss) return `<div class="card">${UI.standings(S, TP.swissRank(S), o)}</div>`;
    if (!S.groups.length) return '';
    return S.groups.map((g, gi) => `<div class="card"><h3>${esc(g.name)}</h3>${UI.standings(S, TP.groupRank(S, gi), Object.assign({}, o, { qual: x.koEnabled && x.format === 'groups' ? x.qualPerGroup : 0, wild: x.wildcards ? 1 : 0 }))}</div>`).join('') + UI.standingsLegend(S);
  };

  // Tableau final
  const tieSide = (S, t, side) => {
    const id = side === 'a' ? t.ta : t.tb;
    if (id) return UI.tm(S, id);
    if (t.bye && side === 'b') return '<span class="tm ph"><span class="nm">Exempt</span></span>';
    return `<span class="tm ph"><span class="nm">${esc(TP.srcLabel(S, side === 'a' ? t.srcA : t.srcB))}</span></span>`;
  };
  UI.tieCard = (S, t, o) => {
    o = o || {};
    const ms = S.matches.filter((m) => m.tie === t.id).sort((a, b) => a.leg - b.leg);
    const m0 = ms[0];
    const info = m0 && m0.t != null && m0.status === 'scheduled' ? fmtT(m0.t) : t.status === 'live' ? '● En cours' : t.status === 'tiebreak' ? 'Départage' : '';
    const sc = (side) => {
      if (!t.agg || t.bye) return '';
      const v = side === 'a' ? t.agg[0] : t.agg[1];
      let s = `<b>${v}</b>`;
      const last = ms[ms.length - 1];
      if (last && last.pa != null && last.pb != null) { const pa = last.a === t.ta ? last.pa : last.pb, pb = last.a === t.ta ? last.pb : last.pa; s = `<b>${v}<small style="font-weight:500"> (${side === 'a' ? pa : pb})</small></b>`; }
      return s;
    };
    const cls = (side) => (t.winner ? ((side === 'a' ? t.ta : t.tb) === t.winner ? 'win' : 'lose') : '');
    const click = o.click ? ` data-tie="${t.id}" style="cursor:pointer"` : '';
    return `<div class="tie ${t.status}"${click}><div class="tie-h"><span>${esc(t.name)}</span><span>${esc(info)}</span></div><div class="tl ${cls('a')}">${tieSide(S, t, 'a')}${sc('a')}</div><div class="tl ${cls('b')}">${tieSide(S, t, 'b')}${sc('b')}</div></div>`;
  };
  UI.bracket = (S, o) => {
    const ties = (S.ties || []).filter((t) => !t.voidW && t.status !== 'void');
    if (!ties.length) return '<div class="empty"><b>🏆</b>La phase finale n’est pas encore générée.</div>';
    const cols = (list, title) => {
      if (!list.length) return '';
      const R = Math.max(...list.map((t) => t.round)) + 1;
      let h = (title ? `<h4 class="br-t">${title}</h4>` : '') + '<div class="br">';
      for (let r = 0; r < R; r++) {
        const col = list.filter((t) => t.round === r);
        if (!col.length) continue;
        h += `<div class="br-col"><h5>${esc(col[0].name.replace(/( ·)? \d+$/, '').replace(/ · \d+$/, ''))}${col.length > 1 && !col[0].br ? 's' : (col.length > 1 && col[0].br === 'W' ? 's' : '')}</h5>${col.map((t) => UI.tieCard(S, t, o)).join('')}</div>`;
      }
      return h + '</div>';
    };
    let html;
    if (S.settings.koType === 'double' || ties.some((t) => t.br)) {
      html = cols(ties.filter((t) => t.br === 'W'), 'Tableau principal') + cols(ties.filter((t) => t.br === 'L'), 'Tableau des perdants') + cols(ties.filter((t) => t.br === 'G'), 'Grande finale');
      return html;
    }
    const main = ties.filter((t) => t.kind === 'main');
    html = cols(main, '');
    const extra = ties.filter((t) => t.kind !== 'main');
    if (extra.length) html += `<div class="br-extra">${extra.map((t) => UI.tieCard(S, t, o)).join('')}</div>`;
    return html;
  };

  UI.finalRanking = (S) => {
    const fr = TP.finalRanking(S);
    if (!fr.length) return '';
    const medal = { '1er': '🥇', '2e': '🥈', '3e': '🥉' };
    return `<table class="st"><tbody>${fr.map((r) => `<tr><td class="pos" style="width:4.5em">${medal[r.label] || ''} ${esc(r.label)}</td><td class="tn">${r.ids.map((id) => UI.tm(S, id)).join(' &nbsp; ')}</td></tr>`).join('')}</tbody></table>`;
  };

  UI.scorers = (S, n) => {
    const l = TP.scorers(S).slice(0, n || 10);
    if (!l.length) return '<div class="empty">Aucun buteur renseigné pour l’instant.</div>';
    return `<table class="st"><thead><tr><th>#</th><th class="tn">Joueur</th><th>Pts</th></tr></thead><tbody>${l.map((s, i) => `<tr><td class="pos">${i + 1}</td><td class="tn"><b>${esc(s.player)}</b> <small>${UI.tm(S, s.team)}</small></td><td class="pts">${s.goals}</td></tr>`).join('')}</tbody></table>`;
  };


  /* ---------- Statistiques & palmarès ---------- */
  UI.statsHtml = (S) => {
    const st = TP.stats(S);
    if (!st.played) return '<div class="empty">Les statistiques apparaîtront après les premiers matchs terminés.</div>';
    const tile = (v, l) => `<div class="stt"><b>${esc(v)}</b><small>${esc(l)}</small></div>`;
    const mt = (x) => x ? `${esc(TP.sideName(S, x.m, 'a'))} ${TP.effScore(x.m, S).join('–')} ${esc(TP.sideName(S, x.m, 'b'))}` : '';
    let h = `<div class="stats">${tile(st.played, 'matchs joués')}${tile(st.goals, 'buts / points')}${tile(st.avg, 'par match')}${S.settings.cards ? tile(st.yellow, '🟨 jaunes') + tile(st.red, '🟥 rouges') : ''}</div><div class="card" style="margin-top:.6em"><table class="st"><tbody>`;
    if (st.attack) h += `<tr><td>Meilleure attaque</td><td class="tn">${UI.tm(S, st.attack.id)}</td><td class="pts">${st.attack.gf}</td></tr>`;
    if (st.defense) h += `<tr><td>Meilleure défense</td><td class="tn">${UI.tm(S, st.defense.id)}</td><td class="pts">${st.defense.ga}</td></tr>`;
    if (st.big && st.big.diff > 0) h += `<tr><td>Plus large victoire</td><td class="tn" colspan="2">${mt(st.big)}</td></tr>`;
    if (st.high) h += `<tr><td>Match le plus prolifique</td><td class="tn" colspan="2">${mt(st.high)}</td></tr>`;
    return h + '</tbody></table></div>';
  };
  UI.historyHtml = (S) => {
    const l = (S.history || []).slice().reverse();
    if (!l.length) return '<div class="empty"><b>📜</b>Pas encore d’éditions précédentes.</div>';
    return `<table class="st"><thead><tr><th>Édition</th><th class="tn">Champion</th><th class="tn">2e</th><th class="tn">3e</th></tr></thead><tbody>${l.map((h) => `<tr><td class="pos">${esc(h.edition)}<br><small>${esc(h.date || '')}</small></td><td class="tn"><b>🥇 ${esc(h.champion || '—')}</b></td><td class="tn">${esc(h.runnerUp || '—')}</td><td class="tn">${esc(h.third || '—')}</td></tr>`).join('')}</tbody></table>`;
  };

  /* ---------- QR code ---------- */
  UI.baseUrl = (S) => ((S && S.meta && S.meta.publicUrl) || location.origin).replace(/\/+$/, '');
  UI.qr = (el, text, size) => {
    el.innerHTML = '';
    if (!window.QRCode) { el.innerHTML = `<div style="color:#000;font:600 .9rem sans-serif;padding:.5em;line-height:1.3;word-break:break-all">${esc(text)}</div>`; return; }
    try { new QRCode(el, { text, width: size || 220, height: size || 220, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M }); } catch (e) { el.textContent = text; }
  };

  /* ---------- Toasts ---------- */
  UI.toast = (msg, kind, ms) => {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), ms || 3500);
  };

  /* ---------- Connexion temps réel (spectateurs, affichage, copie de contrôle) ---------- */
  UI.connect = (o) => {
    let es = null, rev = 0, skew = 0, state = null, closed = false, errs = 0;
    const net = { now: () => Date.now() + skew, get state() { return state; }, get rev() { return rev; }, close: () => { closed = true; if (es) es.close(); } };
    const setTime = (t) => { if (t) skew = t - Date.now(); };
    const status = (s) => o.onStatus && o.onStatus(s);
    async function refetch() {
      try {
        const r = await fetch(`/api/t/${o.id}`, { cache: 'no-store' });
        if (r.status === 404) return o.onGone && o.onGone();
        const d = await r.json();
        setTime(d.serverTime); rev = d.rev; state = TP.hydrate(d.state);
        o.onState(state, 'full', {});
        if (d.presence && o.onPresence) o.onPresence(d.presence);
      } catch (e) { /* le flux se reconnectera */ }
    }
    function open() {
      if (closed) return;
      es = new EventSource(`/api/t/${o.id}/stream?role=${o.role || 'watch'}`);
      es.onopen = () => { errs = 0; status('on'); };
      es.addEventListener('state', (e) => {
        const d = JSON.parse(e.data);
        setTime(d.serverTime); rev = d.rev; state = TP.hydrate(d.state);
        status('on');
        o.onState(state, 'full', {});
        if (d.presence && o.onPresence) o.onPresence(d.presence);
      });
      es.addEventListener('patch', (e) => {
        const d = JSON.parse(e.data);
        setTime(d.serverTime);
        if (!state || d.base !== rev) return refetch();
        rev = d.rev; TP.patch(state, d.patch);
        o.onState(state, 'patch', d);
      });
      es.addEventListener('presence', (e) => o.onPresence && o.onPresence(JSON.parse(e.data)));
      es.addEventListener('social', (e) => o.onSocial && o.onSocial(JSON.parse(e.data)));
      es.addEventListener('inbox', (e) => o.onInbox && o.onInbox(JSON.parse(e.data)));
      es.addEventListener('gone', () => o.onGone && o.onGone());
      es.onerror = () => {
        status('off');
        if (++errs >= 2) fetch(`/api/t/${o.id}`, { cache: 'no-store' }).then((r) => { if (r.status === 404) { net.close(); o.onGone && o.onGone(); } }).catch(() => {});
      };
    }
    open();
    net.refetch = refetch;
    return net;
  };

  UI.setAccent = (S) => {
    const c = TP.safeColor(S.meta.accent);
    document.documentElement.style.setProperty('--acc', c);
    document.documentElement.style.setProperty('--acc2', c);
  };
})();
