/* control.js — partie 3/6 : Onglets Équipes et Paramètres.
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
  /* ============ Onglet : Équipes ============ */
  function tabTeams() {
    const lock = started(), x = S.settings, manual = x.groupMode === 'manual' && (x.format === 'groups' || x.format === 'league') && !lock;
    const G = x.format === 'league' ? 1 : x.nbGroups;
    const rows = S.teams.map((t, i) => `<div class="trow"><div class="tcl${TP.safeLogo(t.logo) ? ' has' : ''}"><button class="lgb" data-a="logoPick" data-id="${t.id}" title="Logo : chercher, coller ou choisir" aria-label="Logo de ${esc(t.name)}">${TP.safeLogo(t.logo) ? `<img src="${esc(TP.safeLogo(t.logo))}" alt="">` : '🛡️'}</button>${TP.safeLogo(t.logo) ? '' : `<input type="color" data-p="teams.${i}.color" data-t="str" value="${esc(TP.safeColor(t.color))}" aria-label="Couleur de ${esc(t.name)}">`}</div><input type="text" data-p="teams.${i}.name" data-t="str" data-h="tname" value="${esc(t.name)}" maxlength="40"><input type="text" class="clubc" data-p="teams.${i}.club" data-t="str" value="${esc(t.club || '')}" maxlength="40" placeholder="Club" data-clubf="${t.id}" autocomplete="off" title="Club (deux équipes du même club ne seront pas mises dans la même poule)"><input class="shortc" type="text" data-p="teams.${i}.short" data-t="str" data-h="upper" value="${esc(t.short)}" maxlength="4" title="Code court"><input type="text" class="lvl" list="lvlList" data-p="teams.${i}.level" data-t="str" data-h="level" value="${esc(TP.levelText(t))}" maxlength="20" autocomplete="off" placeholder="–" title="Niveau : D1, R2, Débutant… ou un nombre (1 = le plus fort)" aria-label="Niveau de ${esc(t.name)}">${manual ? `<select data-p="teams.${i}.group" data-t="int">${Array.from({ length: G }, (_, g) => `<option value="${g}" ${(t.group | 0) === g ? 'selected' : ''}>Poule ${String.fromCharCode(65 + g)}</option>`).join('')}</select>` : '<span></span>'}<button class="btn sm ghost" data-a="delTeam" data-id="${t.id}" ${lock ? 'disabled title="Impossible après le lancement"' : ''}>✕</button></div>`).join('');
    const cf = TP.clubConflicts ? (manual ? TP.clubConflicts(S) : []) : [];
    const manualBar = manual ? `<div class="card" style="margin-bottom:1em"><div class="row" style="gap:.4rem;flex-wrap:wrap;align-items:center"><b>✋ Poules à la main</b><span class="mut">Choisissez la poule de chaque équipe dans la dernière colonne.</span></div><div class="row" style="gap:.4rem;flex-wrap:wrap;margin-top:.5em;align-items:center"><select id="fmMode" style="max-width:15em"><option value="random">Pré-remplir au hasard (clubs séparés)</option><option value="seeded">Pré-remplir par niveau (serpent)</option></select><button class="btn sm" data-a="fillManual">Pré-remplir</button></div>${cf.length ? `<div class="lockn" style="margin-top:.6em;border-radius:10px">⚠️ Même club dans la même poule : ${cf.map((c) => `${esc(c.club)} (${c.teams.map(esc).join(', ')}) → ${esc(c.groupName)}`).join(' · ')}</div>` : (S.teams.some((t) => t.club) ? '<div class="mut" style="margin-top:.5em">✓ Aucun club en double dans une poule.</div>' : '')}</div>` : '';
    return `${manualBar}<h2 class="sec">👥 Équipes <small class="mut">${S.teams.length} inscrite(s)</small></h2>
    ${lock ? '<div class="lockn" style="border-radius:10px;margin-bottom:.8em">Le tournoi est lancé : vous pouvez renommer les équipes et changer leurs couleurs, mais plus en ajouter ni en retirer. Pour repartir de zéro : onglet Données → Réinitialiser.</div>' : ''}
    ${lock ? '' : `<div class="card"><div class="row nw"><input type="text" id="newTeam" placeholder="🔎 Chercher un club ou saisir une équipe" maxlength="40" autocomplete="off"><button class="btn pri" data-a="addTeam">+ Ajouter</button></div>
      <div class="row" style="margin-top:.6em;gap:.4rem;flex-wrap:wrap"><button class="btn sm" data-a="clubLib">📚 Parcourir la bibliothèque</button><button class="btn sm" data-a="clubLogos" ${S.teams.length ? '' : 'disabled'} title="Donne leur logo aux équipes dont le club est dans la bibliothèque">✨ Compléter les logos</button></div>
      <details style="margin-top:.7em"><summary class="mut" style="cursor:pointer">Importer une liste d’équipes (coller, fichier, photo, logos)</summary><div class="row" style="gap:.4rem;flex-wrap:wrap;margin:.5em 0"><label class="btn sm" style="cursor:pointer">📄 Fichier (.csv, .txt)<input type="file" accept=".csv,.txt,.tsv,text/plain,text/csv" data-impfile hidden></label><label class="btn sm" style="cursor:pointer">🖼 Logos (plusieurs images)<input type="file" accept="image/*" multiple data-implogos hidden></label><label class="btn sm" style="cursor:pointer">📷 Photo d’une liste<input type="file" accept="image/*" data-impphoto hidden></label></div><textarea id="bulk" rows="6" placeholder="Une équipe par ligne, ou un tableau : Équipe ; Club ; Niveau ; Logo (https://…)&#10;Exemple : FC Lyon 1 ; FC Lyon ; 1 ; https://site.fr/logo.png&#10;Les logos : bouton « Logos », fichiers nommés comme l’équipe ou le club (ex. FC-Lyon.png)." style="margin:.5em 0"></textarea><div id="impLogos" class="mut" style="font-size:.85em;margin-bottom:.4em"></div><button class="btn" data-a="bulkTeams">Ajouter la liste</button></details>
      <div class="row" style="margin-top:.7em"><button class="btn sm" data-a="demo">+ 8 équipes de démo</button><button class="btn sm" data-a="shuffleSeeds" ${S.teams.length < 2 ? 'disabled' : ''}>🎲 Tirer les niveaux au sort</button><button class="btn sm ghost" data-a="clearSeeds">Effacer les niveaux</button><button class="btn sm" data-a="guessClubs" title="Ex. « FC Lyon 1 » et « FC Lyon 2 » → club « FC Lyon »">🏷 Déduire les clubs des noms</button><label class="btn sm" style="cursor:pointer" title="Fichiers nommés comme l’équipe ou le club">🖼 Logos en lot<input type="file" accept="image/*" multiple data-logobatch hidden></label></div>
      <details style="margin-top:.7em"><summary class="mut" style="cursor:pointer">Ordre des niveaux (facultatif)</summary>${area('settings.levels', 'Vos niveaux, du plus fort au plus faible (un par ligne)', { lines: 1, rows: 5, ph: 'Élite\nConfirmé\nDébrouillé\nDébutant', h: 'Déjà classés sans rien faire : N1, N2, R1, R2, D1, D2… ; Expert, Confirmé, Intermédiaire, Débrouillé, Débutant, Loisir ; 1, 2, 3 ; A, B, C. Remplissez cette liste pour vos propres noms ou un autre ordre.' }).replace('data-t="lines"', 'data-t="lines" data-h="levels"')}</details></div>`}
    <div class="card" style="margin-top:1em"><div class="trow h"><span></span><span>Équipe</span><span>Club</span><span class="shortc">Code</span><span>Niveau</span><span>${manual ? 'Poule' : ''}</span><span></span></div>${rows || '<div class="empty">Aucune équipe pour l’instant.</div>'}</div><datalist id="lvlList">${[...new Set((S.settings.levels || []).concat(TP.LEVELS))].map((v) => `<option value="${esc(v)}">`).join('')}</datalist>
    ${S.teams.length ? checkinCard() : ''}
    ${S.teams.length ? `<h2 class="sec">🧑‍🤝‍🧑 Joueurs <small class="mut">un par ligne : « 10 Nom » — ajoutez (G) pour un gardien : « 1 Paul (G) »</small></h2><div class="grid g2">${S.teams.map((t) => `<div class="card"><h3>${UI.tm(S, t.id)}</h3>${logoCtl(t)}<textarea data-pl="${t.id}" rows="5" placeholder="10 Martin&#10;7 Durand">${esc((t.players || []).map((p) => (p.num != null ? p.num + ' ' : '') + p.name + (p.gk ? ' (G)' : '')).join('\n'))}</textarea>${S.settings.suspensions && started() ? (TP.suspensions(S, t.id, null).length ? `<small style="color:var(--bad)">Suspendus : ${TP.suspensions(S, t.id, null).map((x) => esc(x.name)).join(', ')}</small>` : '') : ''}</div>`).join('')}</div>` : ''}`;
  }

  function checkinCard() {
    const n = S.teams.filter((t) => t.present).length;
    return `<h2 class="sec">✅ Arrivée des équipes <small class="mut">${n}/${S.teams.length} présente(s)</small></h2><div class="card"><div class="follow" style="display:flex;flex-wrap:wrap;gap:.4rem">${S.teams.map((t) => `<button class="btn sm ${t.present ? 'ok' : ''}" data-a="checkin" data-id="${t.id}">${t.present ? '✅' : '⏳'} ${esc(t.name)}</button>`).join('')}</div><div class="row" style="margin-top:.6em;gap:.4rem"><button class="btn sm" data-a="checkAll">Tout le monde est arrivé</button><button class="btn sm ghost" data-a="checkNone">Tout remettre en attente</button></div><small class="mut">Touchez une équipe quand elle se présente. Les équipes absentes sont signalées sur les matchs à venir.</small></div>`;
  }
  A.checkin = (d) => mutate((s) => { const t = TP.team(s, d.id); t.present = t.present ? 0 : Date.now(); });
  A.checkAll = () => mutate((s) => s.teams.forEach((t) => { if (!t.present) t.present = Date.now(); }));
  A.checkNone = () => mutate((s) => s.teams.forEach((t) => { t.present = 0; }));
  function parseTeamList(txt) {
    const out = [], seen = new Set();
    String(txt).split(/\r?\n/).forEach((line, i) => {
      let v = line.split(/[;\t]/)[0].trim().replace(/^["']|["']$/g, '').replace(/^\d+\s*[.)\-–]\s+/, '').trim();
      if (!v || (i === 0 && /^(équipes?|equipes?|teams?|nom|name|clubs?)$/i.test(v))) return;
      v.split(/\s*,\s*(?=[^\d])/).forEach((x) => { x = x.trim().slice(0, 40); if (x && !seen.has(x.toLowerCase())) { seen.add(x.toLowerCase()); out.push(x); } });
    });
    return out;
  }
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!t.dataset) return;
    if (t.dataset.impfile != null && t.files[0]) {
      const f = t.files[0]; if (f.size > 500000) return UI.toast('Fichier trop gros', 'warn');
      const txt = await f.text(); const l = TP.parseTeamTable(txt); $('#bulk').value = txt.trim(); UI.toast(`${l.length} équipe(s) lues${l.some((x) => x.club) ? ' avec club' : ''}${l.some((x) => x.logo) ? ' et logo' : ''} : vérifiez puis cliquez sur « Ajouter la liste »`, 'ok', 5000); t.value = '';
    }
    if (t.dataset.implogos != null && t.files.length) {
      const n = await readLogos(t.files, pendingLogos); t.value = '';
      const el = $('#impLogos'); if (el) el.textContent = `${n} logo(s) prêts — associés aux équipes par le nom du fichier au moment de « Ajouter la liste ».`;
    }
    if (t.dataset.logobatch != null && t.files.length) {
      const m = {}; await readLogos(t.files, m); t.value = '';
      let ok = 0; mutate((s) => s.teams.forEach((tm) => { const lg = m[TP.normKey(tm.name)] || (TP.clubKey(tm) && m[TP.clubKey(tm)]); if (lg) { tm.logo = lg; ok++; } }));
      const miss = Object.keys(m).length - new Set(S.teams.map((tm) => m[TP.normKey(tm.name)] ? TP.normKey(tm.name) : m[TP.clubKey(tm)] ? TP.clubKey(tm) : '').filter(Boolean)).size;
      UI.toast(`${ok} équipe(s) ont reçu un logo${miss > 0 ? ` · ${miss} image(s) sans équipe correspondante (le nom du fichier doit ressembler au nom de l’équipe ou du club)` : ''}`, ok ? 'ok' : 'warn', 7000);
    }
    if (t.dataset.impphoto != null && t.files[0]) {
      const f = t.files[0]; UI.toast('Lecture de la photo en cours…', 'info', 4000);
      try {
        if (!window.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
        const r = await window.Tesseract.recognize(f, 'fra');
        const l = parseTeamList(r.data.text); $('#bulk').value = l.join('\n');
        UI.toast(l.length ? `${l.length} ligne(s) lues. Relisez et corrigez avant d’ajouter.` : 'Aucun texte reconnu : essayez une photo plus nette, bien cadrée.', l.length ? 'ok' : 'warn', 6000);
      } catch (x) { UI.toast('Lecture de photo impossible (connexion ?). Utilisez le collage ou un fichier.', 'warn', 6000); }
      t.value = '';
    }
  });
  function logoCtl(t) {
    const lg = TP.safeLogo(t.logo);
    return `<div class="row" style="margin-bottom:.5em;flex-wrap:wrap;gap:.4em">${lg ? `<img src="${esc(lg)}" alt="" style="height:2.4em;width:2.4em;object-fit:contain;border-radius:6px;background:#fff2">` : '<span class="mut">Pas de logo</span>'}<label class="btn sm" style="cursor:pointer">🖼 Logo…<input type="file" accept="image/*" data-logo="${t.id}" hidden></label><button class="btn sm" data-a="logoPick" data-id="${t.id}">🔎 Chercher / coller</button><button class="btn sm ghost" data-a="logoUrl" data-id="${t.id}">🔗 Adresse</button>${lg ? `<button class="btn sm ghost" data-a="logoDel" data-id="${t.id}">✕</button>` : ''}</div>`;
  }
  function shrinkLogo(file, base, maxLen) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        let size = base || 128, out = '';
        for (let i = 0; i < 3; i++) {
          const k = Math.min(1, size / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          out = c.toDataURL('image/webp', 0.85); if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/png');
          if (out.length < (maxLen || 40000)) break; size = Math.round(size * 0.7);
        }
        URL.revokeObjectURL(u); res(out);
      };
      img.onerror = () => rej(new Error('image')); img.src = u;
    });
  }
  const pendingLogos = {};
  // Lit des images, les réduit et les range par « nom de fichier normalisé » (FC-Lyon.png → fclyon)
  async function readLogos(files, into) {
    let n = 0;
    for (const f of Array.from(files).slice(0, 64)) {
      if (!/^image\//.test(f.type) || f.size > 8e6) continue;
      try { const d = await shrinkLogo(f, 128, 60000); if (TP.safeLogo(d)) { into[TP.normKey(f.name.replace(/\.[^.]+$/, ''))] = d; n++; } } catch (x) { /* image illisible */ }
    }
    return n;
  }
  A.guessClubs = () => { let n = 0; mutate((s) => { n = TP.guessClubs(s); }); UI.toast(n ? `${n} club(s) déduits : vérifiez la colonne Club` : 'Rien à déduire (il faut au moins deux équipes au nom proche, ex. « FC Lyon 1 » et « FC Lyon 2 »)', n ? 'ok' : 'info', 5000); };
  // Manuel : remplit les poules selon le mode choisi (hasard ou niveau, clubs séparés) comme point de départ, à ajuster à la main
  A.fillManual = () => mutate((s) => { const keep = s.settings.groupMode; s.settings.groupMode = $('#fmMode') && $('#fmMode').value === 'seeded' ? 'seeded' : 'random'; const r = TP.drawGroups(s); s.settings.groupMode = keep; r.groups.forEach((ids, g) => ids.forEach((id) => { TP.team(s, id).group = g; })); });
  A.logoUrl = async (d) => { const v = await ask('Logo de l’équipe', 'Adresse https:// de l’image', ''); if (v == null) return; if (v && !TP.safeLogo(v)) return UI.toast('Adresse invalide (https:// obligatoire)', 'warn'); mutate((s) => { TP.team(s, d.id).logo = v; }); };
  A.logoDel = (d) => mutate((s) => { TP.team(s, d.id).logo = ''; });
  function playersField(el) {
    const txt = el.value, id = el.dataset.pl;
    mutate((s) => {
      const t = TP.team(s, id), old = t.players || [];
      t.players = TP.parsePlayers(txt).map((p) => { const o = old.find((x) => x.name.toLowerCase() === p.name.toLowerCase()); if (o) p.id = o.id; return p; });
    });
  }
  /* ---------- Bibliothèque de clubs ---------- */
  // Saisie au clavier : si le nom correspond à un club connu, son club et son logo suivent (« RC Lens 2 » → RC Lens)
  async function clubInfo(name, club) { try { await CLUBS.load(); } catch (e) { return {}; } const c = CLUBS.match(name, club); return c ? { club: c.nom, short: TP.clubShort(c.nom), logo: await CLUBS.logoData(c) } : {}; }
  async function addClub(c) {
    const logo = await CLUBS.logoData(c), base = c.nom.slice(0, 37).trim(), has = (n) => S.teams.some((t) => t.name.toLowerCase() === n.toLowerCase());
    let nm = base; for (let i = 2; has(nm); i++) nm = base + ' ' + i;
    const id = mutate((s) => { const t = TP.addTeam(s, nm, { club: c.nom, logo, short: TP.clubShort(c.nom) }); return t && t.id; });
    if (id) UI.toast(`${nm} ajoutée${logo ? '' : ' — sans logo : touchez 🛡️ pour le chercher'}`, 'ok', 3500); return id;
  }
  async function clubsPost(clubs) {
    const r = await fetch('/api/clubs', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ clubs }) }); const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Erreur'); return j;
  }
  document.addEventListener('input', (e) => {
    const el = e.target; if (el.id === 'newTeam') CLUBS.suggest(el, async (c) => { await addClub(c); const n = $('#newTeam'); if (n) { n.value = ''; n.focus(); } }, el.closest('.row'));
    else if (el.dataset && el.dataset.clubf) { const id = el.dataset.clubf; CLUBS.suggest(el, async (c) => { const logo = await CLUBS.logoData(c); el.value = c.nom.slice(0, 40); mutate((s) => { const t = TP.team(s, id); if (t) { t.club = c.nom.slice(0, 40); if (logo && !t.logo) t.logo = logo; } }); }, el.closest('.trow')); }
  });
  A.clubLogos = async () => {
    try { await CLUBS.load(true); } catch (e) { return UI.toast('Bibliothèque indisponible', 'warn'); }
    const todo = []; for (const t of S.teams) if (!t.logo) { const c = CLUBS.match(t.name, t.club), lg = c && await CLUBS.logoData(c); if (lg) todo.push([t.id, lg, c.nom]); }
    mutate((s) => todo.forEach(([id, lg, nom]) => { const t = TP.team(s, id); if (t && !t.logo) { t.logo = lg; if (!t.club) t.club = nom.slice(0, 40); } }));
    const rest = S.teams.filter((t) => !t.logo).length; UI.toast(`${todo.length} logo(s) ajouté(s)${rest ? ` · ${rest} équipe(s) encore sans logo : touchez 🛡️ pour le chercher` : ''}`, todo.length ? 'ok' : 'info', 6000);
  };
  // Fenêtre « logo » d'une équipe (d.id) ou d'un club de la bibliothèque (d.k)
  A.logoPick = async (d) => {
    try { await CLUBS.load(); } catch (e) { /* recherche internet et collage restent possibles */ }
    const t = d.id ? TP.team(S, d.id) : null, c = d.k ? CLUBS.byKey(d.k) : t && CLUBS.match(t.name, t.club); if (!t && !c) return;
    const nom = c ? c.nom : (t.club || t.name), cur = t ? TP.safeLogo(t.logo) : c.img; let img = '';
    const m = modal(`<h3>🛡️ Logo : ${esc(t ? t.name : nom)}</h3><div class="clprev">${cur ? `<img src="${esc(cur)}" alt="Logo actuel">` : '<span class="mut">Pas encore de logo</span>'}</div>
      ${t ? '<label class="f">Dans la bibliothèque</label><input type="text" id="lpQ" placeholder="Chercher un club…" autocomplete="off"><div class="clres" id="lpR"></div>' : ''}
      <label class="f" style="margin-top:.8em">Sur internet ou sur l’appareil</label>${CLUBS.logoBox(nom, c ? c.dep : '')}
      <label class="sw" ${t ? '' : 'hidden'}><input type="checkbox" id="lpK" checked><span>Garder un logo collé dans ma bibliothèque (pour « ${esc(nom)} »)</span></label>
      <div class="acts">${t && cur ? '<button class="btn ghost" id="lpDel">Retirer le logo</button>' : ''}<button class="btn ghost" data-a="closeModal">Fermer</button><button class="btn pri" id="lpOk" disabled>Utiliser ce logo</button></div>`);
    const back = () => { closeModal(); if (d.lib) A.clubLib(); };
    const setTeam = (lg) => mutate((s) => { const x = TP.team(s, d.id); if (x) x.logo = lg; });
    CLUBS.wireLogo(m, (v) => { img = v; m.querySelector('.clprev').innerHTML = `<img src="${esc(v)}" alt="Nouveau logo">`; m.querySelector('#lpOk').disabled = false; });
    m.querySelector('#lpOk').onclick = async () => {
      if (!img) return; const keep = !t || m.querySelector('#lpK').checked; if (t) setTeam(img);
      if (keep) try { await clubsPost([{ nom, dep: c ? c.dep : '', niv: c ? c.niv : '', ville: c ? c.ville : '', logo: img }]); await CLUBS.load(true); UI.toast('Logo enregistré dans la bibliothèque', 'ok'); } catch (x) { UI.toast((t ? 'Logo mis sur l’équipe, mais pas gardé dans la bibliothèque : ' : '') + x.message, 'warn', 6000); if (!t) return; }
      back();
    };
    if (m.querySelector('#lpDel')) m.querySelector('#lpDel').onclick = () => { setTeam(''); back(); };
    if (t) {
      const q = m.querySelector('#lpQ'), res = m.querySelector('#lpR');
      const show = (v) => { const r = v ? CLUBS.search(v, { logo: 1 }) : c && c.img ? [c] : []; res.innerHTML = r.slice(0, 6).map((x) => CLUBS.row(x)).join('') || (v ? '<small class="mut">Aucun logo dans la bibliothèque pour cette recherche.</small>' : ''); };
      q.oninput = () => show(q.value.trim()); show('');
      res.onclick = async (e) => { const b = e.target.closest('[data-clk]'); if (!b) return; const lg = await CLUBS.logoData(CLUBS.byKey(b.dataset.clk)); if (!lg) return UI.toast('Logo indisponible', 'warn'); setTeam(lg); back(); };
    }
  };
  const lib = { q: '', dep: '', lg: '', n: 40 };
  A.clubLib = async () => {
    try { await CLUBS.load(true); } catch (e) { return UI.toast('Bibliothèque indisponible (connexion ?)', 'warn'); }
    const all = CLUBS.all(), deps = [...new Set(all.map((c) => c.dep).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), lock = started();
    const m = modal(`<h3>📚 Bibliothèque de clubs</h3><p class="mut" id="clN" style="margin-bottom:.5em"></p>
      <input type="text" id="clQ" placeholder="🔎 Nom du club ou ville" autocomplete="off" value="${esc(lib.q)}"><div class="row nw" style="margin:.5em 0"><select id="clD" aria-label="Département"><option value="">Tous les départements</option>${deps.map((x) => `<option ${x === lib.dep ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><select id="clL" aria-label="Logo"><option value="">Avec ou sans logo</option><option value="logo" ${lib.lg === 'logo' ? 'selected' : ''}>Avec logo</option><option value="nologo" ${lib.lg === 'nologo' ? 'selected' : ''}>Sans logo</option></select></div>
      <div class="clres" id="clR"></div>
      <details style="margin-top:.8em"><summary class="mut" style="cursor:pointer">Ajouter des clubs ou des logos à la bibliothèque</summary><div class="row nw" style="margin:.5em 0"><input type="text" id="clNew" placeholder="Nom du club" maxlength="60"><input type="text" id="clNewD" placeholder="Département" maxlength="40" list="clDl"><datalist id="clDl">${deps.map((x) => `<option value="${esc(x)}">`).join('')}</datalist><button class="btn" id="clAdd">Ajouter</button></div>
      <div class="row" style="flex-wrap:wrap;gap:.4rem"><label class="btn sm" style="cursor:pointer">📄 Importer clubs.json<input type="file" accept=".json,application/json" id="clJ" hidden></label><label class="btn sm" style="cursor:pointer">🖼 Plusieurs logos<input type="file" accept="image/*" multiple id="clI" hidden></label></div><small class="mut">Plusieurs logos : chaque image porte le nom du club (RC-Lens.png).</small></details>
      <div class="acts"><button class="btn pri" data-a="closeModal">Terminé</button></div>`);
    const g = (i) => m.querySelector(i);
    const inT = (c) => S.teams.filter((t) => t.club && TP.clubNorm(t.club) === TP.clubNorm(c.nom.slice(0, 40))).length;
    const show = () => {
      const r = CLUBS.search(lib.q, { dep: lib.dep, logo: lib.lg === 'logo', nologo: lib.lg === 'nologo' }), a = CLUBS.all();
      g('#clN').textContent = `${a.length} clubs, dont ${a.filter((c) => c.img).length} avec logo${lock ? '' : ' — touchez un club pour l’ajouter au tournoi'}`;
      g('#clR').innerHTML = r.slice(0, lib.n).map((c) => CLUBS.row(c, (x) => { const k = inT(x); return `${k ? `<span class="chip">✓ ${k}</span>` : ''}<button type="button" class="btn sm" data-cllg="${esc(x.k)}">${x.img ? '🖼' : '🔎 Logo'}</button>${x.id && !x.base ? `<button type="button" class="btn sm ghost" data-cldel="${x.id}" aria-label="Retirer ${esc(x.nom)} de la bibliothèque">✕</button>` : ''}`; })).join('') + (r.length > lib.n ? `<button type="button" class="btn sm" data-clmore>Afficher plus (${r.length - lib.n})</button>` : '') || '<div class="empty">Aucun club trouvé : ajoutez-le ci-dessous.</div>';
    };
    const upd = () => { lib.q = g('#clQ').value.trim(); lib.dep = g('#clD').value; lib.lg = g('#clL').value; lib.n = 40; show(); };
    g('#clQ').oninput = upd; g('#clD').onchange = upd; g('#clL').onchange = upd; show();
    g('#clR').onclick = async (e) => {
      const p = e.target.closest('[data-clk]'), l = e.target.closest('[data-cllg]'), x = e.target.closest('[data-cldel]');
      if (e.target.closest('[data-clmore]')) { lib.n += 100; return show(); }
      if (l) return A.logoPick({ k: l.dataset.cllg, lib: 1 });
      if (x) { if (!confirm('Retirer ce club de la bibliothèque ?')) return; const r = await fetch('/api/clubs/del', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify({ id: x.dataset.cldel }) }); if (!r.ok) return UI.toast('Retrait impossible', 'bad'); await CLUBS.load(true); return show(); }
      if (p) { if (lock) return UI.toast('Le tournoi est lancé : impossible d’ajouter une équipe', 'warn'); await addClub(CLUBS.byKey(p.dataset.clk)); show(); }
    };
    const push = async (l) => { let n = 0, part = [], sz = 0; const send = async () => { if (part.length) n += (await clubsPost(part)).saved; part = []; sz = 0; }; for (const x of l) { const k = JSON.stringify(x).length; if (sz + k > 1.5e6 || part.length >= 1000) await send(); part.push(x); sz += k; } await send(); await CLUBS.load(true); show(); return n; };
    g('#clAdd').onclick = async () => { const nom = g('#clNew').value.trim(); if (nom.length < 2) return UI.toast('Indiquez le nom du club', 'warn'); try { await push([{ nom, dep: g('#clNewD').value.trim() }]); g('#clNew').value = ''; g('#clQ').value = nom; g('#clD').value = ''; g('#clL').value = ''; upd(); UI.toast('Club ajouté à la bibliothèque', 'ok'); } catch (x) { UI.toast(x.message, 'bad'); } };
    g('#clJ').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 60e6) return UI.toast('Fichier trop gros', 'warn');
      let l; try { l = JSON.parse(await f.text()); if (!Array.isArray(l)) throw 0; } catch (x) { return UI.toast('Ce fichier n’est pas une bibliothèque de clubs', 'warn'); }
      UI.toast('Import en cours…', 'info', 3000);
      const have = new Map(CLUBS.all().map((c) => [c.k, c])), out = []; let ko = 0;
      for (const x of l) {
        if (!x || typeof x.nom !== 'string' || !x.nom.trim()) continue; const opale = x.niveau === 'District Côte d\'Opale', dep = String(x.departement || (opale ? 'Côte d\'Opale' : ''));
        const o = have.get(TP.clubNorm(x.nom) + '|' + TP.clubNorm(dep)); let logo = '';
        if ((!o || !o.img) && /^data:image\/(png|jpeg|webp|gif);base64,/.test(x.logo || '')) try { logo = await CLUBS.shrink(await (await fetch(x.logo)).blob()); } catch (z) { ko++; }
        if (!o || logo) out.push({ nom: x.nom, dep, ville: x.ville || '', niv: opale ? 'Régional ou district' : x.niveau || '', logo });
      }
      try { const n = await push(out); UI.toast(`${n} club(s) ajoutés ou complétés${ko ? ` · ${ko} image(s) illisible(s)` : ''}`, 'ok', 6000); } catch (x) { UI.toast(x.message, 'bad', 6000); }
    };
    g('#clI').onchange = async (e) => {
      const out = [], non = []; for (const f of [...e.target.files].slice(0, 300)) { const nm = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), c = CLUBS.match(nm); if (!c) { non.push(f.name); continue; } try { out.push({ nom: c.nom, dep: c.dep, niv: c.niv, ville: c.ville, logo: await CLUBS.shrink(f) }); } catch (x) { non.push(f.name); } }
      e.target.value = ''; try { const n = await push(out); UI.toast(`${n} logo(s) enregistrés${non.length ? ` · ${non.length} sans club correspondant : ${non.slice(0, 3).join(', ')}` : ''}`, n ? 'ok' : 'warn', 8000); } catch (x) { UI.toast(x.message, 'bad', 6000); }
    };
  };
  A.addTeam = async () => { const i = $('#newTeam'); if (!i) return; const v = i.value.trim(); if (!v || A._adding) return; A._adding = 1; let info = {}; try { info = await clubInfo(v); } finally { A._adding = 0; } const ok = mutate((s) => !!TP.addTeam(s, v, info)); if (!ok) UI.toast('Nom vide ou déjà utilisé', 'warn'); const n = $('#newTeam'); if (n) { n.value = ''; n.focus(); } };
  A.bulkTeams = async () => {
    const rows = TP.parseTeamTable($('#bulk').value); if (!rows.length) return;
    const known = []; for (const r of rows) known.push(await clubInfo(r.name, r.club));
    let n = 0, lg = 0, cl = 0;
    mutate((s) => rows.forEach((r, ri) => {
      const logo = r.logo || pendingLogos[TP.normKey(r.name)] || (r.club && pendingLogos[TP.normKey(r.club)]) || known[ri].logo || '';
      const t = TP.addTeam(s, r.name, { club: r.club || known[ri].club, seed: r.seed, level: r.level, logo });
      if (t) { n++; if (t.logo) lg++; if (t.club) cl++; }
    }));
    Object.keys(pendingLogos).forEach((k) => delete pendingLogos[k]);
    UI.toast(`${n} équipe(s) ajoutée(s)${lg ? ` · ${lg} logo(s)` : ''}${cl ? ` · ${cl} club(s)` : ''}`, 'ok'); const b = $('#bulk'); if (b) b.value = ''; const el = $('#impLogos'); if (el) el.textContent = '';
  };
  A.delTeam = (d) => mutate((s) => { s.teams = s.teams.filter((t) => t.id !== d.id); });
  A.shuffleSeeds = () => mutate((s) => TP.shuffle(s.teams.map((t) => t.id)).forEach((id, i) => { TP.team(s, id).seed = i + 1; TP.team(s, id).level = ''; }));
  A.clearSeeds = () => mutate((s) => s.teams.forEach((t) => { t.seed = 0; t.level = ''; }));

  /* ============ Onglet : Paramètres ============ */
  function sec(id, title, body, note) { if (isSimple() && ADV_SEC.has(id)) return ''; return `<details class="set" data-sec="${id}" ${openSec.has(id) ? 'open' : ''}><summary>${title}</summary><div class="body">${note ? `<div class="lockn">${note}</div>` : ''}${body}</div></details>`; }
  function tbEditor() {
    const l = S.settings.tiebreakers, avail = Object.keys(TP.TIEBREAKERS).filter((k) => !l.includes(k));
    return `<div class="wide"><label class="f">Critères de départage, dans l’ordre (appliqués en cas d’égalité de points)</label><div class="tb">${l.map((k, i) => `<div class="it"><b>${i + 1}</b><span>${esc(TP.TIEBREAKERS[k])}</span><button class="btn sm ghost" data-a="tbMove" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-a="tbMove" data-i="${i}" data-d="1" ${i < l.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sm ghost" data-a="tbDel" data-i="${i}">✕</button></div>`).join('') || '<small class="mut">Aucun critère : égalité parfaite départagée par la tête de série.</small>'}</div>${avail.length ? `<div class="row nw" style="margin-top:.5em"><select id="tbAdd">${avail.map((k) => `<option value="${k}">${esc(TP.TIEBREAKERS[k])}</option>`).join('')}</select><button class="btn sm" data-a="tbAdd">+ Ajouter</button></div>` : ''}</div>`;
  }
  A.tbMove = (d) => mutate((s) => { const l = s.settings.tiebreakers, i = +d.i, j = i + +d.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; });
  A.tbDel = (d) => mutate((s) => { s.settings.tiebreakers.splice(+d.i, 1); });
  A.tbAdd = () => mutate((s) => { s.settings.tiebreakers.push($('#tbAdd').value); });

  function tabSettings() {
    const x = S.settings, u = unit(), L = started(), K = S.ties.length > 0;
    const isG = x.format === 'groups', isL = x.format === 'league', isK = x.format === 'ko', isS = x.format === 'swiss';
    const noteL = L ? '🔒 Réglages figés après le lancement du tournoi.' : '';
    let h = '';
    h += sec('gen', '🏷️ Général',
      txt('meta.subtitle', 'Sous-titre', { ph: 'Catégorie, édition, sponsor…' }) + txt('meta.location', 'Lieu') + fld('Date', `<input type="date" data-p="settings.date" data-t="str" value="${esc(x.date)}">`) +
      txt('meta.organizer', 'Organisateur') + txt('meta.logo', 'Logo (emoji ou lettres)', { max: 4 }) + color('meta.accent', 'Couleur principale') +
      sel('meta.sport', 'Sport / jeu', Object.entries(TP.SPORTS).map(([k, s]) => [k, s.icon + ' ' + s.label]), { hook: 'sport', dis: L, h: L ? '' : 'Applique les points, la durée et les périodes habituels du sport (modifiables ensuite).' }) +
      sel('settings.format', 'Format du tournoi', Object.entries(TP.FORMATS), { hook: 'format', dis: L }) +
      txt('meta.publicUrl', 'Adresse publique (QR codes)', { ph: location.origin, max: 120, h: 'À remplir seulement si l’adresse affichée dans la barre du navigateur n’est pas celle que les spectateurs doivent utiliser.' }), '', noteL ? '' : '');
    h += sec('pts', '⭐ Points & bonus',
      chk('settings.allowDraw', 'Match nul possible', { dis: L }) + num('settings.ptsWin', 'Points : victoire', { min: 0, f: 1, step: 0.5 }) + (x.allowDraw ? num('settings.ptsDraw', 'Points : match nul', { min: 0, f: 1, step: 0.5 }) : '') + num('settings.ptsLoss', 'Points : défaite', { min: 0, f: 1, step: 0.5 }) +
      num('settings.ptsForfeitLoss', 'Points de l’équipe forfait', { f: 1, step: 0.5 }) + num('settings.forfeitScore', `Score accordé par forfait (${u}s)`, { min: 0 }) +
      num('settings.ptsPerGoal', `Points par ${u} marqué`, { f: 1, step: 0.1, min: 0 }) +
      num('settings.bonusBigWin', 'Bonus victoire large', { f: 1, step: 0.5, min: 0 }) + num('settings.bigWinMargin', `… à partir de (écart en ${u}s)`, { min: 1 }) +
      num('settings.bonusScore', 'Bonus offensif', { f: 1, step: 0.5, min: 0 }) + num('settings.bonusScoreMin', `… à partir de (${u}s marqués)`, { min: 1 }) +
      num('settings.bonusCleanSheet', `Bonus défensif (aucun ${u} encaissé)`, { f: 1, step: 0.5, min: 0 }) +
      num('settings.bonusNarrowLoss', 'Bonus défaite courte', { f: 1, step: 0.5, min: 0 }) + num('settings.narrowLossMargin', `… écart maximum (${u}s)`, { min: 1 }) +
      chk('settings.liveStandings', 'Classement provisoire pendant les matchs en cours'));
    h += sec('tb', '⚖️ Départage', tbEditor() + num('settings.fpYellow', 'Fair-play : points par carton jaune', { min: 0 }) + num('settings.fpRed', 'Fair-play : points par carton rouge', { min: 0 }));
    if (isG || isL) {
      h += sec('grp', '🧩 Poules',
        (isG ? num('settings.nbGroups', 'Nombre de poules', { min: 1, max: 16, dis: L }) : '') +
        sel('settings.groupMode', 'Répartition des équipes', [['random', 'Tirage au sort (clubs séparés)'], ['seeded', 'Par niveau (serpent)'], ['manual', 'Manuelle (onglet Équipes)']], { dis: L }) +
        (x.groupMode !== 'manual' ? chk('settings.clubSplit', 'Ne pas mettre deux équipes du même club dans la même poule', { dis: L, h: 'Renseignez le club de chaque équipe (onglet Équipes). Si c’est impossible (trop d’équipes d’un même club), le tirage limite les doublons.' }) : '') +
        sel('settings.groupNames', 'Noms des poules', [['letters', 'Poule A, B, C…'], ['numbers', 'Poule 1, 2, 3…']], { dis: L }) +
        sel('settings.groupLegs', 'Matchs par adversaire', [['1', 'Aller simple'], ['2', 'Aller-retour']], { t: 'int', dis: L }) +
        (isG ? chk('settings.koEnabled', 'Phase finale après les poules', { dis: L }) + (x.koEnabled ? num('settings.qualPerGroup', 'Qualifiés par poule', { min: 1, max: 8 }) + num('settings.wildcards', 'Repêchés (meilleurs suivants)', { min: 0, max: 16, h: 'Les meilleurs classés juste derrière les qualifiés, toutes poules confondues.' }) : '') : ''), noteL);
    }
    if (isG || isK) {
      const kn = K ? '🔒 La phase finale est déjà générée.' : '';
      h += sec('ko', '🏆 Phase finale',
        (isG && !x.koEnabled ? '<small class="mut wide">Activez la phase finale dans « Poules ».</small>' : '') +
        sel('settings.koSeeding', 'Placement dans le tableau', [['seeded', 'Têtes de série (1er vs dernier, évite les mêmes poules)'], ['cross', 'Croisé classique (1er A vs 2e B) — poules paires'], ['random', 'Tirage au sort']], { dis: K }) +
        sel('settings.koLegs', 'Confrontations (tours normaux)', [['1', 'Match sec'], ['2', 'Aller-retour']], { t: 'int', dis: K }) +
        sel('settings.finalLegs', 'Finale', [['1', 'Match sec'], ['2', 'Aller-retour']], { t: 'int', dis: K }) +
        sel('settings.placement', 'Matchs de classement', [['none', 'Aucun'], ['third', 'Petite finale (3e place)'], ['top8', 'Petite finale + places 5 à 8']], { dis: K, h: 'Les places 5 à 8 demandent un tableau d’au moins 8 équipes sans exemptions.' }) +
        chk('settings.koPens', 'Tirs au but en cas d’égalité', { h: 'Sinon, vous désignez le vainqueur manuellement.' }) +
        chk('settings.awayGoals', 'Règle des buts à l’extérieur (aller-retour)') +
        sel('settings.koType', 'Type de tableau', [['single', 'Élimination directe'], ['double', 'Double élimination (tableau des perdants)']], { dis: K, h: 'En double élimination, chaque équipe doit perdre deux fois pour être éliminée. Match sec uniquement, pas de petite finale.' }) +
        (x.koType === 'double' ? chk('settings.gfReset', 'Grande finale avec « reset »', { dis: K, h: 'Si le gagnant du tableau des perdants gagne la grande finale, un deuxième match est joué.' }) : ''), kn);
    }
    if (isS) h += sec('sw', '🔀 Système suisse', num('settings.swissRounds', 'Nombre de rondes', { min: 1, max: 15, dis: L }) + sel('settings.swissFirst', 'Première ronde', [['random', 'Au hasard'], ['seed', 'Par têtes de série (haut vs bas)']], { dis: L }) + sel('settings.swissBye', 'Exempt (nombre impair)', [['win', 'Compte comme une victoire'], ['draw', 'Compte comme un nul'], ['none', 'Aucun point']]), noteL);
    h += sec('plan', '📅 Planning',
      chk('settings.schedule', 'Planning automatique (heures et terrains)', { dis: L }) +
      fld('Heure de début', `<input type="time" data-p="settings.startTime" data-t="str" value="${esc(x.startTime)}">`) +
      area('settings.fields', 'Terrains (un par ligne)', { lines: 1, rows: 3, h: 'Ex : Terrain 1, Terrain 2… Les matchs sont répartis sur les terrains disponibles.' }).replace('data-t="lines"', 'data-t="lines" data-h="fields"') +
      chk('settings.autoShift', '⏱ Retard : décaler automatiquement les matchs suivants du terrain') + num('settings.shiftTol', 'Retard minimum pour décaler (min)', { min: 1, max: 30, h: 'Si un match démarre plus tard que prévu, les suivants glissent d’autant (le match en retard n’est pas reporté).' }) +
      chk('settings.callUpOn', '📣 Prévenir les équipes du prochain match (écran, téléphones des spectateurs, alerte)') + num('settings.callUpMin', 'Prévenir combien de minutes avant la fin du match en cours ?', { min: 1, max: 30, h: 'Ex : 5 = « Préparez-vous » apparaît 5 minutes avant la fin, avec le terrain. Désactivez la case pour ne rien afficher.' }) +
      num('settings.matchMin', ((isG && x.koEnabled) || isK) ? (isK ? 'Durée d’un match (min)' : 'Durée d’un match de poule (min)') : 'Durée d’un match (min)', { min: 1, h: 'Durée planifiée : le programme, le chrono et la prévision de fin s’en servent.' }) +
      per('settings.periods', ((isG && x.koEnabled) || isK) ? 'Poules : une ou deux mi-temps ?' : 'Une ou deux mi-temps ?', false) +
      (((isG && x.koEnabled) || isK) ? num('settings.koMin', 'Phase finale : durée d’un match (min)', { min: 0, max: 240, h: '0 = même durée que ci-dessus. Ex : 5 min en poule, 10 min à partir des quarts.' }) + per('settings.koPer', 'Phase finale : une ou deux mi-temps ?', true) + num('settings.finalMin', 'Finale : durée (min)', { min: 0, max: 240, h: '0 = comme la phase finale. Ex : 15 min.' }) + per('settings.finalPer', 'Finale : une ou deux mi-temps ?', true) +
        '<details style="margin:.4em 0"><summary class="mut" style="cursor:pointer">Détail par tour (facultatif)</summary>' + num('settings.r16Min', 'Huitièmes de finale (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.r16Per', 'Huitièmes de finale : mi-temps', true) + num('settings.qfMin', 'Quarts de finale (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.qfPer', 'Quarts de finale : mi-temps', true) + num('settings.sfMin', 'Demi-finales (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.sfPer', 'Demi-finales : mi-temps', true) + num('settings.thirdMin', 'Match pour la 3e place / classement (min)', { min: 0, max: 240, h: '0 = comme la phase finale' }) + per('settings.thirdPer', 'Match pour la 3e place / classement : mi-temps', true) + '</details>' : '') +
      num('settings.breakMin', 'Pause entre deux matchs (min)', { min: 0 }) +
      fld('Pause de midi : début', `<input type="time" data-p="settings.lunchStart" data-t="str" value="${esc(x.lunchStart || '12:30')}">`) + num('settings.lunchMin', 'Pause de midi : durée (min, 0 = aucune)', { min: 0, max: 240 }) + progBox() +
      num('settings.restGap', 'Matchs de repos minimum par équipe', { min: 0, max: 5, h: 'Évite d’enchaîner une équipe quand c’est possible.' }) +
      ((isG || isK) ? num('settings.koPauseMin', 'Pause avant la phase finale (min)', { min: 0 }) : ''), L ? 'Les horaires déjà créés se modifient dans l’onglet Matchs.' : '');
    h += sec('live', '⏱️ Match en direct',
      '<div class="hint" style="margin:.3em 0">Mi-temps et durées : voir « Planning » ci-dessus (une période dure la durée du match ÷ le nombre de périodes).</div>' +
      chk('settings.clockDown', 'Chrono à rebours (temps restant)') + chk('settings.clockContinuous', 'Chrono continu entre les périodes (45′ → 90′)') +
      chk('settings.trackScorers', `Suivre les ${u}s (événements, buteurs)`) + chk('settings.askScorer', 'Demander le nom du joueur à chaque marque') + chk('settings.cards', 'Cartons jaunes / rouges') +
      num('settings.autoEndAt', `Fin automatique à X ${u}s (0 = désactivé)`, { min: 0, h: 'Ex : 13 en pétanque, 10 au baby-foot.' }));
    h += sec('reg', '📝 Inscriptions & capitaines',
      chk('settings.regOpen', 'Inscriptions en ligne ouvertes', { h: 'Lien et QR code dans l’onglet Partage. Seulement avant le lancement.' }) +
      chk('settings.regAuto', 'Accepter automatiquement (sans validation)') + num('settings.maxTeams', 'Nombre maximum d’équipes (0 = illimité)', { min: 0, max: 128 }) +
      chk('settings.regPlayers', 'Exiger la liste des joueurs à l’inscription') +
      sel('settings.reportMode', 'Score saisi par les capitaines', [['off', 'Désactivé'], ['validate', 'Les deux saisissent, vous validez'], ['auto', 'Validation automatique si les deux scores concordent']], { h: 'Pour les tournois sans arbitre. Chaque capitaine a un lien personnel (onglet Partage).' }));
    h += sec('plyr', '🧑‍🤝‍🧑 Joueurs & suspensions',
      chk('settings.suspensions', 'Suspensions automatiques', { h: 'Active le suivi des cartons par joueur. Les joueurs suspendus sont signalés dans les listes.' }) +
      num('settings.suspYellows', 'Jaunes cumulés pour un match de suspension', { min: 1, max: 10 }) + num('settings.suspRed', 'Matchs de suspension après un rouge', { min: 0, max: 10 }));
    h += sec('snd', '🔊 Sons & compte à rebours',
      chk('display.sounds.on', 'Sons sur l’écran projeté', { h: 'Le navigateur de l’écran demande un clic une première fois pour autoriser le son.' }) + num('display.sounds.vol', 'Volume (0 à 1)', { f: 1, min: 0, max: 1, step: 0.1 }) +
      sel('display.sounds.goal', 'Son de but', SOUNDS) + sel('display.sounds.end', 'Son de fin de match', SOUNDS) + sel('display.sounds.start', 'Son de coup d’envoi', SOUNDS) + sel('display.sounds.count', 'Son du compte à rebours', SOUNDS) +
      txt('display.sounds.goalUrl', 'Musique de but personnalisée (adresse https://…mp3)', { max: 300 }) + txt('display.sounds.endUrl', 'Son de fin personnalisé (adresse)', { max: 300 }) + txt('display.sounds.startUrl', 'Son de début personnalisé (adresse)', { max: 300 }) +
      num('settings.countdownSec', 'Compte à rebours avant le coup d’envoi (secondes, 0 = aucun)', { min: 0, max: 60 }));
    h += sec('soc', '🎉 Public interactif',
      chk('public.predictions', '🔮 Pronostics + classement des pronostiqueurs') + num('settings.predExact', 'Points : score exact', { min: 0 }) + num('settings.predOutcome', 'Points : bon résultat', { min: 0 }) +
      chk('public.mvp', '⭐ Vote du joueur du match (nécessite les listes de joueurs)') + chk('public.photos', '📸 Mur de photos (les photos passent par l’onglet Demandes)') +
      sel('public.theme', 'Thème de la page spectateurs', [['', 'Le même que l’écran projeté'], ...THEMES]) +
      chk('public.showMenu', '🍔 Afficher la buvette sur la page spectateurs') + chk('public.showStats', '📈 Afficher statistiques et palmarès') +
      txt('public.diplomaText', 'Texte des diplômes', { max: 120 }) + txt('public.signature', 'Signature des diplômes', { max: 80, ph: 'Le comité d’organisation' }));
    h += sec('menu', '🍔 Menu & buvette',
      txt('menu.hours', 'Horaires', { ph: 'Ouvert 10h – 18h', max: 80 }) + txt('menu.note', 'Note (plat du jour, promo…)', { max: 120 }) +
      area('menu.items', 'Articles (un par ligne : « Nom | prix »)', { lines: 1, rows: 6, ph: 'Sandwich | 4 €\nBoisson | 1,50 €' }));
    h += sec('pub', '📱 Infos publiques',
      area('public.info', 'Informations pour les spectateurs', { rows: 5, ph: 'Adresse, buvette, parking, règlement, programme de la journée…' }) +
      chk('public.showScorers', 'Afficher les buteurs') + chk('public.showBracket', 'Afficher le tableau final') + chk('public.showSchedule', 'Afficher le planning complet') + chk('public.allowFollow', 'Autoriser « suivre mon équipe » (alertes)'));
    return `<h2 class="sec">⚙️ Paramètres <small class="mut">enregistrés automatiquement, appliqués en direct</small></h2><div class="card row nw" style="justify-content:space-between;align-items:center;margin-bottom:.8em"><span>${isSimple() ? '🟢 <b>Mode simple</b> : seulement l’essentiel.' : '🛠️ <b>Mode avancé</b> : tous les réglages.'}</span><button class="btn sm" data-a="toggleSimple">${isSimple() ? 'Passer en mode avancé' : 'Passer en mode simple'}</button></div>${h}`;
  }

