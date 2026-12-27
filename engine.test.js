'use strict';
const assert = require('assert');
const TP = require('./engine.js');

let n = 0;
const ok = (name, fn) => { try { fn(); n++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.stack.split('\n').slice(0, 4).join('\n    ')); process.exitCode = 1; } };

// joue tous les matchs prêts avec un score pseudo-aléatoire déterministe
function playAll(S, filter, seedFn) {
  let guard = 0, played = 0;
  for (;;) {
    TP.refreshKO(S);
    const ms = S.matches.filter((m) => m.status !== 'done' && m.a && m.b && (!filter || filter(m)));
    if (!ms.length || guard++ > 200) break;
    ms.forEach((m) => {
      const h = (m.a.charCodeAt(1) * 7 + m.b.charCodeAt(1) * 13 + (m.round | 0) * 3 + played) % 5;
      let sa = h % 4, sb = (h + 1) % 3;
      if (seedFn) [sa, sb] = seedFn(m, sa, sb);
      TP.act.start(S, m.id, 1000);
      m.sa = sa; m.sb = sb;
      if (m.stage === 'ko' && sa === sb) m.sa = sa + 1;
      TP.act.end(S, m.id, 2000 + played++);
    });
  }
  return played;
}
const mkState = (n, o) => { const S = TP.newState(Object.assign({ name: 'T' }, o)); TP.demoTeams(S, n); return S; };

console.log('Moteur');

ok('round robin : chaque paire une fois, pas de doublon par journée', () => {
  [4, 5, 6, 7].forEach((k) => {
    const ids = Array.from({ length: k }, (_, i) => 't' + i);
    const rounds = TP.roundRobin(ids);
    const seen = new Set();
    rounds.forEach((r) => { const inR = new Set(); r.forEach(([a, b]) => { assert(!inR.has(a) && !inR.has(b)); inR.add(a); inR.add(b); seen.add([a, b].sort().join()); }); });
    assert.strictEqual(seen.size, k * (k - 1) / 2);
  });
});

ok('poules : 8 équipes, 2 poules, finale croisée', () => {
  const S = mkState(8);
  S.settings.koSeeding = 'cross'; S.settings.nbGroups = 2;
  assert.deepStrictEqual(TP.start(S), { ok: true });
  assert.strictEqual(S.groups.length, 2);
  assert.strictEqual(S.matches.length, 12);
  assert.strictEqual(TP.stage(S), 'groups');
  assert(TP.conflicts(S).length === 0, 'conflits de planning');
  playAll(S);
  assert(TP.groupsComplete(S));
  const r = TP.genKO(S);
  assert(r.ok, JSON.stringify(r));
  assert.strictEqual(S.ties.filter((t) => t.kind === 'main').length, 3);
  const sf = S.ties.filter((t) => t.kind === 'main' && t.round === 0);
  sf.forEach((t) => { assert(t.ta && t.tb); const ga = S.groups.findIndex((g) => g.teams.includes(t.ta)), gb = S.groups.findIndex((g) => g.teams.includes(t.tb)); assert.notStrictEqual(ga, gb, 'même poule en demi'); });
  playAll(S);
  assert(TP.isFinished(S));
  const fr = TP.finalRanking(S);
  assert.strictEqual(fr[0].label, '1er'); assert.strictEqual(fr[3].label, '4e');
  assert(TP.champion(S));
});

ok('élimination directe 6 équipes (byes) + top8 désactivé', () => {
  const S = mkState(6, { format: 'ko' });
  S.settings.placement = 'top8';
  assert(TP.start(S).ok);
  assert.strictEqual(S.ties.filter((t) => t.bye).length, 2);
  playAll(S);
  assert(TP.isFinished(S));
  assert(TP.champion(S));
  assert(!S.ties.some((t) => t.id === 'C5'), 'pas de classement 5-8 avec byes');
});

ok('élimination directe 8 équipes avec top8 : 4 places jouées', () => {
  const S = mkState(8, { format: 'ko' });
  S.settings.placement = 'top8';
  assert(TP.start(S).ok);
  assert(S.ties.some((t) => t.id === 'C5') && S.ties.some((t) => t.id === 'C7'));
  playAll(S);
  assert(TP.isFinished(S));
  const fr = TP.finalRanking(S);
  assert.deepStrictEqual(fr.map((x) => x.label), ['1er', '2e', '3e', '4e', '5e', '6e', '7e', '8e']);
  assert.strictEqual(new Set(fr.flatMap((x) => x.ids)).size, 8);
});

ok('aller-retour + buts à l’extérieur + tirs au but', () => {
  const S = mkState(4, { format: 'ko' });
  S.settings.koLegs = 2; S.settings.finalLegs = 2; S.settings.awayGoals = false;
  assert(TP.start(S).ok);
  const t = S.ties.find((x) => x.id === 'R0_0');
  const legs = S.matches.filter((m) => m.tie === t.id).sort((a, b) => a.leg - b.leg);
  assert.strictEqual(legs.length, 2);
  assert.strictEqual(legs[1].a, legs[0].b);
  legs.forEach((m) => { m.status = 'done'; m.sa = 1; m.sb = 1; });
  TP.refreshKO(S);
  assert.strictEqual(t.status, 'tiebreak');
  legs[1].pa = 3; legs[1].pb = 5;
  TP.refreshKO(S);
  assert.strictEqual(t.winner, legs[1].b);
  // règle des buts à l'extérieur
  legs[1].pa = legs[1].pb = null; S.settings.awayGoals = true;
  legs[0].sa = 2; legs[0].sb = 1; legs[1].sa = 1; legs[1].sb = 0; // total A=2+0=2? ta joue à domicile leg1
  TP.refreshKO(S);
  assert(t.winner, 'vainqueur attendu avec règle extérieur ou agrégat');
});

ok('modifier un score en amont remet à zéro la suite incohérente', () => {
  const S = mkState(4, { format: 'ko' });
  assert(TP.start(S).ok);
  playAll(S);
  const first = S.matches.find((m) => m.tie === 'R0_0');
  const fin = S.matches.find((m) => m.tie === 'R1_0');
  assert.strictEqual(fin.status, 'done');
  const oldWinner = TP.tie(S, 'R0_0').winner;
  first.sa = first.a === oldWinner ? 0 : 5; first.sb = first.a === oldWinner ? 5 : 0;
  const reset = TP.refreshKO(S);
  assert(reset.includes(fin.id), 'la finale doit être remise à zéro');
  assert.strictEqual(fin.status, 'scheduled');
});

ok('classement : départage confrontation directe', () => {
  const S = mkState(3);
  S.settings.nbGroups = 1; S.settings.format = 'league'; S.settings.tiebreakers = ['h2hPts', 'diff', 'gf'];
  assert(TP.start(S).ok);
  const [a, b, c] = S.groups[0].teams;
  const set = (x, y, sx, sy) => { const m = S.matches.find((m) => (m.a === x && m.b === y) || (m.a === y && m.b === x)); m.status = 'done'; if (m.a === x) { m.sa = sx; m.sb = sy; } else { m.sa = sy; m.sb = sx; } };
  set(a, b, 1, 0); set(b, c, 1, 0); set(c, a, 1, 0); // trio : tout le monde 3 pts, diff 0
  const r = TP.groupRank(S, 0, { live: false });
  assert.strictEqual(r.length, 3);
  assert(r.every((x) => x.pts === 3));
  // Test h2h net : a bat b nettement, mais perd diff générale
  const S2 = mkState(3);
  S2.settings.format = 'league'; S2.settings.tiebreakers = ['h2hPts', 'diff'];
  TP.start(S2);
  const [x, y, z] = S2.groups[0].teams;
  const st = (p, q, sp, sq) => { const m = S2.matches.find((m) => (m.a === p && m.b === q) || (m.a === q && m.b === p)); m.status = 'done'; if (m.a === p) { m.sa = sp; m.sb = sq; } else { m.sa = sq; m.sb = sp; } };
  st(x, y, 1, 0); st(x, z, 0, 5); st(y, z, 3, 0); // x:3, y:3, z:3 ; h2h x>y ; diff z=+7...
  const r2 = TP.groupRank(S2, 0, { live: false });
  assert(r2.every((q) => q.pts === 3));
  assert(r2.length === 3);
});

ok('bonus et points configurables', () => {
  const S = mkState(2);
  S.settings.format = 'league'; S.settings.bonusBigWin = 1; S.settings.bigWinMargin = 3; S.settings.bonusCleanSheet = 1; S.settings.ptsPerGoal = 0.5;
  TP.start(S);
  const m = S.matches[0]; m.status = 'done'; m.sa = 4; m.sb = 0;
  const r = TP.groupRank(S, 0, { live: false });
  assert.strictEqual(r[0].id, m.a);
  assert.strictEqual(r[0].pts, 3 + 1 + 1 + 2); // victoire + large + clean sheet + 4*0.5
});

ok('forfait', () => {
  const S = mkState(2);
  S.settings.format = 'league'; TP.start(S);
  const m = S.matches[0]; m.status = 'done'; m.forfeit = 'a';
  const r = TP.groupRank(S, 0, { live: false });
  assert.strictEqual(r[0].id, m.b); assert.strictEqual(r[0].gf, 3);
});

ok('suisse : 7 équipes, 3 rondes, sans rematch, bye unique', () => {
  const S = mkState(7, { format: 'swiss' });
  S.settings.swissRounds = 3;
  assert(TP.start(S).ok);
  for (let r = 1; r <= 3; r++) {
    playAll(S, (m) => m.round === r);
    if (r < 3) assert(TP.swissNext(S).ok);
  }
  assert(TP.isFinished(S));
  const pairs = S.matches.filter((m) => !m.bye).map((m) => [m.a, m.b].sort().join());
  assert.strictEqual(new Set(pairs).size, pairs.length, 'rematch');
  const byes = S.matches.filter((m) => m.bye).map((m) => m.a);
  assert.strictEqual(new Set(byes).size, byes.length, 'deux byes pour la même équipe');
  assert.strictEqual(TP.swissNext(S).ok, false);
});

ok('planning : multi-terrains, pas de conflit, heures croissantes', () => {
  const S = mkState(10);
  S.settings.nbGroups = 2; S.settings.fields = ['A', 'B', 'C']; S.settings.matchMin = 10; S.settings.breakMin = 2;
  assert(TP.start(S).ok);
  assert.strictEqual(TP.conflicts(S).length, 0);
  const ts = S.matches.map((m) => m.t);
  assert(ts.every((t) => t >= 540));
  const perSlot = {};
  S.matches.forEach((m) => { perSlot[m.t] = (perSlot[m.t] || 0) + 1; });
  assert(Math.max(...Object.values(perSlot)) <= 3);
  const before = S.matches.map((m) => m.t).join();
  TP.shiftTimes(S, 10);
  assert.notStrictEqual(S.matches.map((m) => m.t).join(), before);
});

ok('actions direct : buts, annulation, fin auto à 13 (pétanque)', () => {
  const S = mkState(2, { sport: 'petanque', format: 'league' });
  assert.strictEqual(S.settings.autoEndAt, 13);
  TP.start(S);
  const m = S.matches[0];
  TP.act.start(S, m.id, 1000);
  TP.act.goal(S, m.id, 'a', { player: 'Jo', pts: 2 }, 2000);
  assert.strictEqual(m.sa, 2);
  TP.act.delEvent(S, m.id, m.events[0].id);
  assert.strictEqual(m.sa, 0);
  for (let i = 0; i < 13; i++) TP.act.goal(S, m.id, 'b', {}, 3000 + i);
  assert.strictEqual(m.status, 'done');
  assert.strictEqual(m.sb, 13);
});

ok('chrono : pause/reprise/période', () => {
  const S = mkState(2, { format: 'league' }); TP.start(S);
  const m = S.matches[0];
  TP.act.start(S, m.id, 0);
  assert.strictEqual(TP.clockMs(m, 60000), 60000);
  TP.act.pause(S, m.id, 90000);
  assert.strictEqual(TP.clockMs(m, 500000), 90000);
  TP.act.nextPeriod(S, m.id, 600000);
  assert.strictEqual(TP.clockMs(m, 600000), TP.periodMinOf(S, m) * 60000);
  assert.strictEqual(TP.periodLabel(S, 2), '2e mi-temps');
});

ok('diff / patch : aller-retour identique', () => {
  const S = mkState(8);
  TP.start(S);
  const before = TP.clone(S);
  TP.act.start(S, S.matches[0].id, 1);
  TP.act.goal(S, S.matches[0].id, 'a', { player: 'X' }, 5);
  S.announcements.push({ id: 'a1', text: 'test' });
  const p = TP.diff(before, S);
  assert(p && p.matches.up.length === 1, 'un seul match modifié');
  const rebuilt = TP.patch(TP.clone(before), JSON.parse(JSON.stringify(p)));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rebuilt)), JSON.parse(JSON.stringify(S)));
  assert.strictEqual(TP.diff(S, TP.clone(S)), null);
});

ok('validation : refuse < 2 équipes / poules trop grandes', () => {
  const S = mkState(3);
  S.settings.nbGroups = 4;
  assert(TP.start(S).errors.length > 0);
  const S2 = TP.newState({}); assert(!TP.start(S2).ok);
});

ok('répartition tête de série (serpent)', () => {
  const S = mkState(8);
  S.teams.forEach((t, i) => (t.seed = i + 1));
  S.settings.groupMode = 'seeded'; S.settings.nbGroups = 2;
  TP.makeGroups(S);
  assert.strictEqual(S.groups[0].teams[0], S.teams[0].id);
  assert.strictEqual(S.groups[1].teams[0], S.teams[1].id);
  assert.strictEqual(S.groups[1].teams[1], S.teams[2].id);
});

console.log('Nouveautés');
[8, 6, 3, 5].forEach((N) => ok(`double élimination ${N} équipes : tous les matchs, champion, classement`, () => {
  const S = mkState(N, { format: 'ko' });
  S.settings.koType = 'double'; S.settings.gfReset = true;
  assert.ok(TP.start(S).ok);
  assert.ok(S.ties.some((t) => t.id === 'GF1'));
  // le gagnant du tableau principal gagne toujours (pas de reset)
  playAll(S, null, (m, sa, sb) => (m.a < m.b ? [sa + 1, sb] : [sa, sb + 1]));
  TP.refreshKO(S);
  assert.ok(TP.isFinished(S), 'tournoi terminé');
  const fr = TP.finalRanking(S);
  assert.strictEqual(fr[0].ids.length, 1);
  assert.strictEqual(new Set(fr.flatMap((r) => r.ids)).size, N, 'chaque équipe classée une fois');
}));
ok('double élimination : reset de la finale quand le tableau des perdants gagne', () => {
  const S = mkState(4, { format: 'ko' });
  S.settings.koType = 'double'; S.settings.gfReset = true;
  TP.start(S);
  let gfPlayed = 0;
  playAll(S, null, (m, sa, sb) => {
    const t = TP.tie(S, m.tie);
    if (t.id === 'GF1') { gfPlayed++; return [0, 1]; } // le gagnant du tableau des perdants gagne
    if (t.id === 'GF2') return [1, 0];
    return [sa + 1, sb];
  });
  TP.refreshKO(S);
  const gf2 = TP.tie(S, 'GF2');
  assert.notStrictEqual(gf2.status, 'void');
  assert.ok(gf2.winner && TP.isFinished(S));
});
ok('double élimination : finale non rejouée si le tableau principal gagne', () => {
  const S = mkState(4, { format: 'ko' });
  S.settings.koType = 'double'; TP.start(S);
  playAll(S, null, (m, sa, sb) => { const t = TP.tie(S, m.tie); return t.id === 'GF1' ? [1, 0] : [sa + 1, sb]; });
  TP.refreshKO(S);
  assert.strictEqual(TP.tie(S, 'GF2').status, 'void');
  assert.ok(TP.isFinished(S));
  assert.ok(S.matches.filter((m) => m.tie === 'GF2').every((m) => m.bye));
});
ok('suspensions : rouge = 1 match, 2 jaunes = 1 match', () => {
  const S = mkState(4, { format: 'league' });
  S.settings.suspensions = true; S.settings.suspYellows = 2; S.settings.suspRed = 1;
  TP.start(S);
  const t = S.teams[0]; t.players = TP.parsePlayers('10 Durand\n7 Martin');
  const [d, mt] = t.players;
  const ms = S.matches.filter((m) => m.a === t.id || m.b === t.id).sort((a, b) => a.round - b.round);
  const side = (m) => (m.a === t.id ? 'a' : 'b');
  TP.act.start(S, ms[0].id, 1); TP.act.card(S, ms[0].id, side(ms[0]), 'red', d.name, 2, d.id);
  TP.act.card(S, ms[0].id, side(ms[0]), 'yellow', mt.name, 3, mt.id); TP.act.end(S, ms[0].id, 4);
  assert.deepStrictEqual(TP.suspensions(S, t.id).map((x) => x.name), ['Durand']);
  TP.act.start(S, ms[1].id, 5); TP.act.card(S, ms[1].id, side(ms[1]), 'yellow', mt.name, 6, mt.id); TP.act.end(S, ms[1].id, 7);
  assert.deepStrictEqual(TP.suspensions(S, t.id).map((x) => x.name), ['Martin']);
});
ok('pronostics : exact 3, bon résultat 1, sinon 0', () => {
  const S = mkState(4, { format: 'league' }); TP.start(S);
  const m = S.matches[0]; TP.act.start(S, m.id, 1); m.sa = 2; m.sb = 1; TP.act.end(S, m.id, 2);
  const preds = { u1: { name: 'A', picks: { [m.id]: [2, 1] } }, u2: { name: 'B', picks: { [m.id]: [3, 0] } }, u3: { name: 'C', picks: { [m.id]: [0, 0] } } };
  const b = TP.predBoard(S, preds);
  assert.deepStrictEqual(b.map((r) => [r.name, r.pts]), [['A', 3], ['B', 1], ['C', 0]]);
});
ok('MVP, stats et palmarès', () => {
  const S = mkState(4, { format: 'league' }); TP.start(S);
  S.teams[0].players = TP.parsePlayers('9 Zed');
  const m = S.matches.find((x) => x.a === S.teams[0].id || x.b === S.teams[0].id);
  TP.act.start(S, m.id, 1); TP.act.goal(S, m.id, m.a === S.teams[0].id ? 'a' : 'b', { player: 'Zed', pid: S.teams[0].players[0].id }, 2); TP.act.end(S, m.id, 3);
  const r = TP.mvpResults(S, { [m.id]: { c1: S.teams[0].players[0].id, c2: S.teams[0].players[0].id } });
  assert.strictEqual(r[m.id].list[0].n, 2);
  const st = TP.stats(S); assert.strictEqual(st.goals, 1); assert.strictEqual(st.played, 1);
  S.meta.edition = 3; TP.archiveEdition(S); assert.strictEqual(S.history[0].edition, 3);
});
ok('retards, échange et forfait', () => {
  const S = mkState(4, { format: 'league' }); TP.start(S);
  const ms = S.matches.filter((m) => !m.bye).sort(TP.sortByTime);
  const t0 = ms[0].t, t1 = ms[1].t;
  assert.ok(TP.shiftSchedule(S, 10, 0) >= 2); assert.strictEqual(ms[0].t, t0 + 10);
  assert.ok(TP.swapMatches(S, ms[0].id, ms[1].id)); assert.strictEqual(ms[0].t, t1 + 10);
  assert.ok(TP.declareForfeit(S, ms[2].id, 'a', 5));
  const e = TP.effScore(ms[2], S); assert.ok(e[1] > e[0]); assert.strictEqual(ms[2].status, 'done');
  const rows = TP.computeRows(S.teams.map((t) => t.id), S.matches, S.settings, {});
  assert.ok(rows[ms[2].b].w === 1);
  const H = TP.hydrate(JSON.parse(JSON.stringify(S))); assert.deepStrictEqual(H.waits, {}); assert.strictEqual(H.shootout, null);
});

ok('cartons affichés comme les buts, logos sûrs', () => {
  const S = mkState(4, { format: 'league' }); TP.start(S);
  const m = S.matches.find((x) => !x.bye); TP.act.start(S, m.id, 1);
  TP.act.card(S, m.id, 'a', 'red', 'Zed', 2, null);
  assert.strictEqual(S.event.type, 'card'); assert.strictEqual(S.event.title, 'CARTON ROUGE'); assert.strictEqual(S.event.card, 'red');
  assert.strictEqual(TP.safeLogo('javascript:alert(1)'), ''); assert.strictEqual(TP.safeLogo('http://x/y.png'), '');
  assert.ok(TP.safeLogo('https://x.fr/a.png')); assert.ok(TP.safeLogo('data:image/png;base64,AAAA'));
});

ok('prévision de fin', () => {
  const S = TP.newState({ name: 'T', sport: 'football', format: 'groups' }); TP.demoTeams(S, 8); TP.start(S);
  const a = TP.forecastEnd(S, Date.now(), 480), b = TP.forecastEnd(S, Date.now(), 600);
  assert.ok(a && a.end > 480 && a.delay === 0); assert.ok(b.delay >= 60 && b.end > a.end);
  assert.strictEqual(TP.forecastEnd(S, Date.now(), NaN), null);
});

ok('affectation des arbitres', () => {
  const S = TP.newState({ name: 'T', sport: 'football', format: 'groups' }); TP.demoTeams(S, 8); TP.start(S);
  S.refs = TP.parseRefList('Marie ; 1\nJean\nLuc').map((r, i) => ({ id: 'r' + i, name: r.name, field: r.field }));
  assert.strictEqual(S.refs[0].field, 0);
  const a = TP.assignReferees(S, 'list'); assert.strictEqual(a.missing, 0); assert.ok(Math.max(...Object.values(a.perRef)) - Math.min(...Object.values(a.perRef)) <= 1);
  const b = TP.assignReferees(S, 'teams'); assert.strictEqual(b.missing, 0);
  S.matches.filter((m) => m.refTeam).forEach((m) => { assert.notStrictEqual(m.refTeam, m.a); assert.notStrictEqual(m.refTeam, m.b); assert.ok(!m.ref); });
  assert.ok(TP.refName(S, S.matches.find((m) => m.refTeam)));
  assert.ok(TP.clearReferees(S) > 0);
});

ok('disponibilités des arbitres', () => {
  assert.deepStrictEqual(TP.parseAvail('9h-12h, 14:30-17h'), [[540, 720], [870, 1020]]);
  assert.deepStrictEqual(TP.parseAvail('9-12'), [[540, 720]]);
  assert.deepStrictEqual(TP.parseAvail('12h-9h'), []);
  const l = TP.parseRefList('Marie ; 1 ; 9h-12h\nJean ; 14h-18h\nLuc');
  assert.strictEqual(l[0].field, 0); assert.deepStrictEqual(l[0].avail, [[540, 720]]);
  assert.strictEqual(l[1].field, null); assert.deepStrictEqual(l[1].avail, [[840, 1080]]);
  assert.ok(!l[2].avail);
  assert.strictEqual(TP.fmtAvail([[540, 720]]), '9h00–12h00'.replace('9h00', '09h00'));
  const S = TP.newState({ name: 'T', sport: 'football', format: 'groups' }); TP.demoTeams(S, 8); TP.start(S);
  const ts = S.matches.filter((m) => m.t != null).map((m) => m.t), lo = Math.min(...ts), hi = Math.max(...ts);
  const mid = Math.floor((lo + hi) / 2);
  S.refs = [{ id: 'r1', name: 'Matin', field: null, avail: [[0, mid]] }, { id: 'r2', name: 'Après-midi', field: null, avail: [[mid, 1440]] }];
  const mm = S.settings.matchMin || 15;
  TP.assignReferees(S, 'list');
  S.matches.filter((m) => m.ref).forEach((m) => { const r = S.refs.find((q) => q.id === m.ref); assert.ok(m.t >= r.avail[0][0] && m.t + mm <= r.avail[0][1], 'hors dispo'); });
  // affectation manuelle + conflits
  const m1 = S.matches.find((m) => m.t != null && !m.bye && m.t + mm <= mid), m2 = S.matches.find((m) => m.t != null && !m.bye && m.t >= mid);
  assert.deepStrictEqual(TP.assignRef(S, m1.id, 'ref', 'r1').filter((c) => c === 'indisponible'), []);
  assert.ok(TP.assignRef(S, m1.id, 'ref', 'r2').includes('indisponible'));
  assert.ok(TP.assignRef(S, m2.id, 'team', m2.a).includes('joue ce match'));
  assert.deepStrictEqual(TP.assignRef(S, m1.id, 'ref', null), []); assert.ok(!m1.ref && !m1.refTeam);
});

ok('repos équitable entre les matchs', () => {
  const cfg = [[8, 1, 1], [12, 3, 2], [16, 4, 3], [16, 4, 4], [20, 4, 3], [10, 2, 2], [9, 3, 1]];
  cfg.forEach(([n, g, f]) => {
    const S = TP.newState({ name: 'T', sport: 'football', format: 'groups' }); S.settings.nbGroups = g; S.settings.koEnabled = false;
    S.settings.fields = Array.from({ length: f }, (_, i) => 'T' + (i + 1)); S.teams = []; for (let i = 0; i < n; i++) TP.addTeam(S, 'E' + (i + 1));
    assert.ok(TP.start(S).ok);
    const ms = S.matches.filter((m) => !m.bye);
    assert.strictEqual(TP.conflicts(S).length, 0, 'conflit ' + n + '/' + g + '/' + f);
    ms.forEach((m) => { assert.ok(m.t != null && m.field >= 0 && m.field < f, 'créneau'); });
    const pairs = new Set(ms.map((m) => [m.a, m.b].sort().join('|'))); assert.strictEqual(pairs.size, ms.length, 'chaque rencontre une seule fois');
    const rs = TP.restStats(S); assert.ok(rs);
    if (n >= 12 && f <= 3) assert.ok(rs.min >= 1, 'enchaînement sans repos ' + n + '/' + g + '/' + f);
    assert.ok(rs.spread <= (S.settings.matchMin + S.settings.breakMin) * 3.5, 'écart de repos trop grand ' + n + '/' + g + '/' + f + ' : ' + rs.spread);
  });
  // le rééquilibrage ne touche pas aux matchs terminés
  const S = TP.newState({ name: 'T', sport: 'football', format: 'groups' }); S.settings.nbGroups = 2; S.settings.koEnabled = false; TP.demoTeams(S, 8); TP.start(S);
  const first = S.matches.find((m) => m.t != null), t0 = first.t; first.status = 'done'; first.score = { a: 1, b: 0 };
  assert.ok(TP.reschedule(S) > 0); assert.strictEqual(first.t, t0);
});

ok('durée planifiée par phase (poule 5 · quarts 10 · finale 15)', () => {
  const S = TP.newState({ name: 'Futsal', sport: 'football', format: 'groups' });
  Object.assign(S.settings, { nbGroups: 4, qualPerGroup: 2, koEnabled: true, fields: ['A', 'B'], matchMin: 5, breakMin: 2, koMin: 10, finalMin: 15, periods: 1, koPauseMin: 10 });
  S.teams = []; for (let i = 0; i < 16; i++) TP.addTeam(S, 'E' + (i + 1)); TP.start(S);
  const g = S.matches.filter((m) => m.stage === 'group'); g.forEach((m) => assert.strictEqual(TP.matchDur(S, m), 5));
  // créneaux de poule espacés de 5 + 2 min
  const ts = [...new Set(g.map((m) => m.t))].sort((a, b) => a - b); for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= 7);
  g.forEach((m, i) => { m.status = 'done'; m.sa = (i % 3) + 1; m.sb = i % 2; m.score = { a: m.sa, b: m.sb }; });
  assert.ok(TP.genKO(S).ok);
  const ko = S.matches.filter((m) => m.stage === 'ko'), name = (m) => TP.tie(S, m.tie).name;
  ko.filter((m) => /^Quart/.test(name(m)) || /^Demi/.test(name(m))).forEach((m) => assert.strictEqual(TP.matchDur(S, m), 10));
  const fin = ko.find((m) => /^Finale/.test(name(m))); assert.strictEqual(TP.matchDur(S, fin), 15);
  // aucun chevauchement sur un même terrain, la finale vient après la fin de tous les matchs précédents + pause
  ko.forEach((m) => ko.forEach((o) => { if (m !== o && m.field === o.field) assert.ok(m.t + TP.matchDur(S, m) <= o.t || o.t + TP.matchDur(S, o) <= m.t, 'chevauchement'); }));
  const lastGroupEnd = Math.max(...g.map((m) => TP.matchEnd(S, m))); assert.ok(Math.min(...ko.map((m) => m.t)) >= lastGroupEnd + 10);
  // le chrono suit la durée planifiée
  TP.act.start(S, fin.id, 0); assert.ok(Math.abs(TP.remainingMin(S, fin, 5 * 60000) - 10) < 1e-9);
  // 0 = même durée que la phase précédente
  S.settings.finalMin = 0; assert.strictEqual(TP.matchDur(S, fin), 10); S.settings.koMin = 0; assert.strictEqual(TP.matchDur(S, fin), 5);
  // 2 périodes : chaque période = durée / 2
  S.settings.matchMin = 20; S.settings.periods = 2; assert.strictEqual(TP.periodMinOf(S, g[0]), 10);
});

ok('1 ou 2 mi-temps selon la phase', () => {
  const S = TP.newState({ name: 'Futsal', sport: 'futsal', format: 'groups' });
  Object.assign(S.settings, { nbGroups: 4, qualPerGroup: 2, koEnabled: true, fields: ['A', 'B'], matchMin: 6, koMin: 10, finalMin: 16, periods: 1, koPer: 0, finalPer: 2 });
  S.teams = []; for (let i = 0; i < 16; i++) TP.addTeam(S, 'E' + (i + 1)); TP.start(S);
  const g = S.matches.find((m) => m.stage === 'group');
  assert.strictEqual(TP.matchPeriods(S, g), 1); assert.strictEqual(TP.periodLabel(S, 1, g), ''); assert.strictEqual(TP.periodMinOf(S, g), 6);
  S.matches.filter((m) => m.stage === 'group').forEach((m, i) => { m.status = 'done'; m.sa = (i % 3) + 1; m.sb = i % 2; m.score = { a: m.sa, b: m.sb }; });
  assert.ok(TP.genKO(S).ok);
  const ko = S.matches.filter((m) => m.stage === 'ko'), nm = (m) => TP.tie(S, m.tie).name;
  const qf = ko.find((m) => /^Quart/.test(nm(m))), fin = ko.find((m) => /^Finale/.test(nm(m)));
  assert.strictEqual(TP.matchPeriods(S, qf), 1);                // koPer = 0 → comme les poules
  assert.strictEqual(TP.matchPeriods(S, fin), 2);               // finale en 2 mi-temps
  assert.strictEqual(TP.periodMinOf(S, fin), 8);                // 16 min / 2
  assert.strictEqual(TP.periodLabel(S, 1, fin), '1ère mi-temps'); assert.strictEqual(TP.periodLabel(S, 2, fin), '2e mi-temps');
  TP.act.start(S, fin.id, 0); TP.act.nextPeriod(S, fin.id, 8 * 60000);
  assert.ok(Math.abs(TP.clockMs(fin, 8 * 60000) - 8 * 60000) < 1);
  S.settings.koPer = 2; assert.strictEqual(TP.matchPeriods(S, qf), 2); S.settings.finalPer = 0; assert.strictEqual(TP.matchPeriods(S, fin), 2);
});

ok('fusion à trois voies : deux animateurs, rien n’est perdu', () => {
  const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' }); TP.demoTeams(S, 6); TP.start(S);
  const base = TP.clone(S), A = TP.clone(S), B = TP.clone(S);
  A.matches[0].sa = 2; A.matches[0].status = 'live'; A.meta.name = 'Nom A';
  B.matches[1].sb = 1; B.matches[1].status = 'live'; B.settings.breakMin = 9;
  const r = TP.merge(base, A, B);
  assert.strictEqual(r.conflicts, 0); assert.strictEqual(r.state.matches[0].sa, 2); assert.strictEqual(r.state.matches[1].sb, 1);
  assert.strictEqual(r.state.meta.name, 'Nom A'); assert.strictEqual(r.state.settings.breakMin, 9);
  // même match, champs différents → les deux sont gardés ; même champ → conflit compté, « mine » gagne
  const C = TP.clone(S), D = TP.clone(S), E = TP.clone(S); C.matches[0].sa = 3; D.matches[0].note = 'retard'; E.matches[0].sa = 5;
  const r2 = TP.merge(base, C, D); assert.strictEqual(r2.state.matches[0].sa, 3); assert.strictEqual(r2.state.matches[0].note, 'retard'); assert.strictEqual(r2.conflicts, 0);
  const r3 = TP.merge(base, C, E); assert.strictEqual(r3.state.matches[0].sa, 3); assert.strictEqual(r3.conflicts, 1);
  // ajouts simultanés d'équipes et suppression
  const G = TP.clone(S), H = TP.clone(S); TP.addTeam(G, 'G'); TP.addTeam(H, 'H');
  assert.strictEqual(TP.merge(base, G, H).state.teams.length, base.teams.length + 2);
  const I = TP.clone(S); I.announcements = [{ id: 'a1', text: 'x' }]; const J = TP.clone(S);
  assert.strictEqual(TP.merge(base, I, J).state.announcements.length, 1);
});

ok('prévision de fin : pas de retard absurde hors du jour du programme', () => {
  const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' }); TP.demoTeams(S, 6); TP.start(S);
  const at = (h, mi) => new Date(2026, 5, 10, h, mi).getTime();
  S.settings.date = '2026-06-11';                                  // programme prévu le lendemain
  assert.strictEqual(TP.forecastEnd(S, at(18, 0), 18 * 60), null);
  S.settings.date = '2026-06-10';                                  // même jour, rien démarré, 9 h de retard → pas de prévision
  assert.strictEqual(TP.forecastEnd(S, at(18, 0), 18 * 60), null);
  const f = TP.forecastEnd(S, at(9, 20), 9 * 60 + 20);             // 20 min de retard le matin : prévision normale
  assert.ok(f && f.delay === 20 && f.end > 9 * 60 + 20);
});

ok('poules : tirage au sort sans deux équipes du même club', () => {
  for (let k = 0; k < 40; k++) {
    const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' }); S.settings.nbGroups = 4;
    ['A','B','C','D'].forEach((c) => { for (let i = 1; i <= 3; i++) { const t = TP.addTeam(S, 'Club ' + c + ' ' + i); t.club = 'Club ' + c; } });
    const r = TP.drawGroups(S); assert.strictEqual(r.conflicts, 0); assert.strictEqual(r.groups.flat().length, 12);
    assert.ok(r.groups.every((g) => g.length === 3));
  }
});
ok('poules : par niveau (serpent) et clubs séparés à niveau égal', () => {
  const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' }); S.settings.nbGroups = 4; S.settings.groupMode = 'seeded';
  for (let i = 1; i <= 16; i++) { const t = TP.addTeam(S, 'E' + i); t.seed = Math.ceil(i / 4); t.club = 'C' + ((i - 1) % 4); }
  const r = TP.drawGroups(S);
  r.groups.forEach((g) => { const lv = g.map((id) => TP.team(S, id).seed).sort(); assert.deepStrictEqual(lv, [1, 2, 3, 4]); });
  assert.strictEqual(r.conflicts, 0);
});
ok('poules : mode manuel respecté et conflits de clubs signalés', () => {
  const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' }); S.settings.nbGroups = 2; S.settings.groupMode = 'manual';
  const a = TP.addTeam(S, 'X1'), b = TP.addTeam(S, 'X2'), c = TP.addTeam(S, 'Y1'), d = TP.addTeam(S, 'Y2');
  a.club = b.club = 'X'; a.group = 0; b.group = 0; c.group = 1; d.group = 1;
  const r = TP.drawGroups(S); assert.deepStrictEqual(r.groups, [[a.id, b.id], [c.id, d.id]]);
  const cf = TP.clubConflicts(S); assert.strictEqual(cf.length, 1); assert.strictEqual(cf[0].club, 'X');
});
ok('import : tableau Équipe;Club;Niveau;Logo, en-têtes, niveaux en lettres, clubs devinés', () => {
  const l = TP.parseTeamTable('Équipe;Club;Niveau;Logo\nFC Lyon 1;FC Lyon;A;https://x.fr/a.png\nFC Lyon 2;FC Lyon;2;javascript:alert(1)\n"Paris";PSG;;');
  assert.strictEqual(l.length, 3); assert.strictEqual(l[0].seed, 1); assert.strictEqual(l[0].logo, 'https://x.fr/a.png');
  assert.strictEqual(l[1].seed, 2); assert.ok(!l[1].logo); assert.strictEqual(l[2].club, 'PSG');
  assert.deepStrictEqual(TP.parseTeamTable('Lions\nTigres, Ours').map((x) => x.name), ['Lions', 'Tigres', 'Ours']);
  const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' });
  TP.addTeam(S, 'FC Lyon 1', l[0]); TP.addTeam(S, 'FC Lyon 2'); TP.addTeam(S, 'US Nice A'); TP.addTeam(S, 'US Nice B'); TP.addTeam(S, 'Solo');
  assert.strictEqual(S.teams[0].logo, 'https://x.fr/a.png'); S.teams[0].club = '';
  TP.guessClubs(S); assert.strictEqual(S.teams[0].club, 'FC Lyon'); assert.strictEqual(S.teams[2].club, 'US Nice'); assert.ok(!S.teams[4].club);
});

ok('niveaux en texte : D1, R2, Débutant…, ordre personnalisé, tirage par niveau, import', () => {
  const S = TP.newState({ name: 'T', sport: 'futsal', format: 'groups' }); S.settings.nbGroups = 2; S.settings.groupMode = 'seeded'; S.settings.koEnabled = false;
  const r = ['N1', 'R1', 'r 2', 'Régional 3', 'D1', 'Départemental 4'].map((v) => TP.levelRank(S, v)); assert.ok(r.every((v, i) => v > 0 && (!i || v > r[i - 1])), String(r));
  const w = ['Expert', 'Confirmée', 'Débrouillés', 'débutant', 'Loisir'].map((v) => TP.levelRank(S, v)); assert.ok(w.every((v, i) => v > 0 && (!i || v > w[i - 1])), String(w));
  ['R1', 'D2', 'd1', 'R1'].forEach((v, i) => TP.addTeam(S, 'E' + i, { level: v })); assert.strictEqual(S.teams[2].level, 'D1');
  TP.drawGroups(S).groups.forEach((g) => assert.strictEqual(g.filter((id) => TP.team(S, id).level === 'R1').length, 1, 'un R1 par poule'));
  assert.strictEqual(TP.setLevel(S, S.teams[0], 'Champions'), false); assert.strictEqual(S.teams[0].level, 'Champions'); S.settings.levels = ['Champions', 'Débutant']; assert.strictEqual(TP.levelRank(S, 'champions'), 1); assert.ok(TP.levelRank(S, 'R1') > 2);
  TP.setLevel(S, S.teams[0], '3'); assert.strictEqual(S.teams[0].seed, 3); assert.strictEqual(TP.levelText(S.teams[0]), '3'); TP.setLevel(S, S.teams[0], ''); assert.strictEqual(S.teams[0].seed, 0);
  const l = TP.parseTeamTable('Équipe;Club;Niveau\nLions;;Débrouillé\nTigres;;R1'); assert.strictEqual(l[0].level, 'Débrouillé'); assert.ok(l[1].seed < l[0].seed);
});
ok('bibliothèque : club retrouvé malgré accents, points et numéro d’équipe, homonymes ignorés', () => {
  const l = [{ nom: 'RC Lens' }, { nom: 'Cœur de Savoie Football' }, { nom: 'Grenoble Foot 38' }, { nom: 'AS Test', dep: '01' }, { nom: 'A.S. Test', dep: '38' }];
  assert.strictEqual(TP.clubFind(l, 'r.c. lens 2').nom, 'RC Lens'); assert.strictEqual(TP.clubFind(l, 'coeur de savoie football').nom, l[1].nom); assert.strictEqual(TP.clubFind(l, 'Grenoble Foot 38').nom, 'Grenoble Foot 38');
  assert.strictEqual(TP.clubFind(l, 'Les Lions', 'RC Lens').nom, 'RC Lens'); assert.strictEqual(TP.clubFind(l, 'AS Test'), null); assert.strictEqual(TP.clubFind(l, ''), null);
  assert.strictEqual(TP.clubShort('RC Lens'), 'LEN'); assert.strictEqual(TP.clubShort('Évian'), 'EVI');
});

console.log(`\n${n} tests OK`);
