import test from 'node:test';
import assert from 'node:assert/strict';
import { OneNight } from '../web/js/night.js';
import { ARTIFACTS, NIGHT, NIGHT_IDS, drawDeck, isWolf, nightPresets, nightProblems } from '../web/js/night-rules.js';
import { minFor, presetsFor, resolve } from '../web/js/presets.js';
import { roleProblems } from '../web/js/rules.js';
import { seeded, range } from './helper.js';

const V = 'nVillager', C = [V, V, V];
/** Players A, B, C... hold the given roles in order. `acts` maps a call to the choices made in it. */
function play(roles, acts = {}, center = C, seed = 1) {
  let t = 0;
  const ids = roles.map((_, i) => 'ABCDEFGHIJ'[i]);
  const g = new OneNight({ players: ids.map((id) => ({ id, name: id })), deck: [...roles, ...center] }, { rng: seeded(seed), now: () => t });
  ids.forEach((id) => g.submit(id, { a: 'ack' }));
  g.tick();
  while (g.s.phase === 'night') {
    const st = g.s.steps[g.s.step];
    for (const [id, ...t2] of acts[(st.late ? 'late_' : '') + st.role] ?? []) assert.ok(g.submit(id, { a: 'pick', t: t2 }), `${st.role}: ${id} -> ${t2}`);
    t = g.s.deadline; g.tick();
  }
  return g;
}
const hold = (g, id) => g.finalRole(id);
const notes = (g, id) => (g.s.notes[id] ?? []).map((n) => n.k);
function vote(g, votes) {
  if (g.s.phase === 'day') g.next();
  for (const [a, b] of Object.entries(votes)) assert.ok(g.submit(a, { a: 'pick', t: [b] }));
  if (g.s.phase === 'vote') g.finish();
  return g.s.result;
}

test('every ready-made match has 3 more cards than players and is playable', () => {
  let seen = 0;
  for (const n of range(3, 11)) for (const p of nightPresets(n)) {
    if (p.draw) {
      for (const s of range(0, 40)) {
        const rng = seeded(s), deck = drawDeck(p.draw, n, (a) => a.map((x) => [rng(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]));
        assert.equal(deck.length, n + 3);
        assert.ok(deck.filter(isWolf).length <= 3);
        for (const r of deck) assert.ok(deck.filter((x) => x === r).length <= NIGHT[r].max, r);
      }
    } else assert.deepEqual(nightProblems(p.roles, n), [], `${p.id} for ${n}`);
    seen++;
  }
  assert.ok(seen > 80);
  assert.deepEqual([...new Set(nightPresets(10).concat(nightPresets(3), nightPresets(4)).flatMap((p) => Object.keys(p.roles ?? {})))].sort(), [...NIGHT_IDS].sort()); // every role is in some match
  for (const rules of ['classic', 'twisted']) for (const n of range(minFor(rules), 25)) {
    assert.ok(presetsFor(rules, n).length >= 1);
    for (const p of presetsFor(rules, n)) if (!p.draw) assert.deepEqual(roleProblems(p.roles, n), [], `${p.id} for ${n}`);
  }
  assert.equal(resolve('one', 8, { preset: 'first' }).preset, 'confusion'); // not available for 8: falls back
});

test('looking and moving cards', () => {
  let g = play(['nRobber', 'nWolf', V], { nRobber: [['A', 'B']] });
  assert.deepEqual([hold(g, 'A'), hold(g, 'B')], ['nWolf', 'nRobber']);
  assert.ok(notes(g, 'A').includes('n_robbed') && !notes(g, 'B').includes('n_robbed'));
  g = play(['nTrouble', 'nWolf', V], { nTrouble: [['A', 'B', 'C']] });
  assert.deepEqual([hold(g, 'B'), hold(g, 'C')], [V, 'nWolf']);
  g = play(['nDrunk', 'nWolf', V], { nDrunk: [['A', 'c1']] }, [V, 'nSeer', V]);
  assert.equal(hold(g, 'A'), 'nSeer');
  assert.ok(!JSON.stringify(g.s.notes.A).includes('nSeer'));
  g = play(['nDrunk', 'nWolf', V]); // compulsory: happens at random when time is over
  assert.ok(notes(g, 'A').includes('n_drunk'));
  g = play(['nWitch', 'nWolf', V], { nWitch: [['A', 'c0'], ['A', 'B']] }, ['nTanner', V, V]);
  assert.deepEqual([hold(g, 'B'), g.s.cards.c0.role], ['nTanner', 'nWolf']);
  g = play(['nIdiot', 'nWolf', V, 'nSeer'], { nIdiot: [['A', 'left']] });
  assert.deepEqual(['A', 'B', 'C', 'D'].map((x) => hold(g, x)), ['nIdiot', 'nSeer', 'nWolf', V]);
  g = play(['nInsomniac', 'nWolf', 'nTrouble'], { nTrouble: [['C', 'A', 'B']] });
  assert.equal(g.s.notes.A.at(-1).p.role, 'nWolf');
  g = play(['nSeer', 'nWolf', V], { nSeer: [['A', 'c0'], ['A', 'c2']] });
  assert.deepEqual(notes(g, 'A'), ['n_center', 'n_center']);
});

test('wolves, minion, masons and their knowledge', () => {
  let g = play(['nWolf', 'nDream', 'nMinion', 'nMystic'], { nMystic: [['D', 'C']] });
  assert.deepEqual(g.s.notes.A[0].p.names, ['B', 'D']);
  assert.equal(g.s.notes.B, undefined); // sleeps and knows nothing
  assert.deepEqual(g.s.notes.C[0].p.names, ['A', 'B', 'D']);
  assert.deepEqual(notes(g, 'D'), ['n_pack', 'n_saw']);
  g = play(['nWolf', V, V], { nWolf: [['A', 'c0']] });
  assert.deepEqual(notes(g, 'A'), ['n_lone', 'n_center']);
  g = play(['nAlpha', V, V], { nAlpha: [['A', 'B']] });
  assert.equal(hold(g, 'B'), 'nWolf');
  g = play(['nMason', 'nMason', 'nWolf']);
  assert.deepEqual([g.s.notes.A[0].p.names, g.s.notes.B[0].p.names], [['B'], ['A']]);
});

test('sentinel, aura seer, investigator, revealer, curator', () => {
  let g = play(['nSentinel', 'nWolf', 'nRobber', V], { nSentinel: [['A', 'B']], nRobber: [['C', 'D']] });
  assert.deepEqual(g.s.shields, ['B']);
  g = play(['nSentinel', 'nRobber', 'nWolf'], { nSentinel: [['A', 'B']] });
  assert.ok(notes(g, 'B').includes('n_shielded')); // cannot move its own shielded card
  g = play(['nAura', 'nSeer', 'nRobber', 'nWolf'], { nSeer: [['B', 'c0']] });
  assert.deepEqual(g.s.notes.A[0].p.names, ['B']);
  g = play(['nInvestigator', 'nWolf', V], { nInvestigator: [['A', 'B']] });
  assert.equal(hold(g, 'A'), 'nWolf');
  g = play(['nInvestigator', V, 'nWolf'], { nInvestigator: [['A', 'B'], ['A', 'C']] });
  assert.equal(hold(g, 'A'), 'nWolf');
  g = play(['nRevealer', 'nWolf', V], { nRevealer: [['A', 'B']] });
  assert.deepEqual(g.s.open, []);
  g = play(['nRevealer', 'nWolf', V], { nRevealer: [['A', 'C']] });
  assert.equal(g.publicView().players[2].role, V);
  for (const seed of range(1, 30)) {
    g = play(['nCurator', 'nPrince', 'nWolf'], { nCurator: [['A', 'B']] }, C, seed);
    const token = g.s.tokens.B;
    assert.equal(hold(g, 'B'), ARTIFACTS[token] ?? 'nPrince');
    assert.ok(notes(g, 'B').includes('n_token_' + token) && !JSON.stringify(g.viewFor('A')).includes(token));
    assert.equal(vote(g, { A: 'B', C: 'B', B: 'A' }).dead.includes('B'), !!ARTIFACTS[token]); // these three cancel the prince's power
  }
});

test('doppelgänger takes role, team and action', () => {
  let g = play(['nDoppel', 'nRobber', 'nWolf'], { nDoppel: [['A', 'B'], ['A', 'C']] });
  assert.equal(hold(g, 'A'), 'nWolf');
  assert.equal(hold(g, 'C'), 'nRobber'); // whoever ends up with the card has the copied role
  g = play(['nDoppel', 'nWolf', V], { nDoppel: [['A', 'B']] });
  assert.deepEqual([g.s.notes.A.at(-1).p.names, g.s.notes.B[0].p.names], [['B'], ['A']]);
  g = play(['nDoppel', 'nInsomniac', 'nTrouble', 'nWolf'], { nDoppel: [['A', 'B']], nTrouble: [['C', 'A', 'D']] });
  assert.equal(g.s.notes.A.at(-1).p.role, 'nWolf');
  g = play(['nDoppel', 'nMinion', 'nWolf'], { nDoppel: [['A', 'B']] });
  assert.deepEqual(g.s.notes.A.at(-1).p.names, ['C']);
  g = play(['nDoppel', 'nTanner', 'nWolf'], { nDoppel: [['A', 'B']] });
  assert.deepEqual(vote(g, { B: 'A', C: 'A', A: 'B' }), { ...g.s.result, winners: ['tanner'], won: ['A'] });
});

test('votes: ties, one each, hunter, bodyguard, prince', () => {
  let r = vote(play(['nWolf', V, V]), { A: 'B', B: 'C', C: 'A' });
  assert.deepEqual([r.dead, r.winners], [[], ['wolves']]);
  r = vote(play(['nWolf', V, V, V]), { A: 'B', B: 'A', C: 'A', D: 'B' });
  assert.deepEqual([r.dead, r.winners], [['A', 'B'], ['village']]);
  r = vote(play(['nHunter', 'nWolf', V, V]), { A: 'B', B: 'A', C: 'A', D: 'C' });
  assert.deepEqual([r.dead, r.winners], [['A', 'B'], ['village']]);
  r = vote(play(['nBodyguard', 'nWolf', V, V, V]), { A: 'C', B: 'C', D: 'C', C: 'B', E: 'B' });
  assert.deepEqual([r.dead, r.saved], [['B'], ['C']]);
  r = vote(play(['nPrince', 'nWolf', V]), { B: 'A', C: 'A', A: 'B' });
  assert.deepEqual([r.dead, r.saved, r.winners], [[], ['A'], ['wolves']]);
  r = vote(play(['nHunter', 'nPrince', 'nWolf', V]), { A: 'B', B: 'A', C: 'A', D: 'C' });
  assert.deepEqual(r.dead, ['A']); // not even the hunter can take the prince
});

test('who wins', () => {
  const all = (to, n) => Object.fromEntries(range(0, n).map((i) => 'ABCDEFGHIJ'[i]).filter((x) => x !== to).map((x) => [x, to]));
  const win = (roles, to) => { const r = vote(play(roles, {}, ['nWolf', V, V]), all(to, roles.length)); return [r.winners.join(), r.won.join('')]; };
  assert.deepEqual(win([V, 'nWolf', V], 'B'), ['village', 'AC']);
  assert.deepEqual(win([V, 'nWolf', 'nMinion'], 'A'), ['wolves', 'BC']);
  assert.deepEqual(win([V, 'nWolf', 'nMinion'], 'C'), ['wolves', 'BC']);
  assert.deepEqual(win([V, V, 'nMinion'], 'C'), ['village', 'AB']);
  assert.deepEqual(win([V, V, 'nMinion'], 'A'), ['wolves', 'C']);
  assert.deepEqual(win([V, V, V], 'A'), ['', '']);
  assert.deepEqual(win([V, 'nWolf', 'nTanner'], 'C'), ['tanner', 'C']);
  let r = vote(play([V, V, V], {}, ['nWolf', V, V]), { A: 'B', B: 'C', C: 'A' });
  assert.deepEqual([r.winners, r.won], [['village'], ['A', 'B', 'C']]);
  r = vote(play([V, 'nWolf', 'nTanner', V]), { A: 'B', D: 'B', B: 'C', C: 'B' });
  assert.deepEqual(r.winners, ['village']); // the tanner lives
  r = vote(play([V, 'nWolf', 'nTanner', V]), { A: 'B', D: 'C', B: 'C', C: 'B' });
  assert.deepEqual([r.winners, r.won], [['tanner', 'village'], ['A', 'C', 'D']]);
});

test('bad messages change nothing', () => {
  const g = new OneNight({ players: ['A', 'B', 'C'].map((id) => ({ id, name: id })), deck: ['nSeer', 'nWolf', V, ...C] }, { rng: seeded(3), now: () => 0 });
  for (const m of [null, 5, {}, { a: 'pick' }, { a: 'pick', t: ['B'] }, { a: 'claim', role: 'nSeer' }]) assert.equal(g.submit('A', m), false);
  'ABC'.split('').forEach((id) => g.submit(id, { a: 'ack' }));
  g.tick();
  const before = JSON.stringify(g.s);
  for (const id of ['A', 'C', 'Z', '__proto__', 'constructor']) for (const t of [['c0'], ['B'], ['x'], ['__proto__'], [{}], []]) assert.equal(g.submit(id, { a: 'pick', t }), false);
  for (const t of [['x'], ['A'], ['c9'], ['c0', 'c1'], ['c0', 'c0', 'c1'], 'c0', null]) assert.equal(g.submit('B', { a: 'pick', t }), false);
  assert.equal(JSON.stringify(g.s), before);
});

test('1500 bot games: they end, keep every card and leak nothing', () => {
  const wins = {}, first = new Set();
  for (const seed of range(0, 1500)) {
    const n = 3 + (seed % 8), presets = nightPresets(n), p = presets[Math.floor(seed / 8) % presets.length];
    let t = 0, steps = 0;
    let g = new OneNight({ players: range(0, n).map((i) => ({ id: 'P' + i, name: 'N' + i, bot: true })), roles: p.roles, draw: p.draw }, { rng: seeded(seed), now: () => t });
    const cards = () => Object.values(g.s.cards).map((c) => c.role).sort().join(), start = cards();
    while (g.s.phase !== 'end') {
      t += 1000;
      if (g.tick()) {
        assert.equal(cards(), start);
        if (g.s.phase !== 'end') for (const x of g.s.players) {
          const v = g.viewFor(x.id);
          for (const o of v.players) assert.ok(!o.role || g.s.open.includes(o.id));
          assert.ok(!v.center && !v.result && !v.narrator && !('cards' in v) && !('tokens' in v) && !('acts' in v));
          if (p.draw) assert.equal(v.counts, null);
        }
        if (seed % 10 === 0) g = OneNight.restore(JSON.parse(JSON.stringify(g.s)), { rng: g.rng, now: () => t });
      }
      if (g.s.phase === 'day' && steps % 20 === 0 && steps > 200) g.next();
      assert.ok(++steps < 5000, 'stuck in ' + g.s.phase);
    }
    wins[g.s.winner] = (wins[g.s.winner] ?? 0) + 1;
    g.s.players.forEach((x) => first.add(x.first));
  }
  console.log(wins);
  assert.equal(first.size, NIGHT_IDS.length);
  for (const k of ['village', 'wolves', 'tanner']) assert.ok(wins[k] > 20, k);
});
