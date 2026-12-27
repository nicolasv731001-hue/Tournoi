/* control.js — partie 5/6 : Onglets Affichage, Partage, Demandes, accès (arbitres, co-animateurs, capitaines).
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
  /* ============ Onglet : Affichage ============ */
  function tabDisplay() {
    const d = S.display, u = UI.baseUrl(S) + '/d/' + ID;
    const cur = d.mode === 'auto' ? 'auto' : d.mode === 'pin' ? 'pin' : 'match';
    const lives = S.matches.filter((m) => !m.bye && m.a && m.b).sort(TP.sortByTime);
    return `<h2 class="sec">📺 Écran d’affichage <small class="mut">second écran / vidéoprojecteur</small></h2>
    <div class="grid g2">
      <div class="card"><h3>Ce qui est affiché</h3>
        <div class="seg" style="margin-bottom:.8em"><button class="${cur === 'auto' ? 'on' : ''}" data-a="scene" data-v="auto">🔄 Défilement auto</button><button class="${cur === 'pin' ? 'on' : ''}" data-a="scene" data-v="${d.scene || 'live'}">📌 Écran fixe</button><button class="${cur === 'match' ? 'on' : ''}" data-a="pinMatchPick">🎯 Match plein écran</button></div>
        ${sel('display.scene', 'Écran fixe', Object.entries(SCENES))}
        ${fld('Match plein écran', `<select data-p="display.pinMatch" data-t="str" data-h="pinmode"><option value="">–</option>${lives.map((m) => `<option value="${m.id}" ${d.pinMatch === m.id ? 'selected' : ''}>${esc(TP.fmtT(m.t))} · ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</option>`).join('')}</select>`, 'Choisir un match le passe en plein écran.')}
        <h3 style="margin-top:1em">Défilement automatique</h3>
        ${Object.entries(SCENES).filter(([k]) => k !== 'podium').map(([k, l]) => chk('display.scenes.' + k, l)).join('')}
        ${num('display.sceneSec', 'Durée par écran (secondes)', { min: 4, max: 120 })}
        ${chk('display.liveFirst', 'Revenir au direct entre chaque écran quand un match est en cours')}
        ${num('display.perPage', 'Lignes par page (listes)', { min: 3, max: 30 })}
      </div>
      <div class="card"><h3>Apparence & animations</h3>
        ${sel('display.theme', 'Thème', THEMES)}
        ${fld('Taille du texte', `<input type="range" min="0.6" max="1.6" step="0.05" data-p="display.scale" data-t="float" value="${d.scale}">`)}
        ${chk('display.showQR', 'Petit QR code en permanence (coin de l’écran)')}
        ${chk('display.ticker', 'Bandeau d’annonces et derniers résultats')}
        ${chk('display.showClock', 'Afficher l’heure')}
        ${chk('display.goalOverlay', 'Animation plein écran à chaque but / fin de match')}
        ${num('display.overlaySec', 'Durée de l’animation (secondes)', { min: 2, max: 20 })}
        ${area('display.message', 'Message plein écran (écran « Message »)', { rows: 3, ph: 'Bienvenue ! Pause déjeuner jusqu’à 13h30…' })}
        ${num('display.sponsorSec', 'Durée d’affichage de chaque partenaire (secondes)', { min: 2, max: 60 })}
        ${sponsorStats()}
        ${chk('display.sponsorBand', 'Bandeau de partenaires qui défile en bas de l’écran (en permanence)')}
        ${num('display.sponsorBandSec', 'Vitesse du défilement : secondes par partenaire (plus petit = plus rapide)', { min: 2, max: 20 })}
        ${chk('public.showSponsors', 'Afficher aussi le bandeau défilant sur le téléphone des spectateurs')}
        ${sponsorEditor()}
        ${imageTool()}
        <div class="row"><button class="btn" data-a="fx">🎉 Lancer des confettis</button><button class="btn" data-a="flash">⚡ Message éclair</button></div>
      </div>
    </div>
    <div class="card" style="margin-top:1em"><div class="row"><h3 style="margin:0">Aperçu</h3><span class="sp"></span><a class="btn sm" href="/d/${ID}" target="_blank">Ouvrir en plein écran ↗</a><button class="btn sm" data-a="copy" data-v="${esc(u)}">Copier le lien</button></div><div class="prev" id="prev" style="margin-top:.7em"></div></div>`;
  }
  HOOK.pinmode = (s, v) => { if (v) s.display.mode = 'match'; };
  A.pinMatchPick = () => { const sel0 = $('[data-p="display.pinMatch"]'); if (S.display.pinMatch) mutate((s) => { s.display.mode = 'match'; }); else { UI.toast('Choisissez d’abord un match dans la liste', 'warn'); if (sel0) sel0.focus(); } };
  A.fx = () => mutate((s) => { s.event = { id: TP.uid('e'), type: 'fx', fx: 'confetti', ts: now() }; }, { noHist: true });
  A.flash = async () => { const v = await ask('Message éclair', 'Texte affiché 6 secondes en plein écran', ''); if (!v) return; mutate((s) => { s.event = { id: TP.uid('e'), type: 'flash', ts: now(), title: v, sub: '' }; }, { noHist: true }); };
  A.copy = (d) => { (navigator.clipboard ? navigator.clipboard.writeText(d.v) : Promise.reject()).then(() => UI.toast('Lien copié', 'ok'), () => { prompt('Copiez le lien :', d.v); }); };
  function mountPreview() {
    const box = $('#prev'); if (!box) return;
    const f = document.createElement('iframe');
    f.src = '/d/' + ID + '?preview=1'; f.setAttribute('loading', 'lazy');
    box.appendChild(f);
    const fit = () => { f.style.transform = `scale(${box.clientWidth / 1280})`; };
    fit(); new ResizeObserver(fit).observe(box);
  }

  /* ============ Onglet : Partage ============ */
  function tabShare() {
    const base = UI.baseUrl(S), w = `${base}/w/${ID}`, d = `${base}/d/${ID}`, c = `${location.origin}/c/${ID}#k=${token}`, r = `${base}/r/${ID}`;
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
    return `${closeCard()}<h2 class="sec">🔗 Partage</h2>
    ${local ? `<div class="stage done" style="margin-bottom:1em"><div><b>⚠ Vous êtes sur « ${esc(location.hostname)} »</b><br><small>Les téléphones des spectateurs ne pourront pas ouvrir cette adresse. ${lanInfo && lanInfo.lan.length ? 'Utilisez l’adresse réseau local ci-dessous (même Wi‑Fi) ou publiez l’appli sur Render.' : 'Publiez l’appli sur Internet (Render) ou connectez-vous via l’adresse réseau de l’ordinateur.'}</small></div>${(lanInfo ? lanInfo.lan : []).map((u) => `<button class="btn sm" data-a="setBase" data-v="${esc(u)}">Utiliser ${esc(u)}</button>`).join('')}</div>` : ''}
    <div class="grid g2">
      <div class="card" style="text-align:center"><h3>📱 Spectateurs</h3><div class="qrbox" id="qrW"></div><p style="margin:.6em 0 .2em"><b>${esc(w)}</b></p><small class="mut">Code : <b>${ID}</b></small><div class="row" style="justify-content:center;margin-top:.7em"><button class="btn sm" data-a="copy" data-v="${esc(w)}">Copier</button><button class="btn sm" data-a="poster">🖨️ Imprimer l’affiche</button></div></div>
      <div class="card"><h3>📺 Écran d’affichage</h3><p class="mut">À ouvrir sur le second écran / vidéoprojecteur, en plein écran (touche F11).</p><p style="margin:.5em 0;word-break:break-all"><b>${esc(d)}</b></p><div class="row"><a class="btn pri" href="/d/${ID}" target="_blank">Ouvrir ↗</a><button class="btn" data-a="copy" data-v="${esc(d)}">Copier le lien</button></div><p style="margin-top:.6em">${pres.display ? `<span class="chip ok">${pres.display} écran(s) connecté(s)</span>` : '<span class="chip">Aucun écran connecté</span>'}</p>
        <hr style="border:0;border-top:1px solid var(--line);margin:1em 0">
        <h3>🎛️ Lien de contrôle <small class="mut">(secret)</small></h3><p class="mut">Pour piloter depuis un second appareil (tablette d’arbitre, téléphone). Quiconque a ce lien peut tout modifier.</p><div class="row"><button class="btn" data-a="copy" data-v="${esc(c)}">Copier le lien de contrôle</button></div>
        <hr style="border:0;border-top:1px solid var(--line);margin:1em 0">
        <h3>🖨️ Rapport imprimable</h3><div class="row"><a class="btn" href="/r/${ID}" target="_blank">Planning, résultats & classements ↗</a></div></div>
    </div>` + shareExtra();
  }
  let spData = null;


  function progBox() {
    const x = S.settings, ms = S.matches.filter((m) => !m.bye), n = ms.length;
    if (!n) return '<div class="lockn">Le programme complet (nombre de matchs, heure de fin) sera calculé dès que le tournoi sera lancé.</div>';
    const ts = ms.filter((m) => m.t != null).map((m) => m.t), end = ts.length ? Math.max(...ms.filter((m) => m.t != null).map((m) => m.t + TP.matchDur(S, m))) : null, e = TP.estimateProgram(x, n);
    return `<div class="card" style="margin:.6em 0"><b>📋 Programme</b><div>${n} matchs sur ${Math.max(1, (x.fields || []).length)} terrain(s) · premier match ${TP.fmtT(TP.parseT(x.startTime))} · fin prévue <b>${TP.fmtT(end != null ? end : e.end)}</b>${x.lunchMin > 0 ? ` · pause ${TP.fmtT(TP.parseT(x.lunchStart))}–${TP.fmtT(TP.parseT(x.lunchStart) + +x.lunchMin)}` : ''}</div>
      ${started() ? '<div class="row" style="margin-top:.5em"><button class="btn" data-a="replan">🔄 Recalculer tout le programme avec ces réglages</button></div>' : ''}</div>`;
  }
  A.replan = () => { if (!confirm('Recalculer les horaires de tous les matchs non terminés avec les réglages actuels ?')) return; mutate((s) => TP.reschedule(s, TP.parseT(s.settings.startTime))); UI.toast('Programme recalculé', 'ok'); };

  function imageTool() {
    const im = (S.menu || {}).image;
    return `<div class="fld"><label class="f">🖼️ Image à l’écran <small class="mut">(ex : la carte de la buvette, un plan, une affiche)</small></label>
      ${im ? `<div class="row nw" style="gap:.6rem;align-items:center;margin-bottom:.5rem"><img src="${esc(im)}" alt="" style="max-height:7em;max-width:12em;border-radius:8px;background:#fff2"><div class="col" style="gap:.4rem"><div class="row nw" style="align-items:center;gap:.4rem"><button class="btn pri" data-a="showImage">📺 Afficher à l’écran maintenant</button><input type="number" id="imgSec" min="3" max="60" value="12" style="width:4.5em"><span class="mut">s</span></div><button class="btn sm ghost" data-a="imgDel">Supprimer l’image</button></div></div>` : '<div class="mut" style="margin-bottom:.4rem">Aucune image.</div>'}
      <label class="btn" style="cursor:pointer">📷 ${im ? 'Remplacer' : 'Choisir'} l’image<input type="file" accept="image/*" data-imgfile hidden></label>
      <small class="mut" style="display:block;margin-top:.3rem">L’image apparaît aussi dans l’onglet Buvette des spectateurs et dans l’écran « Buvette » du défilement.</small></div>`;
  }
  A.showImage = () => { const sec = Math.min(60, Math.max(3, parseInt(($('#imgSec') || {}).value, 10) || 12)); mutate((s) => { if (s.menu.image) s.event = { id: TP.uid('e'), type: 'image', ts: now(), title: '', sub: '', src: s.menu.image, sec }; }, { noHist: true }); UI.toast('Image envoyée à l’écran', 'ok'); };
  A.imgDel = () => mutate((s) => { s.menu.image = ''; });
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!(t.dataset && t.dataset.imgfile != null && t.files[0])) return;
    try { const url = await shrinkLogo(t.files[0], 1000, 140000); if (url.length > 190000) return UI.toast('Image trop lourde', 'warn'); mutate((s) => { s.menu.image = url; }); } catch (x) { UI.toast('Image illisible', 'warn'); }
  });

  function closeCard() {
    if (!started()) return '';
    if (S.meta.closed) return `<div class="card" style="border:2px solid #64748b;margin-bottom:1em"><h3>🏁 Tournoi clôturé</h3><p class="mut">Clôturé le ${new Date(S.meta.closed).toLocaleString('fr-FR')}. Spectateurs, arbitres, co‑animateurs, capitaines et alertes sont exclus ; l’écran affiche le podium.</p><div class="row" style="gap:.5rem;flex-wrap:wrap"><a class="btn pri" href="/p/${ID}?m=report" target="_blank">📄 Compte rendu PDF</a><button class="btn" data-a="reopenT">↺ Rouvrir le tournoi</button></div></div>`;
    return `<div class="card" style="margin-bottom:1em"><h3>🏁 Clôturer le tournoi</h3><p class="mut">À la fin : ferme les accès (spectateurs, arbitres, co‑animateurs, capitaines, inscriptions, alertes téléphone), affiche le podium sur l’écran et enregistre l’édition au palmarès. Vous gardez la main et pouvez rouvrir.</p><div class="row" style="gap:.5rem;flex-wrap:wrap"><button class="btn bad" data-a="closeT">🏁 Clôturer le tournoi</button><a class="btn" href="/p/${ID}?m=report" target="_blank">📄 Compte rendu PDF</a></div></div>`;
  }
  A.closeT = () => {
    if (!confirm('Clôturer le tournoi ?\n\nTous les accès sont fermés : spectateurs, arbitres, co-animateurs, capitaines, inscriptions et alertes téléphone. Seul cet écran de contrôle reste actif.\nVous pourrez le rouvrir.')) return;
    mutate((s) => { s.meta.closed = now(); s.settings.regOpen = false; if (TP.isFinished(s)) TP.archiveEdition(s); });
    UI.toast('Tournoi clôturé 🏁', 'ok', 5000); render();
  };
  A.reopenT = () => { mutate((s) => { s.meta.closed = 0; }); UI.toast('Tournoi rouvert', 'ok'); render(); };
  function sponsorEditor() {
    const l = S.display.sponsors || [];
    return `<div class="fld"><label class="f">Partenaires <small class="mut">(${l.length}) — texte, logo envoyé depuis l’appareil ou adresse https://…</small></label>
      ${l.map((x, i) => `<div class="row nw" style="align-items:center;gap:.5rem;margin-bottom:.35rem"><div style="width:6em;height:2.6em;display:grid;place-items:center;background:#fff2;border-radius:8px;overflow:hidden">${TP.safeLogo(x) ? `<img src="${esc(TP.safeLogo(x))}" alt="" style="max-height:2.4em;max-width:5.8em">` : `<small>${esc(x).slice(0, 14)}</small>`}</div>
        ${TP.safeLogo(x) ? `<span class="mut" style="flex:1">Logo</span>` : `<input type="text" data-spedit="${i}" value="${esc(x)}" maxlength="80" style="flex:1">`}
        <button class="btn sm ghost" data-a="spMove" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn sm ghost" data-a="spMove" data-i="${i}" data-d="1" ${i === l.length - 1 ? 'disabled' : ''}>↓</button><button class="btn sm ghost" data-a="spDel" data-i="${i}">✕</button></div>`).join('') || '<div class="mut" style="margin-bottom:.4rem">Aucun partenaire pour l’instant.</div>'}
      <div class="row nw" style="gap:.4rem;flex-wrap:wrap"><input type="text" id="spNew" placeholder="Nom ou adresse https:// d’un logo" maxlength="400" style="flex:1;min-width:12em"><button class="btn" data-a="spAdd">+ Ajouter</button>
        <label class="btn" style="cursor:pointer">📷 Logo depuis l’appareil<input type="file" accept="image/*" data-spfile hidden></label></div></div>`;
  }
  A.spAdd = () => { const i = $('#spNew'), v = (i.value || '').trim(); if (!v) return; if (/^https?:/i.test(v) && !TP.safeLogo(v)) return UI.toast('Adresse d’image invalide (https:// obligatoire)', 'warn'); mutate((s) => { s.display.sponsors = (s.display.sponsors || []).concat(v).slice(0, 30); }); i.value = ''; };
  A.spDel = (d) => mutate((s) => { s.display.sponsors.splice(+d.i, 1); });
  A.spMove = (d) => mutate((s) => { const l = s.display.sponsors, i = +d.i, j = i + +d.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.spedit != null) { const v = t.value.trim(), i = +t.dataset.spedit; mutate((s) => { if (v) s.display.sponsors[i] = v; else s.display.sponsors.splice(i, 1); }); return; }
    if (t.dataset && t.dataset.spfile != null && t.files[0]) {
      try { const url = await shrinkLogo(t.files[0], 200); mutate((s) => { s.display.sponsors = (s.display.sponsors || []).concat(url).slice(0, 30); }); } catch (x) { UI.toast('Image illisible', 'warn'); }
    }
  });
  function sponsorStats() {
    if (!spData) { fetch(`/api/t/${ID}/sponsors`, { headers: { 'X-Token': token } }).then((r) => r.json()).then((j) => { spData = j; if (tab === 'display') render(true); }).catch(() => { spData = {}; }); return ''; }
    const l = Object.entries(spData).sort((a, b) => b[1].sec - a[1].sec);
    return l.length ? `<div class="fld"><label class="f">Passages des partenaires à l’écran</label><table class="st"><thead><tr><th class="tn">Partenaire</th><th>Passages</th><th>Durée</th></tr></thead><tbody>${l.map(([n, v]) => `<tr><td class="tn">${esc(n.slice(0, 40))}</td><td>${v.shows}</td><td>${Math.round(v.sec / 60 * 10) / 10} min</td></tr>`).join('')}</tbody></table><a class="btn sm" href="/api/t/${ID}/sponsors.csv?k=${token}">⬇ Export CSV</a></div>` : '';
  }
  A.setBase = (d) => mutate((s) => { s.meta.publicUrl = d.v; });
  A.poster = () => {
    const w = `${UI.baseUrl(S)}/w/${ID}`;
    const p = document.createElement('div');
    p.className = 'poster';
    p.innerHTML = `<h1>${esc(S.meta.logo)} ${esc(S.meta.name)}</h1><p>Suivez le tournoi en direct sur votre téléphone</p><div class="qrbox" id="qrP"></div><p><b>${esc(w)}</b></p>`;
    document.body.appendChild(p);
    UI.qr(p.querySelector('#qrP'), w, 420);
    document.body.classList.add('printing');
    setTimeout(() => { window.print(); document.body.classList.remove('printing'); p.remove(); }, 400);
  };


  /* ============ Onglet : Demandes (inscriptions, scores, photos) ============ */
  async function loadInbox() {
    try {
      const r = await fetch(`/api/t/${ID}/inbox`, { headers: { 'X-Token': token }, cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      const n = j.items.length, newer = n > inboxN;
      inboxItems = j.items; inboxN = n; updateHeader();
      if (newer) UI.toast('📥 Nouvelle demande reçue', 'ok');
      if (tab === 'inbox') render(true);
    } catch (e) { /* */ }
  }
  function tabInbox() {
    const l = inboxItems;
    const reg = (it) => `<div class="card inb"><div>${TP.safeLogo(it.logo) ? `<img src="${esc(TP.safeLogo(it.logo))}" alt="" style="height:2.6em;width:2.6em;object-fit:contain;float:left;margin-right:.6em">` : ''}<b>📝 ${esc(it.name)}</b><br><small class="mut">${esc(it.captain || '—')}${it.level ? ' · ' + esc(it.level) : ''}${it.contact ? ' · ' + esc(it.contact) : ''}${it.players ? ' · ' + TP.parsePlayers(it.players).length + ' joueur(s)' : ''}</small></div><div class="row"><button class="btn ok" data-a="inb" data-id="${it.id}" data-act="accept">✔ Accepter</button><button class="btn bad" data-a="inb" data-id="${it.id}" data-act="reject">✕ Refuser</button></div></div>`;
    const sc = (it) => {
      const m = TP.match(S, it.match); if (!m) return '';
      const a = it.a ? `${it.a.sa}–${it.a.sb}` : '…', b = it.b ? `${it.b.sa}–${it.b.sb}` : '…';
      const val = it.a || it.b;
      return `<div class="card inb"><div><b>⚽ ${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</b><br><small class="mut">${esc(TP.sideName(S, m, 'a'))} dit : <b>${a}</b> · ${esc(TP.sideName(S, m, 'b'))} dit : <b>${b}</b> · ${it.status === 'conflict' ? '<span style="color:var(--bad)">⚠ désaccord</span>' : it.status === 'agree' ? '<span style="color:var(--ok)">✔ concordants</span>' : 'un seul score'}</small></div><div class="row">${[it.a, it.b].filter(Boolean).filter((v, i, ar) => ar.findIndex((w) => w.sa === v.sa && w.sb === v.sb) === i).map((v) => `<button class="btn ok" data-a="inb" data-id="${it.id}" data-act="apply" data-sa="${v.sa}" data-sb="${v.sb}">Valider ${v.sa}–${v.sb}</button>`).join('')}<button class="btn ghost" data-a="inb" data-id="${it.id}" data-act="dismiss">Ignorer</button></div></div>`;
    };
    const ph = (it) => `<div class="card inb"><img src="/api/t/${ID}/photo/${it.pid}?k=${token}" style="max-height:140px;border-radius:8px" alt=""><div><b>📸 ${esc(it.name)}</b><br><small class="mut">${esc(it.caption || '')}</small></div><div class="row"><button class="btn ok" data-a="inb" data-id="${it.id}" data-act="approve">Afficher</button><button class="btn bad" data-a="inb" data-id="${it.id}" data-act="reject">Supprimer</button></div></div>`;
    const part = (t, f) => { const x = l.filter((i) => i.type === t); return x.length ? x.map(f).join('') : ''; };
    return `<h2 class="sec">📥 Demandes <small class="mut">${l.length} en attente</small></h2>
      ${l.length ? '' : '<div class="empty"><b>📭</b>Rien à valider pour le moment. Les inscriptions, les scores saisis par les capitaines et les photos des spectateurs arrivent ici.</div>'}
      ${part('reg', reg)}${part('score', sc)}${part('photo', ph)}
      ${(S.wall || []).length ? `<h2 class="sec">🖼 Mur de photos <small class="mut">${S.wall.length} affichée(s)</small></h2><div class="row" style="flex-wrap:wrap">${S.wall.map((w) => `<div class="card" style="padding:.4em;text-align:center"><img src="/api/t/${ID}/photo/${w.id}" style="height:90px;border-radius:6px" alt=""><br><button class="btn sm bad" data-a="unwall" data-id="${w.id}">Retirer</button></div>`).join('')}</div>` : ''}`;
  }
  A.inb = async (d) => {
    const body = { action: d.act, sa: d.sa, sb: d.sb };
    const r = await fetch(`/api/t/${ID}/inbox/${d.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) return UI.toast(j.error || 'Erreur', 'bad');
    inboxItems = j.items; inboxN = j.items.length;
    if (d.act === 'accept') UI.toast('Équipe ajoutée', 'ok');
    render();
  };
  A.unwall = (d) => { mutate((s) => { s.wall = (s.wall || []).filter((w) => w.id !== d.id); }); fetch(`/api/t/${ID}/inbox/photo_${d.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ action: 'reject' }) }).catch(() => {}); };

  /* ============ Partage : arbitres, animateurs, capitaines ============ */
  async function loadKeys() {
    try { const r = await fetch(`/api/t/${ID}/keys`, { headers: { 'X-Token': token }, cache: 'no-store' }); if (r.ok) { keysData = await r.json(); if (tab === 'share') render(true); } } catch (e) { /* */ }
  }
  A.addKey = async (d) => {
    const label = await ask(d.role === 'admin' ? 'Nouvel animateur' : 'Nouvel arbitre', 'Nom (ex : Arbitre terrain 1)', '');
    if (label === null) return;
    const field = d.role === 'ref' ? (S.settings.fields.length > 1 ? await ask('Terrain de l’arbitre', 'Numéro du terrain (1 à ' + S.settings.fields.length + ') — vide = tous', '') : '') : '';
    if (field === null) return;
    const f = field === '' || isNaN(parseInt(field, 10)) ? null : Math.max(0, parseInt(field, 10) - 1);
    const r = await fetch(`/api/t/${ID}/keys`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ role: d.role, label, field: f }) });
    if (!r.ok) return UI.toast('Erreur', 'bad'); await loadKeys();
  };
  A.importRefs = () => {
    modal(`<h3>📥 Liste d’arbitres</h3><p class="mut">Un arbitre par ligne. Après un point-virgule, vous pouvez ajouter un terrain et des disponibilités : <code>Marie ; 1 ; 9h-12h, 14h-17h</code> ou <code>Jean ; 14h-18h</code>. Sans disponibilité, l’arbitre est libre toute la journée. Vous pouvez coller des colonnes depuis Excel.</p><textarea id="refs_txt" rows="9" style="width:100%" placeholder="Marie ; 1 ; 9h-12h&#10;Jean ; 14h-18h&#10;Luc ; 2"></textarea><div class="acts"><button class="btn" data-a="closeModal">Annuler</button><button class="btn pri" data-a="doImportRefs">Importer</button></div>`);
  };
  A.doImportRefs = async () => {
    const list = TP.parseRefList($('#refs_txt').value); if (!list.length) return UI.toast('Aucun nom', 'bad');
    closeModal(); let made = 0, skipped = 0; const add = [];
    for (const r of list) {
      if ((S.refs || []).some((x) => x.name.toLowerCase() === r.name.toLowerCase()) || add.some((x) => x.name.toLowerCase() === r.name.toLowerCase())) { skipped++; continue; }
      const f = r.field != null && r.field < S.settings.fields.length ? r.field : null;
      const have = keysData && keysData.keys.some((k) => k.role === 'ref' && k.label.toLowerCase() === r.name.toLowerCase());
      if (!have) { try { const q = await fetch(`/api/t/${ID}/keys`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ role: 'ref', label: r.name, field: f }) }); if (!q.ok) { skipped++; continue; } } catch (e) { skipped++; continue; } }
      add.push(Object.assign({ id: TP.uid('r'), name: r.name, field: f }, r.avail ? { avail: r.avail } : {})); made++;
    }
    if (add.length) mutate((s) => { s.refs = (s.refs || []).concat(add); });
    await loadKeys();
    UI.toast(`${made} arbitre(s) ajouté(s)${skipped ? ' · ' + skipped + ' ignoré(s) (déjà présents ou erreur)' : ''}`, made ? 'ok' : 'bad', 4500);
  };
  A.delRef = async (d) => {
    const r = (S.refs || []).find((x) => x.id === d.id); if (!r || !confirm(`Retirer ${r.name} de la liste (son accès sera supprimé et ses matchs désaffectés) ?`)) return;
    const k = keysData && keysData.keys.find((x) => x.role === 'ref' && x.label === r.name);
    if (k) { try { await fetch(`/api/t/${ID}/keys/${k.key}`, { method: 'DELETE', headers: { 'X-Token': token } }); } catch (e) { /* */ } }
    mutate((s) => { s.refs = (s.refs || []).filter((x) => x.id !== d.id); s.matches.forEach((m) => { if (m.ref === d.id) delete m.ref; }); });
    await loadKeys();
  };
  A.assignRefs = (d) => {
    let res; mutate((s) => { res = TP.assignReferees(s, d.m, false); });
    UI.toast(`${res.done} match(s) affecté(s)${res.missing ? ' · ' + res.missing + ' sans arbitre disponible (ajoutez des arbitres)' : ''}`, res.missing ? 'warn' : 'ok', 5000);
  };
  A.editRef = async (d) => {
    const r = (S.refs || []).find((x) => x.id === d.id); if (!r) return;
    const av = await ask('Disponibilités de ' + r.name, 'Ex : 9h-12h, 14h-17h (vide = libre toute la journée)', TP.fmtAvail(r.avail));
    if (av === null) return;
    const list = av ? TP.parseAvail(av) : [];
    if (av && !list.length) return UI.toast('Format non reconnu. Exemple : 9h-12h, 14h-17h', 'bad', 4500);
    let f = r.field;
    if (S.settings.fields.length > 1) { const x = await ask('Terrain de ' + r.name, 'Numéro du terrain (1 à ' + S.settings.fields.length + ') — vide = tous', r.field != null ? String(r.field + 1) : ''); if (x === null) return; f = x === '' || isNaN(parseInt(x, 10)) ? null : Math.max(0, Math.min(S.settings.fields.length - 1, parseInt(x, 10) - 1)); }
    mutate((s) => { const q = (s.refs || []).find((y) => y.id === d.id); if (q) { if (list.length) q.avail = list; else delete q.avail; q.field = f; } });
    UI.toast('Disponibilités enregistrées. Relancez la répartition pour en tenir compte.', 'ok', 4500);
  };
  /* Tableau d'affectation : glisser un arbitre (ou une équipe) sur un match, ou le toucher puis toucher le match */
  let rbMode = 'list', rbSel = null;
  function rbRender() {
    const el = document.getElementById('rbBody'); if (!el) return;
    const team = rbMode === 'teams', key = team ? 'refTeam' : 'ref';
    const load = {}; S.matches.forEach((m) => { if (m[key]) load[m[key]] = (load[m[key]] || 0) + 1; });
    const pool = team ? S.teams.map((t) => ({ id: t.id, name: t.name, sub: '' })) : (S.refs || []).map((r) => ({ id: r.id, name: r.name, sub: (r.avail && r.avail.length ? ' · ' + TP.fmtAvail(r.avail) : '') + (r.field != null ? ' · ' + TP.fieldName(S, r.field) : '') }));
    const chips = pool.map((c) => `<div class="pchip ${rbSel === c.id ? 'sel' : ''}" draggable="true" data-rc="${c.id}">${esc(c.name)}<small>${load[c.id] || 0} match(s)${esc(c.sub)}</small></div>`).join('') || '<small class="mut">' + (team ? 'Aucune équipe.' : 'Aucun arbitre : importez une liste d’abord.') + '</small>';
    const rows = S.matches.filter((m) => !m.bye && m.t != null && m.status === 'scheduled' && m.a !== undefined).sort(TP.sortByTime).slice(0, 300).map((m) => {
      const k = m.refTeam ? 'team' : m.ref ? 'ref' : null, id = m.refTeam || m.ref;
      const cf = k ? TP.refConflicts(S, m, k, id) : [];
      const asg = k ? `<span class="pchip ${cf.length ? 'bad' : ''}" style="width:auto;display:inline-block;cursor:default">${k === 'team' ? '👥 ' : '🎽 '}${esc(TP.refName(S, m))} <button class="btn sm ghost" data-a="rbClear" data-m="${m.id}" aria-label="Retirer">✕</button></span>${cf.length ? ' <small style="color:#f87171">⚠ ' + esc(cf.join(' · ')) + '</small>' : ''}` : '<small class="mut">— déposez ici —</small>';
      return `<div class="rbrow" data-rm="${m.id}" style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;padding:.4rem .5rem;border-top:1px solid var(--line);${k ? '' : 'background:#ffffff08'}"><b>${TP.fmtT(m.t)}</b><span class="mut">${esc(TP.fieldName(S, m.field))}</span><span style="flex:1;min-width:8em">${esc(TP.sideName(S, m, 'a'))} – ${esc(TP.sideName(S, m, 'b'))}</span><span>${asg}</span></div>`;
    }).join('') || '<small class="mut">Aucun match à venir.</small>';
    el.innerHTML = `<div class="row" style="margin-bottom:.5rem"><button class="btn sm ${team ? '' : 'pri'}" data-a="rbMode" data-m="list">🎽 Arbitres</button><button class="btn sm ${team ? 'pri' : ''}" data-a="rbMode" data-m="teams">👥 Équipes</button></div>
      <small class="mut">Glissez un nom sur un match. Sur téléphone : touchez le nom, puis le match. ⚠ signale un conflit (indisponible, autre terrain, déjà pris à la même heure).</small>
      <div class="ptray" style="margin:.5rem 0">${chips}</div><div style="max-height:52vh;overflow:auto">${rows}</div>`;
  }
  A.refBoard = () => { rbSel = null; modal(`<h3>🧩 Affecter les arbitres</h3><div id="rbBody"></div><div class="acts"><button class="btn pri" data-a="closeModal">Terminé</button></div>`); rbRender(); };
  A.rbMode = (d) => { rbMode = d.m === 'teams' ? 'teams' : 'list'; rbSel = null; rbRender(); };
  A.rbClear = (d) => { mutate((s) => { TP.assignRef(s, d.m, 'ref', null); }); rbRender(); };
  function rbPut(cid, mid) {
    if (!cid || !mid) return; let cf = [];
    mutate((s) => { cf = TP.assignRef(s, mid, rbMode === 'teams' ? 'team' : 'ref', cid) || []; });
    rbSel = null; rbRender(); if (cf.length) UI.toast('⚠ ' + cf.join(' · '), 'warn', 4000);
  }
  document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('[data-rc]'); if (c) { e.dataTransfer.setData('text/plain', 'rc:' + c.dataset.rc); e.dataTransfer.effectAllowed = 'move'; } });
  document.addEventListener('dragover', (e) => { if (e.target.closest && e.target.closest('[data-rm]')) e.preventDefault(); });
  document.addEventListener('drop', (e) => { const r = e.target.closest && e.target.closest('[data-rm]'); if (!r) return; const v = e.dataTransfer.getData('text/plain'); if (v.indexOf('rc:') !== 0) return; e.preventDefault(); rbPut(v.slice(3), r.dataset.rm); });
  document.addEventListener('click', (e) => {
    if (!document.getElementById('rbBody') || (e.target.closest && e.target.closest('[data-a]'))) return;
    const c = e.target.closest('[data-rc]'), r = e.target.closest('[data-rm]');
    if (c) { rbSel = rbSel === c.dataset.rc ? null : c.dataset.rc; rbRender(); } else if (r && rbSel) rbPut(rbSel, r.dataset.rm);
  });
  A.fairSched = () => { let n = 0; mutate((s) => { n = TP.reschedule(s); }); UI.toast(n ? 'Planning rééquilibré : ' + n + ' match(s) replanifié(s)' : 'Aucun match à replanifier', n ? 'ok' : 'warn', 4000); };
  A.clearRefs = () => { if (!confirm('Effacer toutes les affectations d’arbitres des matchs à venir ?')) return; mutate((s) => { TP.clearReferees(s, true); }); };
  A.delKey = async (d) => { if (!confirm('Retirer cet accès ?')) return; await fetch(`/api/t/${ID}/keys/${d.k}`, { method: 'DELETE', headers: { 'X-Token': token } }); await loadKeys(); };
  A.showQR = (d) => { const m = modal(`<h3>${esc(d.t || 'QR code')}</h3><div class="qrbox" id="qrM" style="margin:1em auto"></div><p style="word-break:break-all;text-align:center"><small>${esc(d.v)}</small></p><div class="acts"><button class="btn" data-a="copy" data-v="${esc(d.v)}">Copier le lien</button><button class="btn pri" id="mq">Fermer</button></div>`); UI.qr(m.querySelector('#qrM'), d.v, 260); m.querySelector('#mq').onclick = closeModal; };
  function shareExtra() {
    const base = UI.baseUrl(S), L = (p) => `${base}${p}/${ID}`;
    const keyRow = (k) => { const u = `${base}/${k.role === 'admin' ? 'c' : 'a'}/${ID}${k.role === 'admin' ? '#k=' + k.key : '?k=' + k.key}`; return `<div class="row" style="justify-content:space-between;padding:.35em 0;border-top:1px solid var(--line)"><span>${k.role === 'admin' ? '🎛️' : '🎽'} <b>${esc(k.label)}</b>${k.field != null ? ' · ' + esc(TP.fieldName(S, k.field)) : ''} <span class="mut" title="Code de reconnexion">🔑 <b style="letter-spacing:.12em">${esc(k.code || '')}</b></span></span><span class="row"><button class="btn sm" data-a="copy" data-v="${esc(u)}">Lien</button><button class="btn sm" data-a="showQR" data-v="${esc(u)}" data-t="${esc(k.label)}">QR</button><button class="btn sm bad" data-a="delKey" data-k="${k.key}">✕</button></span></div>`; };
    const caps = keysData ? S.teams.map((t) => { const u = `${base}/k/${ID}?team=${t.id}&k=${keysData.captains[t.id]}`; return `<div class="row" style="justify-content:space-between;padding:.3em 0;border-top:1px solid var(--line)"><span>${UI.tm(S, t.id)} <span class="mut" title="Code de reconnexion">🔑 <b style="letter-spacing:.12em">${esc((keysData.captainCodes || {})[t.id] || '')}</b></span></span><span class="row"><button class="btn sm" data-a="copy" data-v="${esc(u)}">Lien</button><button class="btn sm" data-a="showQR" data-v="${esc(u)}" data-t="${esc(t.name)}">QR</button></span></div>`; }).join('') : '<small class="mut">Chargement…</small>';
    const fields = S.settings.fields.map((f, i) => `<div class="row" style="justify-content:space-between;padding:.3em 0;border-top:1px solid var(--line)"><span>📟 ${esc(f)}</span><span class="row"><a class="btn sm" href="/f/${ID}?t=${i + 1}" target="_blank">Ouvrir ↗</a><button class="btn sm" data-a="copy" data-v="${esc(L('/f') + '?t=' + (i + 1))}">Lien</button></span></div>`).join('');
    const refLoad = {}; S.matches.forEach((m) => { if (m.ref) refLoad[m.ref] = (refLoad[m.ref] || 0) + 1; });
    const teamLoad = {}; S.matches.forEach((m) => { if (m.refTeam) teamLoad[m.refTeam] = (teamLoad[m.refTeam] || 0) + 1; });
    const tl = S.teams.map((t) => teamLoad[t.id] || 0), teamLoadLine = Object.keys(teamLoad).length ? `<small class="mut">👥 Rotation des équipes : chacune arbitre de ${Math.min(...tl)} à ${Math.max(...tl)} match(s), jamais le sien ni pendant qu’elle joue.</small>` : '';
    const assigned = S.matches.filter((m) => m.ref || m.refTeam).length, todoN = S.matches.filter((m) => !m.bye && m.t != null && m.status === 'scheduled').length;
    const pinCard = !isOwner ? '' : `<div class="card"><h3>🔑 Reconnexion rapide</h3><p class="mut">Quelqu'un est déconnecté (nouveau téléphone, lien perdu) ? Il ouvre la page d’accueil ou le bouton « Me reconnecter » de la page du tournoi et saisit son code. Chaque arbitre, co-animateur et capitaine a le sien (ci-dessous, et sur les fiches imprimées).</p>
        <div class="row" style="justify-content:space-between;align-items:center"><span>🎛️ <b>Votre code animateur</b><br><small class="mut">À garder pour vous : il donne le contrôle complet.</small></span><span style="font-size:1.5rem;font-weight:800;letter-spacing:.18em;font-family:var(--fh)">${keysData && keysData.pin ? esc(keysData.pin.slice(0, 4) + '-' + keysData.pin.slice(4)) : '…'}</span></div></div>`;
    const refCard = `<div class="card"><h3>📋 Affectation des arbitres</h3><p class="mut">Importez la liste de vos arbitres (un accès personnel est créé pour chacun), puis laissez l’application répartir les matchs équitablement, sans chevauchement. Ou faites arbitrer les équipes entre elles.</p>
        ${(S.refs || []).map((r) => `<div class="row" style="justify-content:space-between;padding:.25em 0;border-top:1px solid var(--line)"><span>🎽 <b>${esc(r.name)}</b>${r.field != null ? ' · ' + esc(TP.fieldName(S, r.field)) : ''}${r.avail && r.avail.length ? ' · 🕒 ' + esc(TP.fmtAvail(r.avail)) : ''}</span><span class="row"><small class="mut">${refLoad[r.id] || 0} match(s)</small><button class="btn sm ghost" data-a="editRef" data-id="${r.id}" aria-label="Disponibilités">🕒</button><button class="btn sm ghost" data-a="delRef" data-id="${r.id}" aria-label="Retirer">✕</button></span></div>`).join('') || '<small class="mut">Aucun arbitre dans la liste.</small>'}
        <div class="col" style="margin-top:.7em"><button class="btn" data-a="importRefs">📥 Importer une liste d’arbitres</button>
        <button class="btn pri" data-a="assignRefs" data-m="list" ${(S.refs || []).length && todoN ? '' : 'disabled'}>⚙ Répartir les matchs entre les arbitres</button>
        <button class="btn" data-a="assignRefs" data-m="teams" ${S.teams.length > 2 && todoN ? '' : 'disabled'}>👥 Les équipes s’arbitrent entre elles</button>
        <button class="btn" data-a="refBoard" ${todoN ? '' : 'disabled'}>🧩 Affecter par glisser-déposer</button>
        ${teamLoadLine}<button class="btn ghost" data-a="clearRefs" ${assigned ? '' : 'disabled'}>↺ Effacer les affectations (${assigned})</button>
        <small class="mut">Chaque arbitre voit ses matchs en premier sur son téléphone. Le nom de l’arbitre apparaît sur les cartes de match et les feuilles de match. Relancez la répartition après un changement de planning.</small></div></div>`;
    return `<div class="grid g2" style="margin-top:1em">
      ${pinCard}
      ${refCard}
      <div class="card"><h3>🎽 Arbitres & co‑animateurs</h3><p class="mut">Un arbitre n’entre que les buts, cartons et le chrono (de son terrain). Un co‑animateur a accès à tout, sauf à ces clés et à la suppression.</p>${keysData ? (keysData.keys.map(keyRow).join('') || '<small class="mut">Aucun accès créé.</small>') : '<small class="mut">Chargement…</small>'}<div class="row" style="margin-top:.7em"><button class="btn" data-a="addKey" data-role="ref">+ Arbitre</button><button class="btn" data-a="addKey" data-role="admin">+ Co‑animateur</button></div></div>
      <div class="card"><h3>📝 Inscriptions en ligne</h3><p class="mut">${S.settings.regOpen ? '✅ Ouvertes' : '🔒 Fermées (activez-les dans Paramètres → Inscriptions)'}</p><p style="word-break:break-all"><b>${esc(L('/i'))}</b></p><div class="row"><button class="btn" data-a="copy" data-v="${esc(L('/i'))}">Copier</button><button class="btn" data-a="showQR" data-v="${esc(L('/i'))}" data-t="Inscriptions">QR code</button></div></div>
      <div class="card"><h3>👥 Capitaines <small class="mut">saisie du score</small></h3>${S.teams.length ? caps : '<small class="mut">Aucune équipe.</small>'}</div>
      <div class="card"><h3>📟 Tableaux d’affichage des terrains</h3><p class="mut">Un écran par terrain : score et chrono du match en cours.</p>${fields}
        <hr style="border:0;border-top:1px solid var(--line);margin:1em 0"><h3>🖨️ Diplômes & affiches</h3><div class="row" style="flex-wrap:wrap"><a class="btn" href="/p/${ID}?m=access#k=${token}" target="_blank">🔑 QR arbitres &amp; co‑animateurs</a> <a class="btn" href="/p/${ID}?m=diplomas" target="_blank">Diplômes</a><a class="btn" href="/p/${ID}?m=podium" target="_blank">Affiche podium</a><a class="btn" href="/p/${ID}?m=qr" target="_blank">Affiche QR</a><a class="btn" href="/p/${ID}?m=sheets" target="_blank">📋 Feuilles de match</a><a class="btn" href="/p/${ID}?m=history" target="_blank">📜 Palmarès (PDF / image)</a></div></div></div>`;
  }
  function mountShareQR() { /* QR de la carte spectateurs déjà géré dans render() */ }
