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
      nbGroups: 2, groupLegs: 1, groupMode: 'random', levels: [], clubSplit: true, groupNames: 'letters', qualPerGroup: 2, wildcards: 0,
      // Phase finale
      koEnabled: true, koSeeding: 'seeded', koLegs: 1, finalLegs: 1, placement: 'third', awayGoals: false, koPens: true, koType: 'single', gfReset: true,
      // Suisse
      swissRounds: 4, swissFirst: 'random', swissBye: 'win',
      // Planning
      schedule: true, date: '', autoShift: true, shiftTol: 3, callUpOn: true, callUpMin: 5, startTime: '09:00', lunchStart: '12:30', lunchMin: 0, fields: ['Terrain 1'], matchMin: 15, koMin: 0, r16Min: 0, qfMin: 0, sfMin: 0, thirdMin: 0, finalMin: 0, koPer: 0, r16Per: 0, qfPer: 0, sfPer: 0, thirdPer: 0, finalPer: 0, breakMin: 5, restGap: 1, koPauseMin: 15,
      // Match en direct
      periods: sp.periods, periodMin: sp.pmin, clockDown: false, clockContinuous: true, trackScorers: true, askScorer: false, cards: true, autoEndAt: sp.auto,
      // Inscriptions, capitaines, joueurs, public
      regOpen: false, regAuto: false, maxTeams: 0, regPlayers: false, reportMode: 'off', suspensions: false, suspYellows: 2, suspRed: 1, countdownSec: 0, predExact: 3, predOutcome: 1,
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
    scenes: { live: true, standings: true, next: true, results: true, bracket: true, scorers: true, qr: true, sponsors: false, message: false, menu: false, wall: false, mvp: false, predictions: false, history: false },
    sponsorSec: 6, sponsorBand: false, sponsorBandSec: 4, sounds: { on: true, vol: 0.7, goal: 'horn', end: 'whistle', start: 'whistle', count: 'beep', goalUrl: '', endUrl: '', startUrl: '' },
    perPage: 8, showQR: true, theme: 'night', scale: 1, ticker: true, goalOverlay: true, overlaySec: 7, showClock: true,
    message: '', sponsors: [], standingsExtra: true,
  });

  TP.defaultPublic = () => ({ info: '', showScorers: true, showBracket: true, showSchedule: true, allowFollow: true, showSponsors: true, predictions: false, mvp: false, photos: false, showMenu: true, showStats: true, diplomaText: 'Félicitations !', signature: '', theme: '' });

  TP.newState = (o) => {
    o = o || {};
    const sport = TP.SPORTS[o.sport] ? o.sport : 'football';
    const S = TP.defaultSettings(sport);
    S.format = TP.FORMATS[o.format] ? o.format : 'groups';
    if (S.format === 'league') { S.nbGroups = 1; S.koEnabled = false; }
    if (S.format === 'ko') S.koEnabled = true;
    return {
      v: 1, id: o.id || null,
      meta: { name: o.name || 'Mon tournoi', subtitle: '', sport, logo: TP.SPORTS[sport].icon, location: '', organizer: '', accent: '#3b82f6', publicUrl: '', edition: 1 },
      settings: S, teams: [], groups: [], matches: [], ties: [], swiss: null, phase: 'setup',
      display: TP.defaultDisplay(), public: TP.defaultPublic(), announcements: [], event: null, created: Date.now(),
      menu: { note: '', hours: '', items: [] }, history: [], wall: [], feed: [], waits: {}, shootout: null, refs: [],
    };
  };

  // Complète un état ancien avec les valeurs par défaut manquantes
  TP.hydrate = (st) => {
    const d = TP.newState({ sport: st.meta && st.meta.sport });
    st.settings = Object.assign(d.settings, st.settings || {});
    st.display = Object.assign(d.display, st.display || {});
    st.display.scenes = Object.assign(d.display.scenes, (st.display || {}).scenes || {});
    st.display.sounds = Object.assign(d.display.sounds, (st.display || {}).sounds || {});
    st.menu = Object.assign({ note: '', hours: '', items: [], image: '' }, st.menu || {});
    if (!Array.isArray(st.refs)) st.refs = [];
    ['history', 'wall', 'feed'].forEach((k) => { if (!Array.isArray(st[k])) st[k] = []; });
    if (!st.waits || typeof st.waits !== 'object') st.waits = {};
    if (st.shootout === undefined) st.shootout = null;
    (st.teams || []).forEach((t) => { if (!Array.isArray(t.players)) t.players = []; });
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
  TP.addTeam = (state, name, extra) => {
    name = String(name || '').trim().slice(0, 40);
    if (!name) return null;
    if (state.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return null;
    const i = state.teams.length;
    const t = { id: uid('t'), players: [], name, short: name.replace(/^(les?|la|l'|fc|as|us)\s+/i, '').slice(0, 3).toUpperCase(), color: TP.COLORS[i % TP.COLORS.length], seed: 0, group: 0 };
    if (extra) {
      if (extra.club) t.club = String(extra.club).trim().slice(0, 40);
      if (extra.seed > 0) t.seed = Math.min(99, extra.seed | 0);
      if (extra.level) TP.setLevel(state, t, extra.level);
      if (extra.logo && TP.safeLogo(extra.logo)) t.logo = extra.logo;
      if (extra.short) t.short = String(extra.short).slice(0, 4);
    }
    state.teams.push(t);
    return t;
  };

  /* ---------- Clubs, niveaux, import ---------- */
  TP.normKey = (v) => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  TP.clubKey = (t) => TP.normKey(t && t.club);
  // Bibliothèque de clubs : comparaison sans accents, points ni tirets ; « RC Lens 2 » / « RC Lens B » → « RC Lens »
  TP.clubNorm = (v) => TP.normKey(String(v == null ? '' : v).replace(/œ/gi, 'oe'));
  const clubIdx = new WeakMap();
  TP.clubFind = (list, name, club) => {
    let ix = clubIdx.get(list);
    if (!ix) { ix = new Map(); list.forEach((c) => { const k = TP.clubNorm(c.nom); if (k) ix.has(k) ? ix.get(k).push(c) : ix.set(k, [c]); }); clubIdx.set(list, ix); }
    for (const v of [club, name]) for (const w of [v, String(v || '').replace(/\s+(?:[1-9]|[A-Da-d])$/, '')]) {
      const h = ix.get(TP.clubNorm(w)); if (h && h.length === 1) return h[0]; // homonymes : on ne devine pas
    }
    return null;
  };
  // Code court à partir du mot qui distingue le club (« RC Lens » → LEN)
  TP.clubShort = (nom) => { const w = String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter((x) => x.length > 2 && !/^(les|des|sur|sous|club|foot|football|futsal|stade|olympique|sporting|union|sportive?|association|entente|racing|groupement|jeunes|saint|sainte|asc|asl|usc|csl|aspt?t)$/i.test(x)); return (w[0] || String(nom || '')).slice(0, 3).toUpperCase(); };
  // « Niveau » : un nombre (1 = le plus fort) ou une lettre (A = le plus fort, B, C…)
  TP.parseLevel = (v) => { v = String(v == null ? '' : v).trim(); if (!v) return 0; if (/^\d{1,2}$/.test(v)) return +v; const m = /^(?:niveau\s*)?([A-Za-z])$/.exec(v); if (m) return m[1].toUpperCase().charCodeAt(0) - 64;
    const k = TP.clubNorm(v), d = /^(ligue|l|national|nationale|nat|n|regional|regionale|reg|r|departemental|departementale|dep|district|division|d)([1-9])$/.exec(k);
    if (d) return ({ l: 10, n: 13, r: 20, d: 30 })[d[1][0]] + +d[2];
    const w = TP.LEVEL_WORDS.findIndex((l) => l.some((x) => k === x || k === x + 's' || k === x + 'e' || k === x + 'es')); return w < 0 ? 0 : 50 + w; };
  // du plus fort au plus faible
  TP.LEVEL_WORDS = [['elite', 'expert', 'pro'], ['confirme', 'avance', 'fort'], ['intermediaire', 'moyen'], ['debrouille'], ['debutant', 'faible'], ['loisir', 'decouverte']];
  TP.LEVELS = ['N1', 'N2', 'R1', 'R2', 'R3', 'D1', 'D2', 'D3', 'D4', 'D5', 'Expert', 'Confirmé', 'Intermédiaire', 'Débrouillé', 'Débutant', 'Loisir'];
  // Rang d'un niveau : d'abord l'ordre choisi par l'organisateur (settings.levels), sinon l'ordre habituel. 0 = niveau inconnu.
  TP.levelRank = (state, v) => { const l = ((state.settings && state.settings.levels) || []).map(TP.clubNorm), i = l.indexOf(TP.clubNorm(v)); if (v && i >= 0) return i + 1; const n = TP.parseLevel(v); return n ? Math.min(99, l.length + n) : 0; };
  // Écrit le niveau d'une équipe : le texte saisi est gardé (level), le rang (seed) sert au tirage
  TP.setLevel = (state, t, v) => { v = String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, 20); if (/^[a-z]\s*\d$/i.test(v)) v = v.replace(/\s/g, '').toUpperCase(); t.level = /^\d{1,2}$/.test(v) ? '' : v; t.seed = t.level ? TP.levelRank(state, v) : +v || 0; return !v || t.seed > 0; };
  TP.levelText = (t) => (t && (t.level || (t.seed > 0 ? String(t.seed) : ''))) || '';
  // Devine le club d'après le nom (« FC Lyon 1 » et « FC Lyon 2 » → « FC Lyon ») ; ne remplit que si au moins 2 équipes ont le même résultat.
  TP.guessClubs = (state) => {
    const base = (n) => String(n).replace(/\s*\(.*?\)\s*$/, '').replace(/(?:[\s\-_/]+(?:\d{1,2}|[A-Da-d]|I{1,3}|IV|U\d{1,2}|[ée]quipe\s*\d+|n°\s*\d+))+\s*$/i, '').trim();
    const by = {}; state.teams.forEach((t) => { const b = base(t.name), k = TP.normKey(b); if (k) (by[k] = by[k] || []).push({ t, b }); });
    let n = 0; Object.values(by).forEach((l) => { if (l.length >= 2) l.forEach((o) => { if (!o.t.club) { o.t.club = o.b.slice(0, 40); n++; } }); });
    return n;
  };
  // Analyse d'un tableau collé / fichier CSV : Équipe ; Club ; Niveau ; Logo(https://…) — avec ou sans ligne d'en-tête, séparateur ; tabulation ou virgule.
  TP.parseTeamTable = (txt) => {
    const lines = String(txt || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const sepOf = (l) => (l.includes(';') ? ';' : l.includes('\t') ? '\t' : null);
    const cut = (l, sep) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim().replace(/^["']|["']$/g, '').trim()); };
    let sep = sepOf(lines[0]) || sepOf(lines.find((l) => sepOf(l)) || '');
    const head = (lines[0] || '').toLowerCase();
    const isHead = /(^|[;\t,])\s*"?(équipes?|equipes?|teams?|nom|name|clubs?|niveau|level|logo)"?\s*([;\t,]|$)/.test(head) && !/https?:\/\//.test(head);
    if (!sep && isHead && (head.match(/,/g) || []).length >= 1) sep = ',';
    let cols = { name: 0, club: 1, level: 2, logo: 3 };
    if (isHead && sep) {
      const h = cut(lines[0], sep).map((x) => TP.normKey(x)); const find = (re) => h.findIndex((x) => re.test(x));
      cols = { name: Math.max(0, find(/^(equipes?|teams?|nom|name)/)), club: find(/^clubs?/), level: find(/^(niveau|level|serie|seed|classement)/), logo: find(/^(logo|image|blason|ecusson|url)/) };
    } else if (!sep) {
      cols = { name: 0, club: -1, level: -1, logo: -1 };
    }
    const out = [], seen = new Set();
    lines.slice(isHead ? 1 : 0).forEach((l) => {
      if (!sep) { // ancien format : une équipe par ligne, ou plusieurs séparées par des virgules
        l.replace(/^\d+\s*[.)\-–]\s+/, '').split(/\s*,\s*(?=[^\d])/).forEach((x) => { x = x.trim().replace(/^["']|["']$/g, '').slice(0, 40); if (x && !seen.has(x.toLowerCase())) { seen.add(x.toLowerCase()); out.push({ name: x }); } });
        return;
      }
      const c = cut(l, sep), g = (i) => (i >= 0 && i < c.length ? c[i] : '');
      const name = g(cols.name).replace(/^\d+\s*[.)\-–]\s+/, '').slice(0, 40); if (!name || seen.has(name.toLowerCase())) return; seen.add(name.toLowerCase());
      const o = { name }; const club = g(cols.club).slice(0, 40); if (club) o.club = club;
      const lt = g(cols.level), lv = TP.parseLevel(lt); if (lv) o.seed = lv; if (lt && !/^\d{1,2}$/.test(lt)) o.level = lt;
      const lg = g(cols.logo); if (lg && /^https:\/\/\S+$/.test(lg) && TP.safeLogo(lg)) o.logo = lg;
      out.push(o);
    });
    return out;
  };
  TP.parsePlayers = (text) => String(text || '').split(/[\n;]+/).map((l) => l.trim()).filter(Boolean).slice(0, 40).map((l) => {
    const m = /^(\d{1,3})\s*[-.:)]?\s+(.+)$/.exec(l);
    let nm = (m ? m[2] : l), gk = false;
    nm = nm.replace(/\s*\((?:g|gb|gk|gardien)\)\s*$/i, () => { gk = true; return ''; });
    return Object.assign({ id: uid('p'), num: m ? +m[1] : null, name: nm.slice(0, 40) }, gk ? { gk: true } : {});
  });
  TP.playerLabel = (p) => (p.num != null ? p.num + ' · ' : '') + p.name;
  TP.findPlayer = (S, pid) => { for (const t of S.teams) { const p = (t.players || []).find((x) => x.id === pid); if (p) return { p, team: t }; } return null; };
  // Décalage du planning : décale tous les matchs non commencés (à partir de fromT, minutes) de d minutes
  TP.shiftSchedule = (S, d, fromT) => {
    let n = 0;
    S.matches.forEach((m) => { if (m.t != null && m.status === 'scheduled' && !m.bye && m.t >= (fromT || 0)) { m.t = Math.max(0, m.t + d); n++; } });
    return n;
  };
  // Retard : un match démarre plus tard que prévu → les matchs suivants du même terrain se décalent d'autant
  TP.autoShift = (S, m, nowMin) => {
    const x = S.settings; if (!x.autoShift || nowMin == null || m.t == null || isNaN(nowMin)) return 0;
    const late = Math.round(nowMin - m.t); if (late < Math.max(1, +x.shiftTol || 3) || late > 180) return 0;
    const F = (x.fields || []).length; let n = 0;
    S.matches.forEach((o) => { if (o.id !== m.id && o.status === 'scheduled' && !o.bye && o.t != null && o.t >= m.t && (F <= 1 || m.field == null || o.field === m.field)) { o.t += late; n++; } });
    if (n) { S.announcements.unshift({ id: TP.uid('a'), text: `⏱ Retard de ${late} min${F > 1 && m.field != null ? ' (' + TP.fieldName(S, m.field) + ')' : ''} : les prochains matchs sont décalés`, level: 'important', ttl: 900, ts: Date.now() }); S.announcements = S.announcements.slice(0, 20); }
    return n;
  };
  TP.swapMatches = (S, idA, idB) => {
    const a = TP.match(S, idA), b = TP.match(S, idB);
    if (!a || !b || a.status !== 'scheduled' || b.status !== 'scheduled') return false;
    [a.t, b.t] = [b.t, a.t]; [a.field, b.field] = [b.field, a.field];
    return true;
  };
  // Forfait d'une équipe (side 'a' ou 'b') : le match est terminé sur le score de forfait
  TP.declareForfeit = (S, id, side, now) => {
    const m = TP.match(S, id); if (!m || m.status === 'done') return false;
    m.forfeit = side; m.status = 'done'; m.endedAt = now || Date.now(); m.sa = null; m.sb = null;
    return true;
  };
  // Logo d'équipe : image en données (png/jpeg/webp) ou adresse https, sinon rien
  TP.safeLogo = (v) => (typeof v === 'string' && v.length < 80000 && (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v)) ? v : '');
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
  TP.isSetSport = (S) => !!(TP.SPORTS[(S.meta || {}).sport] && TP.SPORTS[S.meta.sport].unit === 'set');
  TP.effScore = (m, S) => {
    if (S && S.settings) S = S.settings;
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
    if (src.t === 'rs') return src.w === 'a' ? 'Finaliste du tableau principal' : 'Finaliste du tableau des perdants';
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

  // Tirage des poules : renvoie { groups: [[idEquipe…]…], conflicts } sans modifier l'état.
  //  - « random »  : au hasard, mais deux équipes d'un même club ne vont pas dans la même poule (tant que c'est possible)
  //  - « seeded »  : par niveau (serpent : les meilleurs dans des poules différentes), clubs séparés à niveau égal
  //  - « manual »  : poules saisies à la main (champ « group » de chaque équipe)
  TP.drawGroups = (state) => {
    const S = state.settings, G = S.format === 'league' ? 1 : Math.max(1, S.nbGroups | 0), teams = state.teams, n = teams.length;
    const split = S.clubSplit !== false;
    const groups = Array.from({ length: G }, () => []);
    const ck = (t) => (split ? TP.clubKey(t) : '');
    const cnt = Array.from({ length: G }, () => ({}));
    const put = (g, t) => { groups[g].push(t.id); const k = ck(t); if (k) cnt[g][k] = (cnt[g][k] || 0) + 1; };
    const same = (g, t) => { const k = ck(t); return k ? cnt[g][k] || 0 : 0; };
    const cap = Array.from({ length: G }, (_, g) => Math.floor(n / G) + (g < n % G ? 1 : 0));
    const conflictsOf = (gs) => { let c = 0; gs.forEach((ids) => { const m = {}; ids.forEach((id) => { const k = ck(TP.team(state, id)); if (k) m[k] = (m[k] || 0) + 1; }); Object.values(m).forEach((v) => { c += v * (v - 1) / 2; }); }); return c; };
    // petite réparation : échanger deux équipes de poules différentes (de même niveau en mode « niveau ») tant que cela réduit les conflits de clubs
    const repair = () => {
      const lvl = (id) => (S.groupMode === 'seeded' ? (TP.team(state, id).seed | 0) : 0);
      let cur = conflictsOf(groups);
      for (let it = 0; it < 4000 && cur > 0 && G > 1; it++) {
        const g1 = Math.floor(Math.random() * G); let g2 = Math.floor(Math.random() * (G - 1)); if (g2 >= g1) g2++;
        if (!groups[g1].length || !groups[g2].length) continue;
        const i = Math.floor(Math.random() * groups[g1].length), j = Math.floor(Math.random() * groups[g2].length);
        const a = groups[g1][i], b = groups[g2][j]; if (lvl(a) !== lvl(b)) continue;
        groups[g1][i] = b; groups[g2][j] = a; const c = conflictsOf(groups);
        if (c <= cur) cur = c; else { groups[g1][i] = a; groups[g2][j] = b; }
      }
    };
    if (S.groupMode === 'manual') {
      teams.forEach((t) => groups[Math.min(G - 1, Math.max(0, t.group | 0))].push(t.id));
    } else if (S.groupMode === 'seeded') {
      // niveau croissant (1 = meilleur) ; à niveau égal, ordre aléatoire ; les équipes sans niveau passent après
      const sorted = shuffle(teams.slice()).sort((x, y) => (x.seed > 0 ? x.seed : 9999) - (y.seed > 0 ? y.seed : 9999));
      for (let r = 0; r * G < n; r++) {
        const row = sorted.slice(r * G, (r + 1) * G), order = Array.from({ length: G }, (_, i) => (r % 2 ? G - 1 - i : i));
        const free = order.filter((g) => groups[g].length < cap[g]);
        // les équipes de gros clubs d'abord : elles choisissent leur poule en premier
        const size = {}; row.forEach((t) => { const k = ck(t); if (k) size[k] = (size[k] || 0) + 1; });
        const todo = row.map((t, i) => ({ t, i })).sort((a, b) => (size[ck(b.t)] || 0) - (size[ck(a.t)] || 0) || a.i - b.i);
        const used = new Set();
        todo.forEach(({ t, i }) => {
          const cand = free.filter((g) => !used.has(g)); if (!cand.length) return;
          let best = cand[0], bs = same(best, t) * 100 + (cand.indexOf(best) === i ? 0 : 1);
          cand.forEach((g) => { const sc = same(g, t) * 100 + (g === order[i] ? 0 : 1) + cand.indexOf(g) * 0.01; if (sc < bs) { bs = sc; best = g; } });
          used.add(best); put(best, t);
        });
        row.forEach((t) => { if (!groups.some((l) => l.includes(t.id))) { const g = groups.findIndex((l, gi) => l.length < cap[gi]); put(g < 0 ? 0 : g, t); } });
      }
    } else {
      const size = {}; teams.forEach((t) => { const k = ck(t); if (k) size[k] = (size[k] || 0) + 1; });
      const todo = shuffle(teams.slice()).sort((a, b) => (size[ck(b)] || 0) - (size[ck(a)] || 0));
      todo.forEach((t) => {
        const cand = groups.map((_, g) => g).filter((g) => groups[g].length < cap[g]);
        const best = Math.min(...cand.map((g) => same(g, t) * 1000 + groups[g].length));
        const ok = cand.filter((g) => same(g, t) * 1000 + groups[g].length === best);
        put(ok[Math.floor(Math.random() * ok.length)], t);
      });
    }
    if (S.groupMode !== 'manual') repair();
    return { groups, conflicts: conflictsOf(groups) };
  };
  TP.makeGroups = (state) => {
    const S = state.settings, G = S.format === 'league' ? 1 : Math.max(1, S.nbGroups | 0);
    const { groups } = TP.drawGroups(state);
    state.groups = groups.map((tids, i) => ({
      name: G === 1 ? (S.format === 'league' ? 'Championnat' : 'Poule unique') : 'Poule ' + (S.groupNames === 'numbers' ? i + 1 : String.fromCharCode(65 + i)),
      teams: tids,
    }));
  };
  // Équipes d'un même club réunies dans la même poule : [{ club, group, teams:[noms] }]
  TP.clubConflicts = (state, groupsIds) => {
    const S = state.settings, G = S.format === 'league' ? 1 : Math.max(1, S.nbGroups | 0), out = [];
    let gs = groupsIds;
    if (!gs) { if (S.groupMode === 'manual') { gs = Array.from({ length: G }, () => []); state.teams.forEach((t) => gs[Math.min(G - 1, Math.max(0, t.group | 0))].push(t.id)); } else gs = (state.groups || []).map((g) => g.teams); }
    gs.forEach((ids, gi) => { const by = {}; ids.forEach((id) => { const t = TP.team(state, id), k = TP.clubKey(t); if (k) (by[k] = by[k] || []).push(t); }); Object.values(by).forEach((l) => { if (l.length > 1) out.push({ club: l[0].club, group: G === 1 ? 1 : gi + 1, groupName: (state.groups && state.groups[gi] && state.groups[gi].name) || ('Poule ' + String.fromCharCode(65 + gi)), teams: l.map((t) => t.name) }); }); });
    return out;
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
    if (S.format === 'ko' && S.koType === 'double' && n < 3) errs.push('La double élimination demande au moins 3 équipes.');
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
    state.matches = []; state.ties = []; state.groups = []; state.swiss = null; state.phase = 'setup'; state.event = null; state.announcements = []; state.feed = []; state.waits = {}; state.shootout = null;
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
    const dbl = S.koType === 'double' && R >= 2;
    const seq = ['W0', 'L1'];
    for (let r = 1; r < R; r++) { seq.push('W' + r, 'L' + 2 * r); if (r < R - 1) seq.push('L' + (2 * r + 1)); }
    seq.push('GF1', 'GF2');
    const srOf = (c) => seq.indexOf(c) * 10;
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
    const mk = (o) => { const t = Object.assign({ id: '', kind: 'main', round: 0, idx: 0, name: '', short: '', srcA: null, srcB: null, legs: 1, sr: 0, ta: null, tb: null, winner: null, loser: null, status: 'pending', bye: false, br: 'W', voidW: false, voidL: false, force: null, agg: null }, o); state.ties.push(t); return t; };
    for (let r = 0; r < R; r++) {
      const cnt = size / Math.pow(2, r + 1), left = cnt * 2;
      for (let j = 0; j < cnt; j++) {
        let srcA, srcB;
        if (r === 0) { const p = pairs[j]; srcA = p[0] ? { t: 'team', id: p[0].id } : { t: 'bye' }; srcB = p[1] ? { t: 'team', id: p[1].id } : { t: 'bye' }; }
        else { srcA = { t: 'win', tie: `R${r - 1}_${2 * j}` }; srcB = { t: 'win', tie: `R${r - 1}_${2 * j + 1}` }; }
        const tt = mk({ id: `R${r}_${j}`, round: r, idx: j, name: (RN[left] || `Tour de ${left}`) + (cnt > 1 ? ' ' + (j + 1) : ''), short: (RS[left] || 'T' + left) + (cnt > 1 ? j + 1 : ''), srcA, srcB, legs: dbl ? 1 : (left === 2 ? S.finalLegs : S.koLegs), sr: dbl ? srOf('W' + r) : r * 10, bye: srcA.t === 'bye' || srcB.t === 'bye', voidL: srcA.t === 'bye' || srcB.t === 'bye' });
        if (dbl && left === 2) { tt.name = 'Finale du tableau principal'; tt.short = 'FP'; }
      }
    }
    const noBye = (round) => state.ties.filter((t) => t.kind === 'main' && t.round === round).every((t) => !t.bye);
    if (!dbl && S.placement !== 'none' && R >= 2 && noBye(R - 2)) {
      mk({ id: 'T3', kind: 'third', name: 'Match pour la 3e place', short: '3P', srcA: { t: 'lose', tie: `R${R - 2}_0` }, srcB: { t: 'lose', tie: `R${R - 2}_1` }, legs: 1, sr: (R - 1) * 10 - 5 });
      if (S.placement === 'top8' && R >= 3 && noBye(R - 3)) {
        const q = (i) => `R${R - 3}_${i}`;
        mk({ id: 'C1', kind: 'place', name: 'Classement 5e-8e (1)', short: 'C1', srcA: { t: 'lose', tie: q(0) }, srcB: { t: 'lose', tie: q(1) }, legs: 1, sr: (R - 2) * 10 });
        mk({ id: 'C2', kind: 'place', name: 'Classement 5e-8e (2)', short: 'C2', srcA: { t: 'lose', tie: q(2) }, srcB: { t: 'lose', tie: q(3) }, legs: 1, sr: (R - 2) * 10 });
        mk({ id: 'C5', kind: 'place', name: 'Match pour la 5e place', short: '5P', srcA: { t: 'win', tie: 'C1' }, srcB: { t: 'win', tie: 'C2' }, legs: 1, sr: (R - 1) * 10 - 5 });
        mk({ id: 'C7', kind: 'place', name: 'Match pour la 7e place', short: '7P', srcA: { t: 'lose', tie: 'C1' }, srcB: { t: 'lose', tie: 'C2' }, legs: 1, sr: (R - 1) * 10 - 5 });
      }
    }
    if (dbl) {
      const byT = (id) => state.ties.find((t) => t.id === id);
      const sv = (src) => (src.t === 'bye' ? true : src.t === 'win' ? !!byT(src.tie).voidW : src.t === 'lose' ? !!byT(src.tie).voidL : false);
      const mkL = (o) => { const a = sv(o.srcA), b = sv(o.srcB); return mk(Object.assign({ kind: 'lb', br: 'L', legs: 1, bye: a || b, voidW: a && b, voidL: a || b }, o)); };
      let ids = [];
      for (let j = 0; j < size / 4; j++) ids.push(mkL({ id: `L1_${j}`, round: 1, idx: j, name: `Tableau des perdants · tour 1 · ${j + 1}`, short: `L1.${j + 1}`, srcA: { t: 'lose', tie: `R0_${2 * j}` }, srcB: { t: 'lose', tie: `R0_${2 * j + 1}` }, sr: srOf('L1') }).id);
      for (let r = 1; r < R; r++) {
        const cnt = size / Math.pow(2, r + 1), nd = [];
        for (let j = 0; j < cnt; j++) nd.push(mkL({ id: `L${2 * r}_${j}`, round: 2 * r, idx: j, name: `Tableau des perdants · tour ${2 * r}${cnt > 1 ? ' · ' + (j + 1) : ' (finale)'}`, short: `L${2 * r}.${j + 1}`, srcA: { t: 'win', tie: ids[j] }, srcB: { t: 'lose', tie: `R${r}_${cnt - 1 - j}` }, sr: srOf('L' + 2 * r) }).id);
        ids = nd;
        if (r < R - 1) {
          const c2 = cnt / 2, n2 = [];
          for (let j = 0; j < c2; j++) n2.push(mkL({ id: `L${2 * r + 1}_${j}`, round: 2 * r + 1, idx: j, name: `Tableau des perdants · tour ${2 * r + 1}${c2 > 1 ? ' · ' + (j + 1) : ''}`, short: `L${2 * r + 1}.${j + 1}`, srcA: { t: 'win', tie: ids[2 * j] }, srcB: { t: 'win', tie: ids[2 * j + 1] }, sr: srOf('L' + (2 * r + 1)) }).id);
          ids = n2;
        }
      }
      mk({ id: 'GF1', kind: 'gf', br: 'G', round: 0, name: 'Grande finale', short: 'GF', srcA: { t: 'win', tie: `R${R - 1}_0` }, srcB: { t: 'win', tie: ids[0] }, legs: 1, sr: srOf('GF1') });
      if (S.gfReset) mk({ id: 'GF2', kind: 'gf', br: 'G', round: 1, name: 'Finale (reset)', short: 'GF2', srcA: { t: 'rs', tie: 'GF1', w: 'a' }, srcB: { t: 'rs', tie: 'GF1', w: 'b' }, legs: 1, sr: srOf('GF2') });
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
    const res = (src) => {
      if (!src) return null; if (src.t === 'team') return src.id; if (src.t === 'bye') return 'BYE';
      const t = byId[src.tie]; if (!t) return null;
      if (src.t === 'rs') { if (!t.winner) return null; return t.winner === t.tb ? (src.w === 'a' ? t.ta : t.tb) : 'BYE'; }
      if (src.t === 'win') return t.voidW ? 'BYE' : t.winner;
      return t.voidL ? 'BYE' : t.loser;
    };
    for (const t of ties) {
      let ta = res(t.srcA), tb = res(t.srcB);
      t.winner = null; t.loser = null; t.agg = null; t.status = 'pending';
      if (t.bye) {
        const real = ta === 'BYE' ? tb : ta;
        t.ta = real && real !== 'BYE' ? real : null; t.tb = null;
        t.winner = t.ta; t.status = t.winner ? 'done' : t.voidW ? 'void' : 'pending';
        continue;
      }
      t.ta = ta === 'BYE' ? null : ta; t.tb = tb === 'BYE' ? null : tb;
      const ms = state.matches.filter((m) => m.tie === t.id).sort((x, y) => x.leg - y.leg);
      if (t.kind === 'gf') { const vd = ta === 'BYE' && tb === 'BYE'; ms.forEach((m) => { m.bye = vd; }); if (vd) { t.status = 'void'; continue; } }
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
      const start = prev.length ? Math.max(...prev.map((m) => m.t + TP.matchDur(state, m))) + S.breakMin : TP.parseT(S.startTime);
      TP.assignSlots(state, playable, start, { restGap: 0 });
    }
    if (sw.round > 1) state.event = { id: uid('e'), type: 'phase', ts: Date.now(), title: 'Ronde ' + sw.round, sub: 'Nouveaux appariements' };
    return { ok: true };
  };

  /* Durée planifiée d'un match (minutes) : poules = « Durée d'un match », phase finale = koMin, puis surcharges par tour.
     0 / vide = même durée que la phase précédente. Le chronomètre, le programme, les arbitres et la prévision de fin s'appuient tous dessus. */
  // Phase d'un match : 'group' | 'ko' (tableau, tour non précisé) | 'r16' | 'qf' | 'sf' | 'third' | 'final'
  TP.phaseOf = (S, m) => {
    if (!m || m.stage !== 'ko') return 'group';
    const t = TP.tie(S, m.tie); if (!t) return 'ko';
    if (t.kind === 'third' || t.kind === 'place') return 'third';
    const R = Math.max(0, ...(S.ties || []).filter((k) => k.kind === 'main' && (k.br || 'W') === 'W').map((k) => k.round)) + 1, left = Math.pow(2, Math.max(1, R - (t.round || 0)));
    if (left <= 2 || /^Finale/.test(t.name || '')) return 'final';
    return left === 4 ? 'sf' : left === 8 ? 'qf' : left === 16 ? 'r16' : 'ko';
  };
  const PH = { r16: ['r16Min', 'r16Per'], qf: ['qfMin', 'qfPer'], sf: ['sfMin', 'sfPer'], third: ['thirdMin', 'thirdPer'], final: ['finalMin', 'finalPer'] };
  TP.matchDur = (S, m) => {
    const x = S.settings, base = +x.matchMin || 15, ph = TP.phaseOf(S, m);
    if (ph === 'group') return base;
    const ko = +x.koMin || base;
    return ph === 'ko' ? ko : (+x[PH[ph][0]] || ko);
  };
  // Nombre de périodes (1 = pas de mi-temps, 2 = deux mi-temps…) : 0 / vide = même choix que la phase précédente
  TP.matchPeriods = (S, m) => {
    const x = S.settings, base = Math.max(1, +x.periods || 1), ph = TP.phaseOf(S, m);
    if (ph === 'group') return base;
    const ko = +x.koPer || base;
    return ph === 'ko' ? ko : (+x[PH[ph][1]] || ko);
  };
  TP.periodMinOf = (S, m) => TP.matchDur(S, m) / TP.matchPeriods(S, m);
  TP.matchEnd = (S, m) => (m.t == null ? null : m.t + TP.matchDur(S, m));

  /* ============ Planning ============ */
  // Place les matchs dans des créneaux (un par terrain). Retourne l'heure de fin du dernier créneau.
  TP.assignSlots = (state, list, startMin, o) => {
    const S = state.settings;
    o = o || {};
    const F = Math.max(1, (S.fields || []).length);
    const rest = o.restGap != null ? o.restGap : S.restGap;
    const rem = list.slice(), last = {};
    let s = 0;
    const lS = TP.parseT(S.lunchStart || '12:30'), lE = lS + Math.max(0, +S.lunchMin || 0), Ts = [];
    let slotDur = [];
    const tAt = (k) => { while (Ts.length <= k) { const i = Ts.length; let c = i ? Ts[i - 1] + (slotDur[i - 1] || S.matchMin) + S.breakMin : startMin; const d = slotDur[i] || S.matchMin; if (lE > lS && c < lE && c + d > lS) c = lE; Ts.push(c); } return Ts[k]; };
    const plan = [];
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
      picked.forEach((m) => { [m.a, m.b].filter(Boolean).forEach((t) => (last[t] = s)); rem.splice(rem.indexOf(m), 1); });
      plan.push(picked);
      s++;
    }
    // Équité : en phase de poules, chaque équipe attend (à peu près) le même temps entre ses matchs
    if (o.restGap == null && o.fair !== false && list.length >= 4 && list.every((m) => m.stage === 'group')) TP.balanceRest(plan, F, rest);
    slotDur = plan.map((picked) => Math.max(...picked.map((m) => TP.matchDur(state, m)), 1));
    plan.forEach((picked, k) => picked.forEach((m, f) => { m.t = tAt(k); m.field = f; }));
    return tAt(Math.max(0, plan.length - 1)) + (slotDur[plan.length - 1] || S.matchMin);
  };

  /* Répartition équitable du repos. plan = tableau de créneaux (listes de matchs, au plus F par créneau).
     Recuit simulé déterministe : on échange / déplace des matchs pour que, pour chaque équipe, les écarts entre
     ses matchs soient les plus réguliers possible (et égaux d'une équipe à l'autre), sans jamais jouer deux fois
     dans le même créneau et en respectant le repos minimum (rest). L'ordre des journées d'une poule est gardé autant que possible. */
  TP.balanceRest = (plan, F, rest) => {
    const L = plan.length; if (L < 3) return plan;
    const ms = []; plan.forEach((sl, k) => sl.forEach((m) => { m._i = ms.length; ms.push(m); }));
    const n = ms.length, slot = new Array(n), cnt = new Array(L).fill(0), bySlot = plan.map(() => []);
    ms.forEach((m) => { slot[m._i] = m._s = plan.findIndex((sl) => sl.includes(m)); cnt[slot[m._i]]++; bySlot[slot[m._i]].push(m._i); });
    const teamsOf = ms.map((m) => [m.a, m.b].filter(Boolean));
    const tm = {}; ms.forEach((m, i) => teamsOf[i].forEach((t) => (tm[t] = tm[t] || []).push(i)));
    const K = {}; Object.keys(tm).forEach((t) => (K[t] = tm[t].length));
    const minGap = Math.max(1, (rest || 0) + 1);
    const teamCost = (t) => {
      const k = K[t]; if (k < 2) return 0;
      const ss = tm[t].map((i) => slot[i]).sort((x, y) => x - y), G = L / k, h = Math.max(0, (G - 1) / 2);
      let c = 0.5 * ((ss[0] - h) ** 2 + ((L - 1 - ss[k - 1]) - h) ** 2);
      for (let j = 1; j < k; j++) { const g = ss[j] - ss[j - 1]; c += (g - G) ** 2; if (g < minGap) c += 200 * (minGap - g) ** 2; }
      return c;
    };
    const groupOf = ms.map((m) => (m.group == null ? -1 : m.group));
    const invCost = (i) => { // journées dans le désordre au sein de la même poule
      let c = 0; for (let j = 0; j < n; j++) if (j !== i && groupOf[j] === groupOf[i] && groupOf[i] >= 0) {
        const dr = ms[i].round - ms[j].round, ds = slot[i] - slot[j]; if (dr * ds < 0) c += 0.6 * Math.min(2, Math.abs(dr));
      } return c;
    };
    const clash = (i, sl, ignore) => bySlot[sl].some((j) => j !== ignore && teamsOf[j].some((t) => teamsOf[i].includes(t)));
    let seed = (n * 2654435761 + L * 97) >>> 0; const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let x = seed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const aff = (i, j) => { const set = new Set(teamsOf[i].concat(j == null ? [] : teamsOf[j])); return [...set]; };
    const total = (ts, i, j) => ts.reduce((a, t) => a + teamCost(t), 0) + invCost(i) + (j == null ? 0 : invCost(j));
    const ITER = Math.min(60000, 500 * n + 4000); let T = 8;
    const best = { cost: Infinity, slot: null };
    let cur = 0; Object.keys(tm).forEach((t) => (cur += teamCost(t))); ms.forEach((m, i) => (cur += invCost(i) / 2));
    const snap = () => { if (cur < best.cost) { best.cost = cur; best.slot = slot.slice(); } };
    snap();
    for (let it = 0; it < ITER; it++) {
      T = 8 * (1 - it / ITER) + 0.02;
      const i = (rnd() * n) | 0;
      if (rnd() < 0.75) { // échange avec un match d'un autre créneau
        const j = (rnd() * n) | 0, si = slot[i], sj = slot[j]; if (si === sj) continue;
        if (clash(i, sj, j) || clash(j, si, i)) continue;
        const ts = aff(i, j), before = total(ts, i, j);
        slot[i] = sj; slot[j] = si;
        const d = total(ts, i, j) - before;
        if (d <= 0 || rnd() < Math.exp(-d / T)) { bySlot[si][bySlot[si].indexOf(i)] = j; bySlot[sj][bySlot[sj].indexOf(j)] = i; cur += d; snap(); }
        else { slot[i] = si; slot[j] = sj; }
      } else { // déplacement vers un créneau qui a de la place
        const sj = (rnd() * L) | 0, si = slot[i]; if (si === sj || cnt[sj] >= F || clash(i, sj, -1)) continue;
        const ts = aff(i, null), before = total(ts, i, null);
        slot[i] = sj;
        const d = total(ts, i, null) - before;
        if (d <= 0 || rnd() < Math.exp(-d / T)) { bySlot[si].splice(bySlot[si].indexOf(i), 1); bySlot[sj].push(i); cnt[si]--; cnt[sj]++; cur += d; snap(); }
        else slot[i] = si;
      }
    }
    const out = plan.map(() => []); ms.forEach((m, i) => out[best.slot[i]].push(m));
    // on retire les créneaux vides éventuels en fin de plan uniquement (pas de trou au milieu)
    plan.length = 0; out.forEach((sl) => plan.push(sl)); while (plan.length && !plan[plan.length - 1].length) plan.pop();
    ms.forEach((m) => { delete m._i; delete m._s; });
    return plan;
  };

  /* Équité du repos : minutes d'attente entre la fin d'un match et le début du suivant, par équipe (matchs de poule/championnat non terminés compris) */
  TP.restStats = (S) => {
    const by = {}; S.matches.forEach((m) => { if (m.bye || m.t == null || m.stage === 'ko') return; [m.a, m.b].filter(Boolean).forEach((t) => (by[t] = by[t] || []).push([m.t, TP.matchDur(S, m)])); });
    const teams = [], all = [];
    Object.keys(by).forEach((id) => {
      const ts = by[id].sort((a, b) => a[0] - b[0]), g = []; for (let i = 1; i < ts.length; i++) g.push(Math.max(0, ts[i][0] - ts[i - 1][0] - ts[i - 1][1]));
      if (!g.length) return; g.forEach((x) => all.push(x));
      teams.push({ id, n: ts.length, min: Math.min(...g), max: Math.max(...g), avg: Math.round(g.reduce((a, b) => a + b, 0) / g.length), first: ts[0][0] });
    });
    if (!all.length) return null;
    teams.sort((a, b) => a.avg - b.avg);
    return { teams, min: Math.min(...all), max: Math.max(...all), spread: Math.max(...teams.map((t) => t.avg)) - Math.min(...teams.map((t) => t.avg)) };
  };
  // Estimation du programme : { slots, end, lunch } pour n matchs
  TP.estimateProgram = (S, n) => {
    const F = Math.max(1, (S.fields || []).length), slot = S.matchMin + S.breakMin, slots = Math.ceil(n / F);
    const lS = TP.parseT(S.lunchStart || '12:30'), lE = lS + Math.max(0, +S.lunchMin || 0);
    let c = TP.parseT(S.startTime), last = c;
    for (let k = 0; k < slots; k++) { if (lE > lS && c < lE && c + S.matchMin > lS) c = lE; last = c; c += slot; }
    return { slots, end: last + S.matchMin };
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
    let start = startAt != null ? startAt : prev.length ? Math.max(...prev.map((m) => m.t + TP.matchDur(state, m))) + S.koPauseMin : TP.parseT(S.startTime);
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
    if (!S.matches.filter((m) => !m.bye).every((m) => m.status === 'done')) return false;
    if (S.ties && S.ties.length) return S.ties.every((t) => t.bye || t.status === 'void' || t.winner);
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
    if (ties.some((t) => t.kind === 'gf')) {
      const gf1 = ties.find((t) => t.id === 'GF1'), gf2 = ties.find((t) => t.id === 'GF2');
      let champ = null, run = null;
      if (gf2 && gf2.status !== 'void' && gf2.winner) { champ = gf2.winner; run = gf2.loser; }
      else if (gf1 && gf1.winner && (!gf2 || gf2.status === 'void')) { champ = gf1.winner; run = gf1.loser; }
      if (!champ) return out;
      out.push({ label: '1er', ids: [champ] }, { label: '2e', ids: [run] });
      const lb = ties.filter((t) => t.kind === 'lb');
      let place = 3;
      for (let r = Math.max(...lb.map((t) => t.round)); r >= 1; r--) {
        const ls = lb.filter((t) => t.round === r).map((t) => t.loser).filter(Boolean);
        if (!ls.length) continue;
        out.push({ label: ls.length === 1 ? place + 'e' : `${place}e-${place + ls.length - 1}e`, ids: ls });
        place += ls.length;
      }
      return out;
    }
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
      const k = tid + '|' + (e.pid || e.player.trim().toLowerCase());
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
    if ((x.format === 'ko' || x.koEnabled) && x.koType === 'double') out.push('Double élimination : une équipe est éliminée après sa 2e défaite' + (x.gfReset ? ' (finale rejouée si le tableau des perdants gagne)' : ''));
    if (x.suspensions) out.push(`Suspensions : ${x.suspYellows ? x.suspYellows + ' cartons jaunes = 1 match, ' : ''}carton rouge = ${x.suspRed} match(s)`);
    if (x.format === 'swiss') out.push(`${x.swissRounds} rondes · appariements selon le classement`);
    return out;
  };

  /* ============ Chronomètre & actions de match ============ */
  TP.clockMs = (m, now) => m.clock.acc + (m.clock.run ? Math.max(0, now - m.clock.at) : 0);
  TP.fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
  // Minutes restantes avant la fin du temps réglementaire d'un match en cours
  TP.remainingMin = (S, m, now) => {
    const x = S.settings, total = TP.matchDur(S, m), ms = TP.clockMs(m, now) / 60000;
    const el = x.clockContinuous ? ms : ((m.clock.period || 1) - 1) * TP.periodMinOf(S, m) + ms;
    return total - el;
  };
  /* ============ Arbitres ============ */
  // « Nom », « Nom ; terrain » ou « Nom ; terrain ; 9h-12h, 14h-17h » par ligne (le terrain peut être omis : « Nom ; 9h-12h »)
  // Disponibilités : « 9h-12h », « 9:30-12:00 », « 9-12 »… plusieurs plages séparées par une virgule. Résultat en minutes depuis minuit.
  TP.parseAvail = (text) => {
    const hm = (x) => { const m = /^(\d{1,2})(?:\s*[h:]\s*(\d{0,2}))?$/i.exec(String(x).trim()); if (!m) return null; const h = +m[1], mi = m[2] ? +m[2] : 0; return h > 24 || mi > 59 ? null : h * 60 + mi; };
    const out = [];
    String(text || '').split(/[,/]|\bet\b/i).forEach((part) => {
      const mm = /^\s*(.+?)\s*(?:-|–|—|à|a)\s*(.+?)\s*$/.exec(part); if (!mm) return;
      const a = hm(mm[1]), b = hm(mm[2]); if (a != null && b != null && b > a) out.push([a, b]);
    });
    return out.sort((x, y) => x[0] - y[0]).slice(0, 8);
  };
  TP.fmtAvail = (av) => (av || []).map((w) => TP.fmtT(w[0]).replace(':', 'h') + '–' + TP.fmtT(w[1]).replace(':', 'h')).join(', ');
  const looksAvail = (x) => !!x && /[-–—]/.test(x) && /\d/.test(x) && !/^\d+$/.test(x.trim());
  TP.parseRefList = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const c = l.split(/[;\t]/).map((x) => x.trim()); const nm = c[0]; let f = c[1], av = c[2];
    if (looksAvail(f) && av === undefined) { av = f; f = ''; }
    const n = parseInt(f, 10), a = TP.parseAvail(av);
    const o = { name: nm.slice(0, 40), field: f && !isNaN(n) && n > 0 ? n - 1 : null };
    if (a.length) o.avail = a;
    return o;
  }).filter((x) => x.name).slice(0, 200);
  TP.refName = (S, m) => {
    if (m.ref) { const r = (S.refs || []).find((x) => x.id === m.ref); if (r) return r.name; }
    if (m.refTeam) { const t = TP.team(S, m.refTeam); if (t) return t.name; }
    return '';
  };
  TP.clearReferees = (S, onlyUnstarted) => { let n = 0; S.matches.forEach((m) => { if ((m.ref || m.refTeam) && (!onlyUnstarted || m.status === 'scheduled')) { delete m.ref; delete m.refTeam; n++; } }); return n; };
  /* Affectation automatique, équitable, sans chevauchement.
     mode 'list' : arbitres de la liste (S.refs) · mode 'teams' : les équipes s'arbitrent entre elles (jamais sur leur propre match ni en même temps).
     keep : conserve les affectations déjà faites. Renvoie { done, missing, perRef } */
  TP.assignReferees = (S, mode, keep) => {
    const x = S.settings;
    const todo = S.matches.filter((m) => !m.bye && m.t != null && m.status === 'scheduled' && m.a !== undefined).sort(TP.sortByTime);
    if (!keep) todo.forEach((m) => { delete m.ref; delete m.refTeam; });
    const pool = mode === 'teams' ? S.teams.map((t) => ({ id: t.id, field: null })) : (S.refs || []).map((r) => ({ id: r.id, field: r.field == null ? null : r.field, avail: r.avail }));
    const key = mode === 'teams' ? 'refTeam' : 'ref';
    const load = {}, busy = {}; pool.forEach((c) => { load[c.id] = 0; busy[c.id] = []; });
    const overlap = (a, b) => a[0] < b[1] && b[0] < a[1];
    // créneaux déjà occupés : arbitrages existants, et (équipes) matchs joués par l'équipe
    S.matches.forEach((m) => {
      if (m.bye || m.t == null) return;
      const dm = TP.matchDur(S, m);
      if (mode === 'teams') [m.a, m.b].forEach((id) => { if (id && busy[id]) busy[id].push([m.t, m.t + dm, 'play']); });
      const id = m[key]; if (id && busy[id] && (keep || m.status !== 'scheduled')) { busy[id].push([m.t, m.t + dm, 'ref']); load[id]++; }
    });
    let done = 0, missing = 0;
    todo.forEach((m) => {
      if (m[key]) return;
      const mm = TP.matchDur(S, m), iv = [m.t, m.t + mm];
      let best = null, bs = Infinity;
      pool.forEach((c, i) => {
        if (mode === 'teams' && (c.id === m.a || c.id === m.b)) return;
        if (mode !== 'teams' && c.field != null && m.field != null && c.field !== m.field) return;
        if (mode !== 'teams' && c.avail && c.avail.length && !c.avail.some((w) => iv[0] >= w[0] && iv[1] <= w[1])) return;
        if (busy[c.id].some((b) => overlap(b, iv))) return;
        let s = load[c.id] * 1000 + i * 0.001;
        if (mode === 'teams') { // préfère une équipe qui joue juste avant ou juste après (déjà sur place)
          const near = busy[c.id].some((b) => b[2] === 'play' && (Math.abs(b[1] - iv[0]) <= 5 || Math.abs(iv[1] - b[0]) <= 5)); if (!near) s += 40;
        } else { const last = Math.max(-1e9, ...busy[c.id].map((b) => b[1])); s += last > -1e9 ? Math.min(30, iv[0] - last) * -0.5 : 0; }
        if (s < bs) { bs = s; best = c; }
      });
      if (best) { m[key] = best.id; busy[best.id].push([iv[0], iv[1], 'ref']); load[best.id]++; done++; } else missing++;
    });
    return { done, missing, perRef: load };
  };
  /* Affectation manuelle (glisser-déposer) : renvoie la liste des problèmes (vide = tout va bien). kind 'ref' (liste) ou 'team' (équipes). */
  TP.refConflicts = (S, m, kind, id) => {
    const out = [];
    if (m.t == null) return out;
    const iv = [m.t, m.t + TP.matchDur(S, m)], ov = (a, b) => a[0] < b[1] && b[0] < a[1], key = kind === 'team' ? 'refTeam' : 'ref';
    if (kind === 'team') {
      if (id === m.a || id === m.b) out.push('joue ce match');
      S.matches.forEach((o) => { if (o.id !== m.id && !o.bye && o.t != null && (o.a === id || o.b === id) && ov([o.t, o.t + TP.matchDur(S, o)], iv)) out.push('joue à ' + TP.fmtT(o.t)); });
    } else {
      const r = (S.refs || []).find((q) => q.id === id);
      if (r) {
        if (r.field != null && m.field != null && r.field !== m.field) out.push('autre terrain');
        if (r.avail && r.avail.length && !r.avail.some((w) => iv[0] >= w[0] && iv[1] <= w[1])) out.push('indisponible');
      }
    }
    S.matches.forEach((o) => { if (o.id !== m.id && !o.bye && o.t != null && o[key] === id && ov([o.t, o.t + TP.matchDur(S, o)], iv)) out.push('déjà arbitre à ' + TP.fmtT(o.t)); });
    return out;
  };
  TP.assignRef = (S, mid, kind, id) => {
    const m = TP.match(S, mid); if (!m) return null;
    delete m.ref; delete m.refTeam;
    if (id) m[kind === 'team' ? 'refTeam' : 'ref'] = id;
    return id ? TP.refConflicts(S, m, kind, id) : [];
  };
  // Prévision de fin : dernier match non terminé + retard actuel (nowMin = minutes depuis minuit, heure locale)
  TP.forecastEnd = (S, now, nowMin) => {
    if (nowMin == null || isNaN(nowMin) || S.phase === 'setup') return null;
    // Programme prévu un autre jour : l'heure du jour n'a aucun rapport avec le planning → pas de prévision
    if (S.settings.date && now) { const d = new Date(now), ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); if (S.settings.date !== ds) return null; }
    const rest = S.matches.filter((m) => m.status !== 'done' && !m.bye && !m.forfeit && m.t != null);
    const live = S.matches.filter((m) => m.status === 'live');
    if (!rest.length && !live.length) return null;
    let delay = 0;
    rest.forEach((m) => { if (m.status === 'scheduled' && m.t < nowMin) delay = Math.max(delay, nowMin - m.t); });
    // Rien n'a encore démarré et le retard dépasse 3 h : le programme n'est pas celui du jour (test, tournoi reporté) → pas de prévision absurde
    if (delay > 180 && !live.length && !S.matches.some((m) => m.status === 'done')) return null;
    let end = 0;
    rest.forEach((m) => { if (m.status === 'scheduled') end = Math.max(end, m.t + delay + TP.matchDur(S, m)); });
    live.forEach((m) => { end = Math.max(end, nowMin + Math.max(0, TP.remainingMin(S, m, now))); });
    return end ? { end: Math.round(end), delay: Math.round(delay) } : null;
  };
  TP.forecastText = (S, now, nowMin) => {
    const f = TP.forecastEnd(S, now, nowMin); if (!f) return '';
    return 'Fin prévue ≈ ' + TP.fmtT(f.end) + (f.delay >= 3 ? ' · retard ' + f.delay + ' min' : '');
  };
  // Équipes à prévenir : le prochain match d'un terrain approche (fin du match en cours, ou heure prévue si nowMin est fourni)
  TP.callUps = (S, now, nowMin) => {
    const x = S.settings; if (!x.callUpOn || S.phase === 'setup') return [];
    const F = Math.max(1, (x.fields || []).length), lim = Math.max(1, +x.callUpMin || 5), out = [];
    const sched = S.matches.filter((m) => m.status === 'scheduled' && !m.bye && m.a && m.b).sort(TP.sortByTime);
    for (let f = 0; f < F; f++) {
      const on = (m) => F === 1 || m.field === f;
      const next = sched.find(on); if (!next) continue;
      const live = S.matches.find((m) => m.status === 'live' && on(m));
      if (live) { const rem = TP.remainingMin(S, live, now); if (rem <= lim) out.push({ mid: next.id, field: f, a: next.a, b: next.b, inMin: Math.max(0, Math.ceil(rem)), src: 'live' }); }
      else if (nowMin != null && next.t != null) { const d = next.t - nowMin; if (d <= lim && d > -45) out.push({ mid: next.id, field: f, a: next.a, b: next.b, inMin: Math.max(0, Math.ceil(d)), src: 'time' }); }
    }
    return out;
  };
  TP.callText = (S, c) => `${TP.sideName(S, TP.match(S, c.mid), 'a')} – ${TP.sideName(S, TP.match(S, c.mid), 'b')}`;
  TP.clockText = (S, m, now) => {
    const x = S.settings, ms = TP.clockMs(m, now);
    if (!x.clockDown) return TP.fmtClock(ms);
    const bound = (x.clockContinuous ? m.clock.period : 1) * TP.periodMinOf(S, m) * 60000, rem = bound - ms;
    return rem >= 0 ? TP.fmtClock(rem) : '+' + TP.fmtClock(-rem);
  };
  TP.periodLabel = (S, p, m) => {
    const n = m ? TP.matchPeriods(S, m) : S.settings.periods;
    if (n <= 1) return '';
    if (p > n) return 'Prolongation';
    if (n === 2) return p === 1 ? '1ère mi-temps' : '2e mi-temps';
    if (n === 4) return p + 'e quart-temps';
    return 'Période ' + p;
  };

  const ev = (S, o) => { S.event = Object.assign({ id: uid('e'), ts: Date.now() }, o); };
  const col = (S, id) => (TP.team(S, id) || {}).color || '#3b82f6';

  TP.act = {
    start(S, id, now, nowMin) {
      const m = TP.match(S, id); if (!m) return;
      const wasSched = m.status === 'scheduled';
      m.status = 'live'; m.clock = { run: true, at: now, acc: 0, period: 1 }; m.startedAt = now; m.endedAt = null;
      if (m.sa == null) m.sa = 0; if (m.sb == null) m.sb = 0;
      if (wasSched) TP.autoShift(S, m, nowMin);
      ev(S, { type: 'start', ts: now, matchId: id, title: 'Coup d’envoi', sub: TP.sideName(S, m, 'a') + ' — ' + TP.sideName(S, m, 'b'), color: col(S, m.a) });
    },
    callup(S, id, now) {
      const m = TP.match(S, id); if (!m) return;
      const fl = (S.settings.fields || []).length > 1 && m.field != null ? ' · ' + TP.fieldName(S, m.field) : '';
      ev(S, { type: 'callup', ts: now, matchId: id, title: 'Préparez-vous !', sub: TP.sideName(S, m, 'a') + ' – ' + TP.sideName(S, m, 'b') + fl, color: col(S, m.a) });
    },
    pause(S, id, now) { const m = TP.match(S, id); if (m && m.clock.run) { m.clock.acc += Math.max(0, now - m.clock.at); m.clock.run = false; } },
    resume(S, id, now) { const m = TP.match(S, id); if (m && !m.clock.run) { m.clock.at = now; m.clock.run = true; } },
    nextPeriod(S, id, now) {
      const m = TP.match(S, id); if (!m) return;
      m.clock.period++;
      m.clock.acc = S.settings.clockContinuous ? (m.clock.period - 1) * TP.periodMinOf(S, m) * 60000 : 0;
      m.clock.run = true; m.clock.at = now;
      ev(S, { type: 'period', ts: now, matchId: id, title: TP.periodLabel(S, m.clock.period, m) || 'Reprise', sub: TP.sideName(S, m, 'a') + ' ' + (m.sa || 0) + ' - ' + (m.sb || 0) + ' ' + TP.sideName(S, m, 'b') });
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
      if (S.settings.trackScorers) m.events.push({ id: uid('v'), type: 'goal', side, pts, player: (o.player || '').slice(0, 40), pid: o.pid || null, min, ts: now });
      const tid = side === 'a' ? m.a : m.b;
      const unit = (TP.SPORTS[S.meta.sport] || TP.SPORTS.custom).unit;
      const title = unit === 'but' ? 'BUT !' : unit === 'set' ? 'SET !' : pts > 1 ? '+' + pts + ' POINTS' : 'POINT !';
      ev(S, { type: 'goal', ts: now, matchId: id, title, sub: (o.player ? o.player + ' · ' : '') + min + '′', team: TP.tname(S, tid), color: col(S, tid), a: TP.sideName(S, m, 'a'), b: TP.sideName(S, m, 'b'), sa: m.sa, sb: m.sb });
      const t = S.settings.autoEndAt;
      if (t > 0 && m[k] >= t) TP.act.end(S, id, now);
    },
    card(S, id, side, type, player, now, pid) {
      const m = TP.match(S, id); if (!m) return;
      const min = Math.floor(TP.clockMs(m, now) / 60000) + 1;
      m.events.push({ id: uid('v'), type, side, player: (player || '').slice(0, 40), pid: pid || null, min, ts: now });
      const tid = side === 'a' ? m.a : m.b, red = type === 'red';
      ev(S, { type: 'card', card: red ? 'red' : 'yellow', ts: now, matchId: id, title: red ? 'CARTON ROUGE' : 'CARTON JAUNE', sub: (player ? player + ' · ' : '') + min + '′', team: TP.tname(S, tid), color: red ? '#ef4444' : '#facc15', a: TP.sideName(S, m, 'a'), b: TP.sideName(S, m, 'b'), sa: m.sa || 0, sb: m.sb || 0 });
    },
    delEvent(S, id, evId) {
      const m = TP.match(S, id); if (!m) return;
      const i = m.events.findIndex((e) => e.id === evId); if (i < 0) return;
      const e = m.events[i];
      if (e.type === 'goal') { const k = e.side === 'a' ? 'sa' : 'sb'; m[k] = Math.max(0, (m[k] || 0) - (e.pts || 1)); }
      m.events.splice(i, 1);
    },
    setSets(S, id, sets) {
      const m = TP.match(S, id); if (!m) return;
      const cl = (Array.isArray(sets) ? sets : []).slice(0, 7).map((p) => [Math.min(99, Math.max(0, parseInt(p && p[0], 10) || 0)), Math.min(99, Math.max(0, parseInt(p && p[1], 10) || 0))]).filter((p) => p[0] || p[1]);
      m.sets = cl; m.sa = cl.filter((p) => p[0] > p[1]).length; m.sb = cl.filter((p) => p[1] > p[0]).length;
    },
    setScore(S, id, sa, sb) {
      const m = TP.match(S, id); if (!m) return;
      m.sa = sa === '' || sa == null ? null : Math.max(0, parseInt(sa, 10) || 0);
      m.sb = sb === '' || sb == null ? null : Math.max(0, parseInt(sb, 10) || 0);
    },
  };


  /* ============ Joueurs : suspensions, statistiques, pronostics, MVP, palmarès ============ */
  // Joueurs suspendus pour le prochain match d'une équipe (cartons rouges / cumul de jaunes)
  TP.suspensions = (S, teamId, beforeId) => {
    const x = S.settings;
    if (!x.suspensions) return [];
    const key = (e) => (e.pid ? e.pid : e.player ? 'n:' + e.player.trim().toLowerCase() : null);
    const st = {};
    const ms = S.matches.filter((m) => !m.bye && (m.a === teamId || m.b === teamId) && (m.status === 'done' || m.status === 'live') && m.id !== beforeId)
      .sort((a, b) => (a.startedAt || a.t || 0) - (b.startedAt || b.t || 0));
    const stop = beforeId ? TP.match(S, beforeId) : null;
    for (const m of ms) {
      if (stop && (m.startedAt || m.t || 0) > (stop.startedAt || stop.t || 1e12)) continue;
      Object.values(st).forEach((o) => { if (o.serve > 0) o.serve--; });
      (m.events || []).forEach((e) => {
        if ((e.type !== 'yellow' && e.type !== 'red') || (e.side === 'a' ? m.a : m.b) !== teamId) return;
        const k = key(e); if (!k) return;
        const o = (st[k] = st[k] || { k, name: e.player || '', pid: e.pid || null, yc: 0, serve: 0 });
        if (e.type === 'red') o.serve += Math.max(1, x.suspRed | 0);
        else { o.yc++; if (x.suspYellows > 0 && o.yc % x.suspYellows === 0) o.serve++; }
      });
    }
    const T = TP.team(S, teamId);
    return Object.values(st).filter((o) => o.serve > 0).map((o) => { const p = o.pid && T ? (T.players || []).find((q) => q.id === o.pid) : null; return { pid: o.pid, name: p ? p.name : o.name, serve: o.serve }; });
  };
  TP.yellowCount = (S, teamId, pid) => S.matches.reduce((n, m) => n + (m.events || []).filter((e) => e.type === 'yellow' && e.pid === pid && (e.side === 'a' ? m.a : m.b) === teamId).length, 0);

  // Statistiques globales du tournoi
  TP.stats = (S) => {
    const done = S.matches.filter((m) => m.status === 'done' && !m.bye);
    const goals = done.reduce((n, m) => { const e = TP.effScore(m, S); return n + e[0] + e[1]; }, 0);
    let big = null, high = null;
    const per = {};
    S.teams.forEach((t) => (per[t.id] = { id: t.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, cs: 0, form: [] }));
    done.slice().sort((a, b) => (a.endedAt || 0) - (b.endedAt || 0)).forEach((m) => {
      const e = TP.effScore(m, S), d = Math.abs(e[0] - e[1]);
      if (!big || d > big.diff) big = { m, diff: d };
      if (!high || e[0] + e[1] > high.total) high = { m, total: e[0] + e[1] };
      [['a', 0, 1], ['b', 1, 0]].forEach(([k, i, j]) => {
        const r = per[k === 'a' ? m.a : m.b]; if (!r) return;
        r.p++; r.gf += e[i]; r.ga += e[j]; if (e[j] === 0) r.cs++;
        const res = e[i] > e[j] ? 'w' : e[i] < e[j] ? 'l' : 'd'; r[res]++; r.form.push(res.toUpperCase());
      });
    });
    const arr = Object.values(per).filter((r) => r.p);
    const best = (f, dir) => arr.length ? arr.slice().sort((a, b) => dir * (f(b) - f(a)))[0] : null;
    let yellow = 0, red = 0;
    S.matches.forEach((m) => (m.events || []).forEach((e) => { if (e.type === 'yellow') yellow++; else if (e.type === 'red') red++; }));
    return { played: done.length, goals, avg: done.length ? Math.round((goals / done.length) * 100) / 100 : 0, big, high, yellow, red, per,
      attack: best((r) => r.gf, 1), defense: arr.length ? arr.slice().sort((a, b) => a.ga - b.ga || b.p - a.p)[0] : null, cleanSheets: best((r) => r.cs, 1), scorers: TP.scorers(S).slice(0, 5) };
  };

  // Pronostics : points d'un pari {a,b} sur un match terminé
  TP.predPoints = (S, m, pick) => {
    if (!m || m.status !== 'done' || !pick) return null;
    const e = TP.effScore(m, S), pa = +pick[0], pb = +pick[1];
    if (isNaN(pa) || isNaN(pb)) return null;
    if (pa === e[0] && pb === e[1]) return S.settings.predExact;
    return Math.sign(pa - pb) === Math.sign(e[0] - e[1]) ? S.settings.predOutcome : 0;
  };
  TP.predBoard = (S, preds) => Object.entries(preds || {}).map(([cid, o]) => {
    let pts = 0, exact = 0, ok = 0, n = 0;
    Object.entries(o.picks || {}).forEach(([mid, pick]) => {
      const m = TP.match(S, mid), v = TP.predPoints(S, m, pick);
      if (v == null) return;
      n++; pts += v; if (v === S.settings.predExact && v > 0) exact++; else if (v > 0) ok++;
    });
    return { cid, name: o.name, pts, exact, ok, n, total: Object.keys(o.picks || {}).length };
  }).filter((r) => r.total > 0).sort((a, b) => b.pts - a.pts || b.exact - a.exact || a.name.localeCompare(b.name));

  // Joueur du match : votes {matchId:{cid:pid}} -> résultats
  TP.mvpResults = (S, votes) => {
    const out = {};
    Object.entries(votes || {}).forEach(([mid, v]) => {
      const cnt = {};
      Object.values(v).forEach((pid) => { cnt[pid] = (cnt[pid] || 0) + 1; });
      const list = Object.entries(cnt).map(([pid, n]) => { const f = TP.findPlayer(S, pid); return f ? { pid, n, name: f.p.name, num: f.p.num, team: f.team.id } : null; }).filter(Boolean).sort((a, b) => b.n - a.n);
      if (list.length) out[mid] = { total: list.reduce((n, x) => n + x.n, 0), list };
    });
    return out;
  };

  // Palmarès : résumé de l'édition courante
  TP.summary = (S) => {
    const fr = TP.finalRanking(S), nm = (r) => (r ? r.ids.map((id) => TP.tname(S, id)).join(' / ') : '');
    const st = TP.stats(S), sc = TP.scorers(S)[0];
    return { edition: (S.meta.edition || 1), name: S.meta.name, date: S.settings.date || new Date().toISOString().slice(0, 10), champion: nm(fr[0]), runnerUp: nm(fr[1]), third: nm(fr[2]), teams: S.teams.length, matches: st.played, goals: st.goals, topScorer: sc ? `${sc.player} (${sc.goals})` : '' };
  };
  TP.archiveEdition = (S) => {
    const sm = TP.summary(S);
    S.history = (S.history || []).filter((h) => h.edition !== sm.edition);
    S.history.push(sm);
    S.history.sort((a, b) => a.edition - b.edition);
    return sm;
  };


  /* ============ Fusion à trois voies (deux animateurs en même temps) ============
     base = état serveur que l'animateur connaissait ; mine = son état ; theirs = état serveur actuel.
     Chaque donnée modifiée par un seul des deux est conservée ; si les deux ont modifié la MÊME donnée, c'est « mine » qui gagne (comptée dans `conflicts`). */
  TP.merge = (base, mine, theirs) => {
    const J = JSON.stringify, eq = (a, b) => J(a) === J(b), isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
    const idList = (a) => Array.isArray(a) && a.every((x) => isObj(x) && x.id != null);
    let conflicts = 0;
    const mergeList = (b, m, t) => {
      const mb = new Map(b.map((x) => [x.id, x])), mm = new Map(m.map((x) => [x.id, x])), mt = new Map(t.map((x) => [x.id, x]));
      const res = new Map();
      for (const id of new Set([...mb.keys(), ...mm.keys(), ...mt.keys()])) {
        const bi = mb.get(id), mi = mm.get(id), ti = mt.get(id);
        if (bi === undefined) { if (mi && ti) { if (eq(mi, ti)) res.set(id, mi); else { conflicts++; res.set(id, mi); } } else res.set(id, mi || ti); continue; }
        if (!mi) { if (!ti || eq(ti, bi)) continue; conflicts++; res.set(id, ti); continue; }  // supprimé par moi
        if (!ti) { if (eq(mi, bi)) continue; conflicts++; res.set(id, mi); continue; }         // supprimé par l'autre
        res.set(id, eq(mi, bi) ? ti : eq(ti, bi) ? mi : eq(mi, ti) ? mi : isObj(bi) ? go(bi, mi, ti) : (conflicts++, mi));
      }
      const order = t.map((x) => x.id).filter((id) => res.has(id)), seen = new Set(order);
      let prev = null;
      for (const x of m) { // mes ajouts : placés après leur prédécesseur dans ma liste
        if (res.has(x.id) && !seen.has(x.id)) { const at = prev == null ? 0 : order.indexOf(prev) + 1; order.splice(at, 0, x.id); seen.add(x.id); }
        prev = x.id;
      }
      return order.map((id) => res.get(id));
    };
    const go = (b, m, t) => {
      const out = {};
      for (const k of new Set([...Object.keys(b || {}), ...Object.keys(m), ...Object.keys(t)])) {
        const bv = (b || {})[k], mv = m[k], tv = t[k];
        if (eq(mv, bv)) { if (k in t) out[k] = tv; continue; }
        if (eq(tv, bv)) { if (k in m) out[k] = mv; continue; }
        if (eq(mv, tv)) { out[k] = mv; continue; }
        if (Array.isArray(bv) && idList(bv) && idList(mv) && idList(tv)) out[k] = mergeList(bv, mv, tv);
        else if (isObj(bv) && isObj(mv) && isObj(tv)) out[k] = go(bv, mv, tv);
        else { conflicts++; if (k in m) out[k] = mv; }
      }
      return out;
    };
    const state = go(base, mine, theirs);
    return { state, conflicts };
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
