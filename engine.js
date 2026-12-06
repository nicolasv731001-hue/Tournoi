/* Tournoi Pro — moteur (logique pure, partagé serveur / navigateur) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TP = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TP = {};

  /* ============ Utilitaires ============ */
  const pad = (n) => String(n).padStart(2, '0');
  const uid = (p) => (p || '') + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-3);
  const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  TP.uid = uid;
  TP.shuffle = shuffle;
  TP.clone = (o) => JSON.parse(JSON.stringify(o));
  TP.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  TP.fmtT = (t) => (t == null ? '--:--' : pad(Math.floor(t / 60) % 24) + ':' + pad(Math.round(t % 60)));
  TP.parseT = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : 540; };
  TP.safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#64748b');

  TP.COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#e11d48', '#eab308', '#0ea5e9', '#10b981', '#d946ef'];
  TP.DEMO_TEAMS = ['Les Lions', 'Les Aigles', 'Les Requins', 'Les Tigres', 'Les Faucons', 'Les Loups', 'Les Dragons', 'Les Panthères', 'Les Cobras', 'Les Ours', 'Les Renards', 'Les Taureaux'];

  /* ============ Sports (préréglages) ============ */
  TP.SPORTS = {
    football: { label: 'Football', icon: '⚽', unit: 'but', draw: true, win: 3, dr: 1, loss: 0, periods: 2, pmin: 20, auto: 0 },
    futsal: { label: 'Futsal', icon: '⚽', unit: 'but', draw: true, win: 3, dr: 1, loss: 0, periods: 2, pmin: 15, auto: 0 },
    basket: { label: 'Basket', icon: '🏀', unit: 'point', draw: false, win: 2, dr: 1, loss: 1, periods: 4, pmin: 10, auto: 0 },
    handball: { label: 'Handball', icon: '🤾', unit: 'but', draw: true, win: 2, dr: 1, loss: 0, periods: 2, pmin: 20, auto: 0 },
    volley: { label: 'Volley-ball', icon: '🏐', unit: 'set', draw: false, win: 2, dr: 1, loss: 0, periods: 1, pmin: 30, auto: 0 },
    rugby: { label: 'Rugby', icon: '🏉', unit: 'point', draw: true, win: 4, dr: 2, loss: 0, periods: 2, pmin: 20, auto: 0 },
    hockey: { label: 'Hockey', icon: '🏑', unit: 'but', draw: true, win: 3, dr: 1, loss: 0, periods: 2, pmin: 15, auto: 0 },
    petanque: { label: 'Pétanque', icon: '🎯', unit: 'point', draw: false, win: 1, dr: 0, loss: 0, periods: 1, pmin: 45, auto: 13 },
    babyfoot: { label: 'Baby-foot', icon: '🕹️', unit: 'but', draw: false, win: 1, dr: 0, loss: 0, periods: 1, pmin: 10, auto: 10 },
    pingpong: { label: 'Tennis de table', icon: '🏓', unit: 'set', draw: false, win: 1, dr: 0, loss: 0, periods: 1, pmin: 20, auto: 3 },
    tennis: { label: 'Tennis / Padel', icon: '🎾', unit: 'set', draw: false, win: 1, dr: 0, loss: 0, periods: 1, pmin: 60, auto: 2 },
    jeux: { label: 'Jeux / Quiz', icon: '🎲', unit: 'point', draw: true, win: 3, dr: 1, loss: 0, periods: 1, pmin: 15, auto: 0 },
    custom: { label: 'Autre', icon: '🏅', unit: 'point', draw: true, win: 3, dr: 1, loss: 0, periods: 1, pmin: 15, auto: 0 },
  };

  TP.FORMATS = {
    groups: 'Poules + phase finale',
    league: 'Championnat (tous contre tous)',
    ko: 'Élimination directe',
    swiss: 'Système suisse',
  };

  TP.TIEBREAKERS = {
    h2hPts: 'Confrontations directes : points',
    h2hDiff: 'Confrontations directes : différence',
    h2hGf: 'Confrontations directes : marqués',
    diff: 'Différence générale',
    gf: 'Marqués (général)',
    ga: 'Moins d’encaissés',
    wins: 'Nombre de victoires',
    fairplay: 'Fair-play (moins de cartons)',
    buchholz: 'Buchholz (force des adversaires)',
    seed: 'Tête de série',
    draw: 'Tirage au sort',
  };

  TP.defaultSettings = (sport) => {
    const sp = TP.SPORTS[sport] || TP.SPORTS.football;
    return {
      format: 'groups',
      // Points
      allowDraw: sp.draw, ptsWin: sp.win, ptsDraw: sp.dr, ptsLoss: sp.loss, ptsForfeitLoss: 0, forfeitScore: 3,
      ptsPerGoal: 0, bonusBigWin: 0, bigWinMargin: 3, bonusScore: 0, bonusScoreMin: 4, bonusCleanSheet: 0, bonusNarrowLoss: 0, narrowLossMargin: 1,
      tiebreakers: ['h2hPts', 'diff', 'gf', 'wins'], fpYellow: 1, fpRed: 3, liveStandings: true,
      // Poules
      nbGroups: 2, groupLegs: 1, groupMode: 'random', groupNames: 'letters', qualPerGroup: 2, wildcards: 0,
      // Phase finale
      koEnabled: true, koSeeding: 'seeded', koLegs: 1, finalLegs: 1, placement: 'third', awayGoals: false, koPens: true,
      // Suisse
      swissRounds: 4, swissFirst: 'random', swissBye: 'win',
      // Planning
      schedule: true, date: '', startTime: '09:00', fields: ['Terrain 1'], matchMin: 15, breakMin: 5, restGap: 1, koPauseMin: 15,
      // Match en direct
      periods: sp.periods, periodMin: sp.pmin, clockDown: false, clockContinuous: true, trackScorers: true, askScorer: false, cards: true, autoEndAt: sp.auto,
    };
  };

  TP.applySport = (S, sport) => {
    const sp = TP.SPORTS[sport] || TP.SPORTS.custom;
    Object.assign(S, { allowDraw: sp.draw, ptsWin: sp.win, ptsDraw: sp.dr, ptsLoss: sp.loss, periods: sp.periods, periodMin: sp.pmin, autoEndAt: sp.auto });
    if (sport === 'rugby') Object.assign(S, { bonusNarrowLoss: 1, narrowLossMargin: 7 });
    else Object.assign(S, { bonusNarrowLoss: 0 });
  };

  TP.defaultDisplay = () => ({
    mode: 'auto', scene: 'live', pinMatch: null, sceneSec: 12, liveFirst: true,
    scenes: { live: true, standings: true, next: true, results: true, bracket: true, scorers: true, qr: true, sponsors: false, message: false },
    perPage: 8, showQR: true, theme: 'night', scale: 1, ticker: true, goalOverlay: true, overlaySec: 7, showClock: true,
    message: '', sponsors: [], standingsExtra: true,
  });

  TP.defaultPublic = () => ({ info: '', showScorers: true, showBracket: true, showSchedule: true, allowFollow: true });

  TP.newState = (o) => {
    o = o || {};
    const sport = TP.SPORTS[o.sport] ? o.sport : 'football';
    const S = TP.defaultSettings(sport);
    S.format = TP.FORMATS[o.format] ? o.format : 'groups';
    if (S.format === 'league') { S.nbGroups = 1; S.koEnabled = false; }
    if (S.format === 'ko') S.koEnabled = true;
    return {
      v: 1, id: o.id || null,
      meta: { name: o.name || 'Mon tournoi', subtitle: '', sport, logo: TP.SPORTS[sport].icon, location: '', organizer: '', accent: '#3b82f6', publicUrl: '' },
      settings: S, teams: [], groups: [], matches: [], ties: [], swiss: null, phase: 'setup',
      display: TP.defaultDisplay(), public: TP.defaultPublic(), announcements: [], event: null, created: Date.now(),
    };
  };

  // Complète un état ancien avec les valeurs par défaut manquantes
  TP.hydrate = (st) => {
    const d = TP.newState({ sport: st.meta && st.meta.sport });
    st.settings = Object.assign(d.settings, st.settings || {});
    st.display = Object.assign(d.display, st.display || {});
    st.display.scenes = Object.assign(d.display.scenes, (st.display || {}).scenes || {});
    st.public = Object.assign(d.public, st.public || {});
    st.meta = Object.assign(d.meta, st.meta || {});
    ['teams', 'groups', 'matches', 'ties', 'announcements'].forEach((k) => { if (!Array.isArray(st[k])) st[k] = []; });
    if (!st.phase) st.phase = 'setup';
    return st;
  };

  TP.demoTeams = (state, n) => {
    state.teams = [];
    TP.DEMO_TEAMS.slice(0, n || 8).forEach((nm, i) => TP.addTeam(state, nm));
  };

  /* ============ Équipes ============ */
  TP.addTeam = (state, name) => {
    name = String(name || '').trim().slice(0, 40);
    if (!name) return null;
    if (state.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return null;
    const i = state.teams.length;
    const t = { id: uid('t'), name, short: name.replace(/^(les?|la|l'|fc|as|us)\s+/i, '').slice(0, 3).toUpperCase(), color: TP.COLORS[i % TP.COLORS.length], seed: 0, group: 0 };
    state.teams.push(t);
    return t;
  };
  TP.team = (S, id) => (id ? S.teams.find((t) => t.id === id) || null : null);
  TP.tname = (S, id) => { const t = TP.team(S, id); return t ? t.name : '?'; };
  TP.match = (S, id) => S.matches.find((m) => m.id === id) || null;
  TP.tie = (S, id) => (S.ties || []).find((t) => t.id === id) || null;

  /* ============ Matchs ============ */
  const newClock = () => ({ run: false, at: 0, acc: 0, period: 1 });
  function mkMatch(o) {
    return Object.assign({ id: uid('m'), stage: 'group', group: null, round: 1, tie: null, leg: 1, a: null, b: null, sa: null, sb: null, pa: null, pb: null, status: 'scheduled', t: null, field: null, clock: newClock(), events: [], forfeit: null, bye: false, note: '', startedAt: null, endedAt: null }, o);
  }
  function resetMatch(m) {
    Object.assign(m, { sa: null, sb: null, pa: null, pb: null, status: 'scheduled', clock: newClock(), events: [], forfeit: null, startedAt: null, endedAt: null });
  }
  TP.resetMatch = resetMatch;

  // Score effectif (forfait pris en compte)
  TP.effScore = (m, S) => {
    let sa = m.sa == null ? 0 : +m.sa, sb = m.sb == null ? 0 : +m.sb;
    if (m.forfeit === 'a') { sa = 0; sb = Math.max(0, +S.forfeitScore || 0); }
    if (m.forfeit === 'b') { sb = 0; sa = Math.max(0, +S.forfeitScore || 0); }
    return [sa, sb];
  };

  TP.matchLabel = (S, m) => {
    if (m.stage === 'group') { const g = S.groups[m.group]; return (g ? g.name : 'Poule') + ' · J' + m.round; }
    if (m.stage === 'swiss') return 'Ronde ' + m.round;
    const t = TP.tie(S, m.tie);
    if (!t) return 'Match';
    const legs = S.matches.filter((x) => x.tie === t.id).length;
    return t.name + (legs > 1 ? (m.leg === 1 ? ' (aller)' : ' (retour)') : '');
  };

  TP.srcLabel = (S, src) => {
    if (!src) return 'À déterminer';
    if (src.t === 'team') return TP.tname(S, src.id);
    if (src.t === 'bye') return 'Exempt';
    const t = TP.tie(S, src.tie);
    return (src.t === 'win' ? 'Vainqueur ' : 'Perdant ') + (t ? t.short : '?');
  };
  // Nom à afficher pour un côté d'un match (équipe connue ou placeholder)
  TP.sideName = (S, m, side) => {
    const id = side === 'a' ? m.a : m.b;
    if (id) return TP.tname(S, id);
    if (m.bye && side === 'b') return 'Exempt';
    const t = TP.tie(S, m.tie);
    if (!t) return 'À déterminer';
    const swap = m.leg === 2;
    const src = (side === 'a') !== swap ? t.srcA : t.srcB;
    return TP.srcLabel(S, src);
  };

  /* ============ Statistiques & classements ============ */
  TP.emptyRow = (id) => ({ id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, diff: 0, pts: 0, fp: 0, buch: 0, live: false });

  function outcome(m, sa, sb, S) {
    const r = { a: { pts: 0, res: 'd' }, b: { pts: 0, res: 'd' } };
    if (sa > sb) { r.a.res = 'w'; r.b.res = 'l'; } else if (sb > sa) { r.b.res = 'w'; r.a.res = 'l'; }
    const base = (res) => (res === 'w' ? S.ptsWin : res === 'd' ? S.ptsDraw : S.ptsLoss);
    r.a.pts = base(r.a.res); r.b.pts = base(r.b.res);
    if (m.forfeit === 'a') r.a.pts = S.ptsForfeitLoss;
    if (m.forfeit === 'b') r.b.pts = S.ptsForfeitLoss;
    const goals = { a: sa, b: sb }, conc = { a: sb, b: sa };
    ['a', 'b'].forEach((k) => {
      const o = r[k];
      if (S.ptsPerGoal) o.pts += goals[k] * S.ptsPerGoal;
      if (S.bonusScore && goals[k] >= S.bonusScoreMin) o.pts += S.bonusScore;
      if (S.bonusCleanSheet && conc[k] === 0) o.pts += S.bonusCleanSheet;
      if (S.bonusBigWin && o.res === 'w' && goals[k] - conc[k] >= S.bigWinMargin) o.pts += S.bonusBigWin;
      if (S.bonusNarrowLoss && o.res === 'l' && conc[k] - goals[k] <= S.narrowLossMargin) o.pts += S.bonusNarrowLoss;
    });
    return r;
  }

  TP.computeRows = (ids, matches, S, o) => {
    o = o || {};
    const rows = {};
    ids.forEach((id) => (rows[id] = TP.emptyRow(id)));
    for (const m of matches) {
      const counted = m.status === 'done' || (o.live && m.status === 'live');
      if (m.status === 'live' && rows[m.a]) rows[m.a].live = true;
      if (m.status === 'live' && rows[m.b]) rows[m.b].live = true;
      if (!counted) continue;
      if (m.bye) { const r = rows[m.a]; if (r) { r.p++; r.w++; r.pts += S.swissBye === 'draw' ? S.ptsDraw : S.swissBye === 'none' ? 0 : S.ptsWin; } continue; }
      const A = rows[m.a], B = rows[m.b];
      if (!A || !B) continue;
      const [sa, sb] = TP.effScore(m, S);
      const out = outcome(m, sa, sb, S);
      A.p++; B.p++; A.gf += sa; A.ga += sb; B.gf += sb; B.ga += sa;
      A.pts += out.a.pts; B.pts += out.b.pts;
      A[out.a.res]++; B[out.b.res]++;
      if (S.cards) (m.events || []).forEach((e) => {
        const r = e.side === 'a' ? A : B;
        if (e.type === 'yellow') r.fp += S.fpYellow; else if (e.type === 'red') r.fp += S.fpRed;
      });
    }
    ids.forEach((id) => { rows[id].diff = rows[id].gf - rows[id].ga; });
    return rows;
  };

  // Classement d'un ensemble d'équipes à partir des matchs donnés
  TP.rank = (state, ids, matches, o) => {
    o = o || {};
    const S = state.settings;
    const live = o.live !== undefined ? o.live : S.liveStandings;
    const rows = TP.computeRows(ids, matches, S, { live });
    const list = ids.map((id) => rows[id]);
    for (const m of matches) {
      if (!(m.status === 'done' || (live && m.status === 'live')) || m.bye || !rows[m.a] || !rows[m.b]) continue;
      rows[m.a].buch += rows[m.b].pts; rows[m.b].buch += rows[m.a].pts;
    }
    const seedOf = (id) => { const t = TP.team(state, id); return t && t.seed > 0 ? t.seed : 999; };
    const keyOf = (c, mini) => ({
      diff: (r) => r.diff, gf: (r) => r.gf, ga: (r) => -r.ga, wins: (r) => r.w, fairplay: (r) => -r.fp, buchholz: (r) => r.buch,
      seed: (r) => -seedOf(r.id), draw: (r) => hash(r.id) % 100000,
      h2hPts: (r) => mini()[r.id].pts, h2hDiff: (r) => mini()[r.id].diff, h2hGf: (r) => mini()[r.id].gf,
    }[c]);
    const crit = (S.tiebreakers || []).slice();
    const breakTies = (grp, cr) => {
      if (grp.length <= 1) return grp;
      if (!cr.length) return grp.slice().sort((x, y) => seedOf(x.id) - seedOf(y.id) || TP.tname(state, x.id).localeCompare(TP.tname(state, y.id)));
      const c = cr[0];
      let cache = null;
      const mini = () => cache || (cache = TP.computeRows(grp.map((r) => r.id), matches, S, { live }));
      const f = keyOf(c, mini);
      if (!f) return breakTies(grp, cr.slice(1));
      const sorted = grp.slice().sort((x, y) => f(y) - f(x));
      const out = [];
      let i = 0;
      while (i < sorted.length) {
        let j = i;
        while (j < sorted.length && f(sorted[j]) === f(sorted[i])) j++;
        const part = sorted.slice(i, j);
        out.push(...(part.length === grp.length ? breakTies(part, cr.slice(1)) : breakTies(part, cr)));
        i = j;
      }
      return out;
    };
    list.sort((x, y) => y.pts - x.pts);
    const out = [];
    let i = 0;
    while (i < list.length) {
      let j = i;
      while (j < list.length && list[j].pts === list[i].pts) j++;
      out.push(...breakTies(list.slice(i, j), crit));
      i = j;
    }
    out.forEach((r, k) => { r.rank = k + 1; });
    return out;
  };

  TP.groupRank = (state, gi, o) => {
    const g = state.groups[gi];
    if (!g) return [];
    return TP.rank(state, g.teams, state.matches.filter((m) => m.stage === 'group' && m.group === gi), o);
  };
  TP.swissRank = (state, o) => TP.rank(state, state.teams.map((t) => t.id), state.matches.filter((m) => m.stage === 'swiss'), o);

  /* ============ Poules ============ */
  TP.roundRobin = (ids) => {
    const t = ids.slice();
    if (t.length % 2) t.push(null);
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const rd = [];
      for (let i = 0; i < n / 2; i++) {
        const a = t[i], b = t[n - 1 - i];
        if (a && b) rd.push(r % 2 && i === 0 ? [b, a] : [a, b]);
      }
      rounds.push(rd);
      t.splice(1, 0, t.pop());
    }
    return rounds;
  };

  TP.makeGroups = (state) => {
    const S = state.settings;
    const G = S.format === 'league' ? 1 : Math.max(1, S.nbGroups | 0);
    const groups = Array.from({ length: G }, () => []);
    if (S.groupMode === 'manual') {
      state.teams.forEach((t) => groups[Math.min(G - 1, Math.max(0, t.group | 0))].push(t.id));
    } else if (S.groupMode === 'seeded') {
      const sorted = state.teams.map((t, i) => ({ t, i })).sort((x, y) => (x.t.seed > 0 ? x.t.seed : 9999) - (y.t.seed > 0 ? y.t.seed : 9999) || x.i - y.i);
      sorted.forEach((o, i) => { const row = Math.floor(i / G); let col = i % G; if (row % 2) col = G - 1 - col; groups[col].push(o.t.id); });
    } else {
      shuffle(state.teams.map((t) => t.id)).forEach((id, i) => groups[i % G].push(id));
    }
    state.groups = groups.map((tids, i) => ({
      name: G === 1 ? (S.format === 'league' ? 'Championnat' : 'Poule unique') : 'Poule ' + (S.groupNames === 'numbers' ? i + 1 : String.fromCharCode(65 + i)),
      teams: tids,
    }));
  };

  TP.validateStart = (state) => {
    const S = state.settings, errs = [], n = state.teams.length;
    if (n < 2) errs.push('Il faut au moins 2 équipes.');
    if (S.format === 'groups' || S.format === 'league') {
      const G = S.format === 'league' ? 1 : S.nbGroups | 0;
      if (G < 1) errs.push('Nombre de poules invalide.');
      if (n < G * 2) errs.push(`${n} équipes ne suffisent pas pour ${G} poules (minimum 2 par poule).`);
      if (S.groupMode === 'manual') {
        const cnt = Array(G).fill(0);
        state.teams.forEach((t) => { cnt[Math.min(G - 1, Math.max(0, t.group | 0))]++; });
        cnt.forEach((c, i) => { if (c < 2) errs.push(`La poule ${i + 1} a moins de 2 équipes (répartition manuelle).`); });
      }
      if (S.format === 'groups' && S.koEnabled && G * S.qualPerGroup + (S.wildcards | 0) < 2) errs.push('Il faut au moins 2 qualifiés pour la phase finale.');
      if (S.format === 'groups' && S.koEnabled && G > 0 && S.qualPerGroup > Math.floor(n / G)) errs.push('Trop de qualifiés par poule par rapport à la taille des poules.');
    }
    if (S.format === 'swiss' && S.swissRounds < 1) errs.push('Nombre de rondes invalide.');
    if (S.schedule && (!S.fields || !S.fields.length)) errs.push('Ajoutez au moins un terrain (ou désactivez le planning automatique).');
    if (n > 64) errs.push('Maximum 64 équipes.');
    return errs;
  };

  TP.start = (state) => {
    const S = state.settings;
    if (S.format === 'league') { S.nbGroups = 1; S.koEnabled = false; }
    const errs = TP.validateStart(state);
    if (errs.length) return { ok: false, errors: errs };
    state.matches = []; state.ties = []; state.groups = []; state.swiss = null;
    if (S.format === 'ko') {
      const list = state.teams.map((t, i) => ({ id: t.id, group: null, rank: 0, seed: t.seed > 0 ? t.seed : 1000 + i }));
      TP.buildKO(state, list);
      TP.refreshKO(state);
      TP.scheduleKO(state);
    } else if (S.format === 'swiss') {
      state.swiss = { round: 0, total: S.swissRounds };
      TP.swissNext(state);
    } else {
      TP.makeGroups(state);
      state.groups.forEach((g, gi) => {
        const rounds = TP.roundRobin(g.teams);
        const legs = S.groupLegs === 2 ? 2 : 1;
        for (let leg = 1; leg <= legs; leg++) {
          rounds.forEach((rd, ri) => rd.forEach(([a, b]) => {
            state.matches.push(mkMatch({ stage: 'group', group: gi, round: (leg - 1) * rounds.length + ri + 1, leg, a: leg === 1 ? a : b, b: leg === 1 ? b : a }));
          }));
        }
      });
      TP.scheduleGroups(state);
    }
    state.phase = 'running';
    state.startedAt = Date.now();
    state.event = { id: uid('e'), type: 'phase', ts: Date.now(), title: 'Le tournoi commence !', sub: state.meta.name };
    return { ok: true };
  };

  TP.resetTournament = (state, keepTeams) => {
    state.matches = []; state.ties = []; state.groups = []; state.swiss = null; state.phase = 'setup'; state.event = null; state.announcements = [];
    if (!keepTeams) state.teams = [];
  };

  /* ============ Phase finale ============ */
  const RN = { 2: 'Finale', 4: 'Demi-finale', 8: 'Quart de finale', 16: '8e de finale', 32: '16e de finale', 64: '32e de finale' };
  const RS = { 2: 'F', 4: 'DF', 8: 'QF', 16: '8F', 32: '16F', 64: '32F' };
  const bracketOrder = (size) => { let o = [1]; while (o.length < size) { const n = o.length * 2; const nx = []; o.forEach((s) => nx.push(s, n + 1 - s)); o = nx; } return o; };
  TP.bracketOrder = bracketOrder;

  TP.groupsComplete = (state) => state.matches.filter((m) => m.stage === 'group').every((m) => m.status === 'done');

  TP.qualifiers = (state) => {
    const S = state.settings, out = [];
    const ranks = state.groups.map((g, gi) => TP.groupRank(state, gi, { live: false }));
    ranks.forEach((r, gi) => r.slice(0, S.qualPerGroup).forEach((row) => out.push({ id: row.id, group: gi, rank: row.rank, row, seed: (TP.team(state, row.id) || {}).seed || 0 })));
    if (S.wildcards > 0) {
      const cand = [];
      ranks.forEach((r, gi) => { const row = r[S.qualPerGroup]; if (row) cand.push({ id: row.id, group: gi, rank: S.qualPerGroup + 1, row, seed: (TP.team(state, row.id) || {}).seed || 0 }); });
      cand.sort((x, y) => y.row.pts - x.row.pts || y.row.diff - x.row.diff || y.row.gf - x.row.gf);
      out.push(...cand.slice(0, S.wildcards));
    }
    return out;
  };

  function fixSameGroup(pairs) {
    const same = (p) => p[0] && p[1] && p[0].group != null && p[0].group === p[1].group;
    for (let it = 0; it < 4; it++) {
      let changed = false;
      for (let i = 0; i < pairs.length; i++) {
        if (!same(pairs[i])) continue;
        for (let k = 1; k < pairs.length; k++) {
          const j = (i + k) % pairs.length;
          const x = pairs[i][1], y = pairs[j][1];
          if (!x || !y) continue;
          if (!same([pairs[i][0], y]) && !same([pairs[j][0], x])) { pairs[i][1] = y; pairs[j][1] = x; changed = true; break; }
        }
      }
      if (!changed) break;
    }
  }

  TP.buildKO = (state, quals) => {
    const S = state.settings;
    state.matches = state.matches.filter((m) => m.stage !== 'ko');
    state.ties = [];
    const n = quals.length;
    if (n < 2) return false;
    let size = 2; while (size < n) size *= 2;
    const R = Math.log2(size);
    const cmp = (x, y) => (x.rank || 0) - (y.rank || 0) || ((y.row ? y.row.pts : 0) - (x.row ? x.row.pts : 0)) || ((y.row ? y.row.diff : 0) - (x.row ? x.row.diff : 0)) || ((y.row ? y.row.gf : 0) - (x.row ? x.row.gf : 0)) || ((x.seed || 999) - (y.seed || 999)) || ((x.group || 0) - (y.group || 0));
    const G = state.groups.length;
    let pairs = [];
    if (S.koSeeding === 'cross' && S.format === 'groups' && G >= 2 && (G & (G - 1)) === 0 && S.qualPerGroup === 2 && !S.wildcards && n === 2 * G) {
      pairs = new Array(G);
      const q = (g, r) => quals.find((x) => x.group === g && x.rank === r);
      for (let p = 0; p < G / 2; p++) { const g1 = 2 * p, g2 = 2 * p + 1; pairs[p] = [q(g1, 1), q(g2, 2)]; pairs[G - 1 - p] = [q(g2, 1), q(g1, 2)]; }
    } else {
      const list = S.koSeeding === 'random' ? shuffle(quals) : quals.slice().sort(cmp);
      const ord = bracketOrder(size);
      for (let i = 0; i < size; i += 2) pairs.push([list[ord[i] - 1] || null, list[ord[i + 1] - 1] || null]);
      fixSameGroup(pairs);
    }
    const mk = (o) => { const t = Object.assign({ id: '', kind: 'main', round: 0, idx: 0, name: '', short: '', srcA: null, srcB: null, legs: 1, sr: 0, ta: null, tb: null, winner: null, loser: null, status: 'pending', bye: false, force: null, agg: null }, o); state.ties.push(t); return t; };
    for (let r = 0; r < R; r++) {
      const cnt = size / Math.pow(2, r + 1), left = cnt * 2;
      for (let j = 0; j < cnt; j++) {
        let srcA, srcB;
        if (r === 0) { const p = pairs[j]; srcA = p[0] ? { t: 'team', id: p[0].id } : { t: 'bye' }; srcB = p[1] ? { t: 'team', id: p[1].id } : { t: 'bye' }; }
        else { srcA = { t: 'win', tie: `R${r - 1}_${2 * j}` }; srcB = { t: 'win', tie: `R${r - 1}_${2 * j + 1}` }; }
        mk({ id: `R${r}_${j}`, round: r, idx: j, name: (RN[left] || `Tour de ${left}`) + (cnt > 1 ? ' ' + (j + 1) : ''), short: (RS[left] || 'T' + left) + (cnt > 1 ? j + 1 : ''), srcA, srcB, legs: left === 2 ? S.finalLegs : S.koLegs, sr: r * 10, bye: srcA.t === 'bye' || srcB.t === 'bye' });
      }
    }
    const noBye = (round) => state.ties.filter((t) => t.kind === 'main' && t.round === round).every((t) => !t.bye);
    if (S.placement !== 'none' && R >= 2 && noBye(R - 2)) {
      mk({ id: 'T3', kind: 'third', name: 'Match pour la 3e place', short: '3P', srcA: { t: 'lose', tie: `R${R - 2}_0` }, srcB: { t: 'lose', tie: `R${R - 2}_1` }, legs: 1, sr: (R - 1) * 10 - 5 });
      if (S.placement === 'top8' && R >= 3 && noBye(R - 3)) {
        const q = (i) => `R${R - 3}_${i}`;
        mk({ id: 'C1', kind: 'place', name: 'Classement 5e-8e (1)', short: 'C1', srcA: { t: 'lose', tie: q(0) }, srcB: { t: 'lose', tie: q(1) }, legs: 1, sr: (R - 2) * 10 });
        mk({ id: 'C2', kind: 'place', name: 'Classement 5e-8e (2)', short: 'C2', srcA: { t: 'lose', tie: q(2) }, srcB: { t: 'lose', tie: q(3) }, legs: 1, sr: (R - 2) * 10 });
        mk({ id: 'C5', kind: 'place', name: 'Match pour la 5e place', short: '5P', srcA: { t: 'win', tie: 'C1' }, srcB: { t: 'win', tie: 'C2' }, legs: 1, sr: (R - 1) * 10 - 5 });
        mk({ id: 'C7', kind: 'place', name: 'Match pour la 7e place', short: '7P', srcA: { t: 'lose', tie: 'C1' }, srcB: { t: 'lose', tie: 'C2' }, legs: 1, sr: (R - 1) * 10 - 5 });
      }
    }
    state.ties.forEach((t) => {
      if (t.bye) return;
      for (let l = 1; l <= t.legs; l++) state.matches.push(mkMatch({ stage: 'ko', tie: t.id, leg: l, round: t.sr + (l - 1) * 2 }));
    });
    return true;
  };

  const scoreOf = (m, team, S) => { const e = TP.effScore(m, S); return m.a === team ? e[0] : e[1]; };

  // Recalcule toute la phase finale à partir des scores (idempotent). Retourne les ids de matchs remis à zéro.
  TP.refreshKO = (state) => {
    const S = state.settings, reset = [];
    const ties = state.ties || [];
    if (!ties.length) return reset;
    const byId = {};
    ties.forEach((t) => (byId[t.id] = t));
    const res = (src) => { if (!src) return null; if (src.t === 'team') return src.id; if (src.t === 'bye') return 'BYE'; const t = byId[src.tie]; if (!t) return null; return src.t === 'win' ? t.winner : t.loser; };
    for (const t of ties) {
      let ta = res(t.srcA), tb = res(t.srcB);
      t.winner = null; t.loser = null; t.agg = null; t.status = 'pending';
      if (t.bye) {
        const real = ta === 'BYE' ? tb : ta;
        t.ta = real && real !== 'BYE' ? real : null; t.tb = null;
        t.winner = t.ta; t.status = t.winner ? 'done' : 'pending';
        continue;
      }
      t.ta = ta === 'BYE' ? null : ta; t.tb = tb === 'BYE' ? null : tb;
      const ms = state.matches.filter((m) => m.tie === t.id).sort((x, y) => x.leg - y.leg);
      ms.forEach((m) => {
        const na = m.leg === 1 ? t.ta : t.tb, nb = m.leg === 1 ? t.tb : t.ta;
        if (m.a !== na || m.b !== nb) {
          if ((m.a || m.b) && (m.status !== 'scheduled' || m.sa != null || m.sb != null)) { resetMatch(m); reset.push(m.id); }
          m.a = na; m.b = nb;
        }
      });
      if (!t.ta || !t.tb) continue;
      let ga = 0, gb = 0, doneAll = true, started = false;
      ms.forEach((m) => {
        if (m.status !== 'scheduled') started = true;
        if (m.status !== 'done') doneAll = false;
        if (m.status === 'done' || m.status === 'live') { const e = TP.effScore(m, S); if (m.a === t.ta) { ga += e[0]; gb += e[1]; } else { ga += e[1]; gb += e[0]; } }
      });
      t.agg = [ga, gb];
      t.status = doneAll ? 'done' : started ? 'live' : 'ready';
      let w = null;
      if (t.force && (t.force === t.ta || t.force === t.tb)) w = t.force;
      else if (doneAll) {
        if (ga !== gb) w = ga > gb ? t.ta : t.tb;
        else {
          if (S.awayGoals && ms.length === 2) {
            const aa = scoreOf(ms[1], t.ta, S), ab = scoreOf(ms[0], t.tb, S);
            if (aa !== ab) w = aa > ab ? t.ta : t.tb;
          }
          if (!w) {
            const last = ms[ms.length - 1];
            if (last.pa != null && last.pb != null && +last.pa !== +last.pb) {
              const pa = last.a === t.ta ? +last.pa : +last.pb, pb = last.a === t.ta ? +last.pb : +last.pa;
              w = pa > pb ? t.ta : t.tb;
            }
          }
        }
        if (!w) t.status = 'tiebreak';
      }
      if (w) { t.winner = w; t.loser = w === t.ta ? t.tb : t.ta; t.status = 'done'; }
    }
    return reset;
  };

  TP.genKO = (state, o) => {
    o = o || {};
    const S = state.settings;
    if (S.format !== 'groups' || !S.koEnabled) return { ok: false, error: 'Pas de phase finale configurée.' };
    if (state.ties.length) return { ok: false, error: 'La phase finale est déjà générée.' };
    if (!o.force && !TP.groupsComplete(state)) return { ok: false, error: 'Tous les matchs de poule ne sont pas terminés.', incomplete: true };
    const q = TP.qualifiers(state);
    if (q.length < 2) return { ok: false, error: 'Pas assez de qualifiés.' };
    TP.buildKO(state, q);
    TP.refreshKO(state);
    TP.scheduleKO(state);
    state.event = { id: uid('e'), type: 'phase', ts: Date.now(), title: 'Phase finale !', sub: q.length + ' équipes qualifiées' };
    return { ok: true };
  };

  /* ============ Système suisse ============ */
  TP.swissNext = (state) => {
    const S = state.settings, sw = state.swiss;
    if (!sw) return { ok: false, error: 'Pas de système suisse.' };
    const all = state.matches.filter((m) => m.stage === 'swiss');
    if (sw.round > 0 && all.filter((m) => m.round === sw.round).some((m) => m.status !== 'done')) return { ok: false, error: 'Terminez d’abord la ronde en cours.' };
    if (sw.round >= sw.total) return { ok: false, error: 'Toutes les rondes ont été jouées.' };
    const ids = state.teams.map((t) => t.id);
    let order;
    if (sw.round === 0) {
      order = S.swissFirst === 'seed' ? state.teams.map((t, i) => ({ t, i })).sort((x, y) => (x.t.seed > 0 ? x.t.seed : 9999) - (y.t.seed > 0 ? y.t.seed : 9999) || x.i - y.i).map((o) => o.t.id) : shuffle(ids);
    } else order = TP.rank(state, ids, all, { live: false }).map((r) => r.id);
    let bye = null;
    if (order.length % 2) {
      const had = new Set(all.filter((m) => m.bye).map((m) => m.a));
      for (let i = order.length - 1; i >= 0; i--) if (!had.has(order[i])) { bye = order[i]; break; }
      if (!bye) bye = order[order.length - 1];
      order = order.filter((x) => x !== bye);
    }
    const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
    const played = new Set(all.filter((m) => !m.bye).map((m) => key(m.a, m.b)));
    let steps = 0;
    const pairUp = (list, pl) => {
      if (!list.length) return [];
      if (++steps > 30000) return null;
      const a = list[0];
      for (let i = 1; i < list.length; i++) {
        const b = list[i];
        if (pl.has(key(a, b))) continue;
        const r = pairUp(list.slice(1, i).concat(list.slice(i + 1)), pl);
        if (r) return [[a, b]].concat(r);
      }
      return null;
    };
    let pairs;
    if (sw.round === 0 && S.swissFirst === 'seed') { const h = order.length / 2; pairs = order.slice(0, h).map((a, i) => [a, order[i + h]]); }
    else pairs = pairUp(order, played) || pairUp(order, new Set()) || order.reduce((acc, x, i) => (i % 2 ? acc : acc.concat([[x, order[i + 1]]])), []);
    sw.round++;
    const created = [];
    pairs.forEach(([a, b]) => created.push(mkMatch({ stage: 'swiss', round: sw.round, a, b })));
    if (bye) created.push(mkMatch({ stage: 'swiss', round: sw.round, a: bye, b: null, bye: true, status: 'done' }));
    state.matches.push(...created);
    if (S.schedule) {
      const playable = created.filter((m) => !m.bye);
      const prev = state.matches.filter((m) => m.t != null && !created.includes(m));
      const start = prev.length ? Math.max(...prev.map((m) => m.t)) + S.matchMin + S.breakMin : TP.parseT(S.startTime);
      TP.assignSlots(state, playable, start, { restGap: 0 });
    }
    if (sw.round > 1) state.event = { id: uid('e'), type: 'phase', ts: Date.now(), title: 'Ronde ' + sw.round, sub: 'Nouveaux appariements' };
    return { ok: true };
  };

  /* ============ Planning ============ */
  // Place les matchs dans des créneaux (un par terrain). Retourne l'heure de fin du dernier créneau.
  TP.assignSlots = (state, list, startMin, o) => {
    const S = state.settings;
    o = o || {};
    const F = Math.max(1, (S.fields || []).length), slot = S.matchMin + S.breakMin;
    const rest = o.restGap != null ? o.restGap : S.restGap;
    const rem = list.slice(), last = {};
    let s = 0;
    while (rem.length && s < 5000) {
      const picked = [], busy = new Set();
      for (const relax of [false, true]) {
        for (let i = 0; i < rem.length && picked.length < F; i++) {
          const m = rem[i];
          if (picked.includes(m)) continue;
          const ts = [m.a, m.b].filter(Boolean);
          if (ts.some((t) => busy.has(t))) continue;
          if (!relax && ts.some((t) => last[t] !== undefined && s - last[t] <= rest)) continue;
          picked.push(m); ts.forEach((t) => busy.add(t));
        }
        if (picked.length) break;
      }
      picked.forEach((m, k) => { m.t = startMin + s * slot; m.field = k; [m.a, m.b].filter(Boolean).forEach((t) => (last[t] = s)); rem.splice(rem.indexOf(m), 1); });
      s++;
    }
    return startMin + Math.max(0, s - 1) * slot + S.matchMin;
  };

  TP.scheduleGroups = (state) => {
    const S = state.settings;
    if (!S.schedule) return;
    const list = state.matches.filter((m) => m.stage === 'group').sort((x, y) => x.round - y.round || x.group - y.group);
    TP.assignSlots(state, list, TP.parseT(S.startTime));
  };

  const koBlocks = (list) => {
    const keys = [...new Set(list.map((m) => m.round))].sort((a, b) => a - b);
    return keys.map((k) => list.filter((m) => m.round === k));
  };

  TP.scheduleKO = (state, startAt) => {
    const S = state.settings;
    if (!S.schedule) return;
    const ko = state.matches.filter((m) => m.stage === 'ko');
    const prev = state.matches.filter((m) => m.stage !== 'ko' && m.t != null);
    let start = startAt != null ? startAt : prev.length ? Math.max(...prev.map((m) => m.t)) + S.matchMin + S.koPauseMin : TP.parseT(S.startTime);
    koBlocks(ko).forEach((block) => { const end = TP.assignSlots(state, block, start, { restGap: 0 }); start = end + S.breakMin; });
  };

  // Replanifie les matchs non terminés à partir d'une heure (minutes depuis minuit)
  TP.reschedule = (state, startAt) => {
    const S = state.settings;
    const pend = state.matches.filter((m) => m.status === 'scheduled' && !m.bye);
    if (!pend.length) return 0;
    let start = startAt != null ? startAt : Math.min(...pend.filter((m) => m.t != null).map((m) => m.t).concat([TP.parseT(S.startTime)]));
    const flat = pend.filter((m) => m.stage !== 'ko').sort((x, y) => x.round - y.round || (x.group || 0) - (y.group || 0));
    if (flat.length) start = TP.assignSlots(state, flat, start) + S.breakMin;
    koBlocks(pend.filter((m) => m.stage === 'ko')).forEach((block) => { const end = TP.assignSlots(state, block, start, { restGap: 0 }); start = end + S.breakMin; });
    return pend.length;
  };

  TP.shiftTimes = (state, mins) => { state.matches.forEach((m) => { if (m.status !== 'done' && m.t != null) m.t = Math.max(0, m.t + mins); }); };

  // Détecte les conflits (même équipe ou même terrain au même moment)
  TP.conflicts = (state) => {
    const out = [], seen = {};
    state.matches.forEach((m) => {
      if (m.t == null || m.bye) return;
      [m.a, m.b].filter(Boolean).forEach((t) => { const k = 't|' + t + '|' + m.t; if (seen[k]) out.push({ type: 'team', a: seen[k], b: m.id, team: t }); else seen[k] = m.id; });
      if (m.field != null) { const k = 'f|' + m.field + '|' + m.t; if (seen[k]) out.push({ type: 'field', a: seen[k], b: m.id }); else seen[k] = m.id; }
    });
    return out;
  };

  /* ============ Sélecteurs ============ */
  TP.sortByTime = (a, b) => (a.t == null ? 1e9 : a.t) - (b.t == null ? 1e9 : b.t) || (a.field || 0) - (b.field || 0);
  TP.liveMatches = (S) => S.matches.filter((m) => m.status === 'live').sort(TP.sortByTime);
  TP.upcoming = (S, n) => S.matches.filter((m) => m.status === 'scheduled' && !m.bye && m.a && m.b).sort(TP.sortByTime).slice(0, n || 999);
  TP.pendingAll = (S) => S.matches.filter((m) => m.status === 'scheduled' && !m.bye).sort(TP.sortByTime);
  TP.recent = (S, n) => S.matches.filter((m) => m.status === 'done' && !m.bye).sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0)).slice(0, n || 999);
  TP.teamMatches = (S, id) => S.matches.filter((m) => (m.a === id || m.b === id) && !m.bye).sort(TP.sortByTime);
  TP.progress = (S) => { const ms = S.matches.filter((m) => !m.bye); return { done: ms.filter((m) => m.status === 'done').length, total: ms.length }; };
  TP.fieldName = (S, i) => (i == null ? '' : (S.settings.fields || [])[i] || 'Terrain ' + (i + 1));

  TP.isFinished = (S) => {
    if (S.phase === 'setup' || !S.matches.length) return false;
    if (!S.matches.every((m) => m.status === 'done')) return false;
    if (S.ties && S.ties.length) return S.ties.every((t) => t.bye || t.winner);
    if (S.swiss) return S.swiss.round >= S.swiss.total;
    if (S.settings.format === 'groups' && S.settings.koEnabled) return false;
    return true;
  };
  TP.stage = (S) => {
    if (S.phase === 'setup') return 'setup';
    if (TP.isFinished(S)) return 'done';
    if (S.ties && S.ties.length) return 'ko';
    if (S.swiss) return 'swiss';
    return 'groups';
  };
  TP.STAGE_LABEL = { setup: 'Préparation', groups: 'Phase de poules', ko: 'Phase finale', swiss: 'Système suisse', done: 'Terminé' };

  TP.finalRanking = (S) => {
    const out = [], ties = S.ties || [];
    if (ties.length) {
      const main = ties.filter((t) => t.kind === 'main');
      const R = Math.max(...main.map((t) => t.round)) + 1;
      const fin = main.find((t) => t.round === R - 1);
      if (!fin || !fin.winner) return out;
      out.push({ label: '1er', ids: [fin.winner] }, { label: '2e', ids: [fin.loser] });
      const third = ties.find((t) => t.kind === 'third');
      if (R >= 2) {
        if (third) { if (third.winner) out.push({ label: '3e', ids: [third.winner] }, { label: '4e', ids: [third.loser] }); }
        else { const ls = main.filter((t) => t.round === R - 2).map((t) => t.loser).filter(Boolean); if (ls.length) out.push({ label: '3e (ex æquo)', ids: ls }); }
      }
      if (R >= 3) {
        const c5 = ties.find((t) => t.id === 'C5'), c7 = ties.find((t) => t.id === 'C7');
        if (c5 && c5.winner) { out.push({ label: '5e', ids: [c5.winner] }, { label: '6e', ids: [c5.loser] }); if (c7 && c7.winner) out.push({ label: '7e', ids: [c7.winner] }, { label: '8e', ids: [c7.loser] }); }
        else { const ls = main.filter((t) => t.round === R - 3).map((t) => t.loser).filter(Boolean); if (ls.length) out.push({ label: '5e-8e', ids: ls }); }
      }
      for (let r = R - 4; r >= 0; r--) {
        const ls = main.filter((t) => t.round === r).map((t) => t.loser).filter(Boolean);
        const left = Math.pow(2, R - r);
        if (ls.length) out.push({ label: `${left / 2 + 1}e-${left}e`, ids: ls });
      }
      return out;
    }
    if (TP.isFinished(S)) {
      const rows = S.swiss ? TP.swissRank(S, { live: false }) : S.groups.length === 1 ? TP.groupRank(S, 0, { live: false }) : null;
      if (rows) rows.forEach((r, i) => out.push({ label: i === 0 ? '1er' : i + 1 + 'e', ids: [r.id] }));
    }
    return out;
  };
  TP.champion = (S) => { const r = TP.finalRanking(S); return r.length && r[0].ids.length === 1 ? r[0].ids[0] : null; };

  TP.scorers = (S) => {
    const map = {};
    S.matches.forEach((m) => (m.events || []).forEach((e) => {
      if (e.type !== 'goal' || !e.player) return;
      const tid = e.side === 'a' ? m.a : m.b;
      const k = tid + '|' + e.player.trim().toLowerCase();
      (map[k] = map[k] || { player: e.player.trim(), team: tid, goals: 0 }).goals += e.pts || 1;
    }));
    return Object.values(map).sort((a, b) => b.goals - a.goals || a.player.localeCompare(b.player));
  };

  TP.rulesText = (S) => {
    const x = S.settings, u = (TP.SPORTS[S.meta.sport] || TP.SPORTS.custom).unit, out = [];
    out.push(`Victoire : ${x.ptsWin} pt · ${x.allowDraw ? `Nul : ${x.ptsDraw} pt · ` : ''}Défaite : ${x.ptsLoss} pt`);
    if (x.bonusBigWin) out.push(`Bonus victoire large (+${x.bigWinMargin} ${u}s d'écart) : +${x.bonusBigWin} pt`);
    if (x.bonusScore) out.push(`Bonus offensif (${x.bonusScoreMin} ${u}s marqués) : +${x.bonusScore} pt`);
    if (x.bonusCleanSheet) out.push(`Bonus défensif (aucun ${u} encaissé) : +${x.bonusCleanSheet} pt`);
    if (x.bonusNarrowLoss) out.push(`Bonus défaite courte (≤ ${x.narrowLossMargin} ${u}s) : +${x.bonusNarrowLoss} pt`);
    if (x.ptsPerGoal) out.push(`+${x.ptsPerGoal} pt par ${u} marqué`);
    out.push('Départage : ' + (x.tiebreakers || []).map((c) => TP.TIEBREAKERS[c]).filter(Boolean).join(' → '));
    if (x.format === 'groups' && x.koEnabled) out.push(`Qualifiés : ${x.qualPerGroup} par poule` + (x.wildcards ? ` + ${x.wildcards} meilleur(s) ${x.qualPerGroup + 1}e` : ''));
    if (x.format === 'ko' || x.koEnabled) out.push(x.koPens ? 'En cas d’égalité en phase finale : tirs au but' : 'En cas d’égalité en phase finale : décision de l’organisateur');
    if (x.format === 'swiss') out.push(`${x.swissRounds} rondes · appariements selon le classement`);
    return out;
  };

  /* ============ Chronomètre & actions de match ============ */
  TP.clockMs = (m, now) => m.clock.acc + (m.clock.run ? Math.max(0, now - m.clock.at) : 0);
  TP.fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
  TP.clockText = (S, m, now) => {
    const x = S.settings, ms = TP.clockMs(m, now);
    if (!x.clockDown) return TP.fmtClock(ms);
    const bound = (x.clockContinuous ? m.clock.period : 1) * x.periodMin * 60000, rem = bound - ms;
    return rem >= 0 ? TP.fmtClock(rem) : '+' + TP.fmtClock(-rem);
  };
  TP.periodLabel = (S, p) => {
    const n = S.settings.periods;
    if (n <= 1) return '';
    if (p > n) return 'Prolongation';
    if (n === 2) return p === 1 ? '1re mi-temps' : '2e mi-temps';
    if (n === 4) return p + 'e quart-temps';
    return 'Période ' + p;
  };

  const ev = (S, o) => { S.event = Object.assign({ id: uid('e'), ts: Date.now() }, o); };
  const col = (S, id) => (TP.team(S, id) || {}).color || '#3b82f6';

  TP.act = {
    start(S, id, now) {
      const m = TP.match(S, id); if (!m) return;
      m.status = 'live'; m.clock = { run: true, at: now, acc: 0, period: 1 }; m.startedAt = now; m.endedAt = null;
      if (m.sa == null) m.sa = 0; if (m.sb == null) m.sb = 0;
      ev(S, { type: 'start', ts: now, matchId: id, title: 'Coup d’envoi', sub: TP.sideName(S, m, 'a') + ' — ' + TP.sideName(S, m, 'b'), color: col(S, m.a) });
    },
    pause(S, id, now) { const m = TP.match(S, id); if (m && m.clock.run) { m.clock.acc += Math.max(0, now - m.clock.at); m.clock.run = false; } },
    resume(S, id, now) { const m = TP.match(S, id); if (m && !m.clock.run) { m.clock.at = now; m.clock.run = true; } },
    nextPeriod(S, id, now) {
      const m = TP.match(S, id); if (!m) return;
      m.clock.period++;
      m.clock.acc = S.settings.clockContinuous ? (m.clock.period - 1) * S.settings.periodMin * 60000 : 0;
      m.clock.run = true; m.clock.at = now;
      ev(S, { type: 'period', ts: now, matchId: id, title: TP.periodLabel(S, m.clock.period) || 'Reprise', sub: TP.sideName(S, m, 'a') + ' ' + (m.sa || 0) + ' - ' + (m.sb || 0) + ' ' + TP.sideName(S, m, 'b') });
    },
    setMinute(S, id, min, now) { const m = TP.match(S, id); if (!m) return; m.clock.acc = Math.max(0, min) * 60000; m.clock.at = now; },
    end(S, id, now) {
      const m = TP.match(S, id); if (!m) return;
      if (m.clock.run) { m.clock.acc += Math.max(0, now - m.clock.at); m.clock.run = false; }
      m.status = 'done'; m.endedAt = now;
      if (m.sa == null) m.sa = 0; if (m.sb == null) m.sb = 0;
      ev(S, { type: 'end', ts: now, matchId: id, title: 'Match terminé', sub: TP.sideName(S, m, 'a') + ' ' + m.sa + ' - ' + m.sb + ' ' + TP.sideName(S, m, 'b'), color: m.sa > m.sb ? col(S, m.a) : m.sb > m.sa ? col(S, m.b) : '#94a3b8' });
    },
    reopen(S, id, now) { const m = TP.match(S, id); if (!m) return; m.status = 'live'; m.clock.run = false; m.endedAt = null; },
    goal(S, id, side, o, now) {
      const m = TP.match(S, id); if (!m) return;
      o = o || {};
      if (m.status === 'scheduled') { m.status = 'live'; m.startedAt = now; m.clock = newClock(); }
      if (m.status === 'done') return;
      const k = side === 'a' ? 'sa' : 'sb';
      const pts = Math.max(1, o.pts | 0 || 1);
      m[k] = (m[k] || 0) + pts;
      if (m.sa == null) m.sa = 0; if (m.sb == null) m.sb = 0;
      const min = Math.floor(TP.clockMs(m, now) / 60000) + 1;
      if (S.settings.trackScorers) m.events.push({ id: uid('v'), type: 'goal', side, pts, player: (o.player || '').slice(0, 40), min, ts: now });
      const tid = side === 'a' ? m.a : m.b;
      const unit = (TP.SPORTS[S.meta.sport] || TP.SPORTS.custom).unit;
      const title = unit === 'but' ? 'BUT !' : unit === 'set' ? 'SET !' : pts > 1 ? '+' + pts + ' POINTS' : 'POINT !';
      ev(S, { type: 'goal', ts: now, matchId: id, title, sub: (o.player ? o.player + ' · ' : '') + min + '′', team: TP.tname(S, tid), color: col(S, tid), a: TP.sideName(S, m, 'a'), b: TP.sideName(S, m, 'b'), sa: m.sa, sb: m.sb });
      const t = S.settings.autoEndAt;
      if (t > 0 && m[k] >= t) TP.act.end(S, id, now);
    },
    card(S, id, side, type, player, now) {
      const m = TP.match(S, id); if (!m) return;
      const min = Math.floor(TP.clockMs(m, now) / 60000) + 1;
      m.events.push({ id: uid('v'), type, side, player: (player || '').slice(0, 40), min, ts: now });
    },
    delEvent(S, id, evId) {
      const m = TP.match(S, id); if (!m) return;
      const i = m.events.findIndex((e) => e.id === evId); if (i < 0) return;
      const e = m.events[i];
      if (e.type === 'goal') { const k = e.side === 'a' ? 'sa' : 'sb'; m[k] = Math.max(0, (m[k] || 0) - (e.pts || 1)); }
      m.events.splice(i, 1);
    },
    setScore(S, id, sa, sb) {
      const m = TP.match(S, id); if (!m) return;
      m.sa = sa === '' || sa == null ? null : Math.max(0, parseInt(sa, 10) || 0);
      m.sb = sb === '' || sb == null ? null : Math.max(0, parseInt(sb, 10) || 0);
    },
  };

  /* ============ Diff / patch (diffusion légère vers les spectateurs) ============ */
  const LIST_KEYS = ['teams', 'matches', 'ties'];
  TP.diff = (a, b) => {
    const patch = {};
    const keys = new Set([...Object.keys(a || {}), ...Object.keys(b)]);
    for (const k of keys) {
      if (!(k in b)) { patch[k] = { del: 1 }; continue; }
      if (LIST_KEYS.includes(k) && Array.isArray(b[k]) && a && Array.isArray(a[k])) {
        const old = new Map(a[k].map((x) => [x.id, JSON.stringify(x)]));
        const up = b[k].filter((x) => old.get(x.id) !== JSON.stringify(x));
        const same = a[k].length === b[k].length && a[k].every((x, i) => x.id === b[k][i].id);
        if (up.length || !same) patch[k] = { up, ids: same ? undefined : b[k].map((x) => x.id) };
      } else if (!a || JSON.stringify(a[k]) !== JSON.stringify(b[k])) patch[k] = { set: b[k] };
    }
    return Object.keys(patch).length ? patch : null;
  };
  TP.patch = (s, patch) => {
    for (const k in patch) {
      const p = patch[k];
      if (p.del) delete s[k];
      else if ('set' in p) s[k] = p.set;
      else {
        const cur = new Map((s[k] || []).map((x) => [x.id, x]));
        p.up.forEach((x) => cur.set(x.id, x));
        s[k] = p.ids ? p.ids.map((id) => cur.get(id)) : (s[k] || []).map((x) => cur.get(x.id));
      }
    }
    return s;
  };

  return TP;
});
