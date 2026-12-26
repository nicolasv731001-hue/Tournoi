/* control.js — partie 3/6 : Onglets Équipes et Paramètres.
   ATTENTION : les 6 fichiers control.N-*.js sont ASSEMBLÉS dans l'ordre (par le serveur et par build-single.js) en un seul control.js :
   ils partagent la même portée, ils ne sont donc pas valides un par un (contrôle : node check.js). */
  /* ============ Onglet : Équipes ============ */
  function tabTeams() {
    const lock = started(), x = S.settings, manual = x.groupMode === 'manual' && (x.format === 'groups' || x.format === 'league') && !lock;
    const G = x.format === 'league' ? 1 : x.nbGroups;
    const rows = S.teams.map((t, i) => `<div class="trow"><input type="color" data-p="teams.${i}.color" data-t="str" value="${esc(TP.safeColor(t.color))}"><input type="text" data-p="teams.${i}.name" data-t="str" data-h="tname" value="${esc(t.name)}" maxlength="40"><input class="shortc" type="text" data-p="teams.${i}.short" data-t="str" data-h="upper" value="${esc(t.short)}" maxlength="4" title="Code court"><input type="number" min="0" max="99" data-p="teams.${i}.seed" data-t="int" value="${t.seed || ''}" placeholder="–" title="Tête de série (1 = meilleure)">${manual ? `<select data-p="teams.${i}.group" data-t="int">${Array.from({ length: G }, (_, g) => `<option value="${g}" ${(t.group | 0) === g ? 'selected' : ''}>Poule ${String.fromCharCode(65 + g)}</option>`).join('')}</select>` : '<span></span>'}<button class="btn sm ghost" data-a="delTeam" data-id="${t.id}" ${lock ? 'disabled title="Impossible après le lancement"' : ''}>✕</button></div>`).join('');
    return `<h2 class="sec">👥 Équipes <small class="mut">${S.teams.length} inscrite(s)</small></h2>
    ${lock ? '<div class="lockn" style="border-radius:10px;margin-bottom:.8em">Le tournoi est lancé : vous pouvez renommer les équipes et changer leurs couleurs, mais plus en ajouter ni en retirer. Pour repartir de zéro : onglet Données → Réinitialiser.</div>' : ''}
    ${lock ? '' : `<div class="card"><div class="row nw"><input type="text" id="newTeam" placeholder="Nom de l’équipe puis Entrée" maxlength="40" autocomplete="off"><button class="btn pri" data-a="addTeam">+ Ajouter</button></div>
      <details style="margin-top:.7em"><summary class="mut" style="cursor:pointer">Importer une liste d’équipes (coller, fichier, photo)</summary><div class="row" style="gap:.4rem;flex-wrap:wrap;margin:.5em 0"><label class="btn sm" style="cursor:pointer">📄 Fichier (.csv, .txt)<input type="file" accept=".csv,.txt,.tsv,text/plain,text/csv" data-impfile hidden></label><label class="btn sm" style="cursor:pointer">📷 Photo d’une liste<input type="file" accept="image/*" data-impphoto hidden></label></div><textarea id="bulk" rows="6" placeholder="Une équipe par ligne (ou séparées par des virgules). Un fichier ou une photo remplit cette zone : vérifiez avant d’ajouter." style="margin:.5em 0"></textarea><button class="btn" data-a="bulkTeams">Ajouter la liste</button></details>
      <div class="row" style="margin-top:.7em"><button class="btn sm" data-a="demo">+ 8 équipes de démo</button><button class="btn sm" data-a="shuffleSeeds" ${S.teams.length < 2 ? 'disabled' : ''}>🎲 Tirer les têtes de série au sort</button><button class="btn sm ghost" data-a="clearSeeds">Effacer les séries</button></div></div>`}
    <div class="card" style="margin-top:1em"><div class="trow h"><span></span><span>Équipe</span><span class="shortc">Code</span><span>Série</span><span>${manual ? 'Poule' : ''}</span><span></span></div>${rows || '<div class="empty">Aucune équipe pour l’instant.</div>'}</div>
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
      const txt = await f.text(); const l = parseTeamList(txt); $('#bulk').value = l.join('\n'); UI.toast(`${l.length} équipe(s) lues : vérifiez puis cliquez sur « Ajouter la liste »`, 'ok', 5000); t.value = '';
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
    return `<div class="row" style="margin-bottom:.5em;flex-wrap:wrap;gap:.4em">${lg ? `<img src="${esc(lg)}" alt="" style="height:2.4em;width:2.4em;object-fit:contain;border-radius:6px;background:#fff2">` : '<span class="mut">Pas de logo</span>'}<label class="btn sm" style="cursor:pointer">🖼 Logo…<input type="file" accept="image/*" data-logo="${t.id}" hidden></label><button class="btn sm ghost" data-a="logoUrl" data-id="${t.id}">🔗 Adresse</button>${lg ? `<button class="btn sm ghost" data-a="logoDel" data-id="${t.id}">✕</button>` : ''}</div>`;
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
  A.logoUrl = async (d) => { const v = await ask('Logo de l’équipe', 'Adresse https:// de l’image', ''); if (v == null) return; if (v && !TP.safeLogo(v)) return UI.toast('Adresse invalide (https:// obligatoire)', 'warn'); mutate((s) => { TP.team(s, d.id).logo = v; }); };
  A.logoDel = (d) => mutate((s) => { TP.team(s, d.id).logo = ''; });
  function playersField(el) {
    const txt = el.value, id = el.dataset.pl;
    mutate((s) => {
      const t = TP.team(s, id), old = t.players || [];
      t.players = TP.parsePlayers(txt).map((p) => { const o = old.find((x) => x.name.toLowerCase() === p.name.toLowerCase()); if (o) p.id = o.id; return p; });
    });
  }
  A.addTeam = () => { const i = $('#newTeam'); if (!i) return; const v = i.value.trim(); if (!v) return; const ok = mutate((s) => !!TP.addTeam(s, v)); if (!ok) UI.toast('Nom vide ou déjà utilisé', 'warn'); const n = $('#newTeam'); if (n) { n.value = ''; n.focus(); } };
  A.bulkTeams = () => { const v = $('#bulk').value.split(/[\n;,]+/).map((x) => x.trim()).filter(Boolean); if (!v.length) return; let n = 0; mutate((s) => v.forEach((x) => { if (TP.addTeam(s, x)) n++; })); UI.toast(`${n} équipe(s) ajoutée(s)`, 'ok'); };
  A.delTeam = (d) => mutate((s) => { s.teams = s.teams.filter((t) => t.id !== d.id); });
  A.shuffleSeeds = () => mutate((s) => TP.shuffle(s.teams.map((t) => t.id)).forEach((id, i) => { TP.team(s, id).seed = i + 1; }));
  A.clearSeeds = () => mutate((s) => s.teams.forEach((t) => { t.seed = 0; }));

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
        sel('settings.groupMode', 'Répartition des équipes', [['random', 'Tirage au sort'], ['seeded', 'Par têtes de série (serpent)'], ['manual', 'Manuelle (onglet Équipes)']], { dis: L }) +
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

