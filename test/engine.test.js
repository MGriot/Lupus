import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../web/js/engine.js';
import { ROLE_IDS, suggestRoles, roleProblems, roleAdvice, mixRoles, powerOf } from '../web/js/rules.js';
import { seeded } from './helper.js';

const NAMES = Array.from({ length: 24 }, (_, i) => 'P' + i);
function make({ n = 8, bots = false, seed = 1, roles, ...rest } = {}) {
  const clock = { t: 0 };
  const g = new Game({
    players: NAMES.slice(0, n).map((name) => ({ id: name, name, bot: bots })),
    roles: roles ?? suggestRoles(n), twisted: false, ...rest,
  }, { rng: seeded(seed), now: () => clock.t });
  g.clock = clock;
  return g;
}
/** Gives fixed roles so that scenarios are readable. */
function cast(g, roles) {
  g.s.players.forEach((x, i) => { x.role = x.first = roles[i]; });
  return g;
}
const C8 = ['wolf', 'wolf', 'seer', 'guard', 'villager', 'villager', 'villager', 'villager'];
function toNight(g) { for (const x of g.s.players) g.submit(x.id, { a: 'ack' }); g.next(); assert.equal(g.s.phase, 'night'); return g; }
/** Lets the clock of the night run until this call opens (or the night ends). */
function call(g, name) {
  while (g.s.phase === 'night' && (g.s.night.rest || g.s.night.calls[g.s.night.call] !== name)) g.next(true);
  return g;
}
const endNight = (g) => { while (g.s.phase === 'night') g.next(true); };
const pick = (g, id, ...t) => assert.ok(g.submit(id, { a: 'pick', t }), `${id} -> ${t}`);
function night(g, victims = [], extra = {}) {
  while (g.s.phase === 'night') {
    if (!g.s.night.rest) for (const x of g.alive) {
      const task = g.taskNow(x.id);
      if (!task.targets || !g.awake(x.id, 'task')) continue;
      if (task.must && g.s.night.tasks[x.id].kind !== 'sleep') { pick(g, x.id, task.targets[0]); continue; } // the question for everybody
      if (task.kind === 'hunt') { if (victims.length) g.submit(x.id, { a: 'pick', t: victims, ...extra.hunt }); }
      else if (extra[x.id]) pick(g, x.id, ...extra[x.id]);
      else if (task.must) pick(g, x.id, task.targets[0]);
    }
    g.next(true);
  }
}
function voteAll(g, target, other) {
  for (const id of g.s.vote.voters) pick(g, id, id === target ? other : target);
  g.next();
}
const dead = (g) => g.s.players.filter((x) => !x.alive).map((x) => x.id);
const news = (g, id) => (g.s.news[id] ?? []).map((n) => n.k);

test('role limits and proposal', () => {
  assert.deepEqual(suggestRoles(8), { ...Object.fromEntries(ROLE_IDS.map((r) => [r, 0])), wolf: 2, villager: 4, seer: 1, guard: 1 });
  assert.deepEqual([8, 11, 12, 17, 18].map((n) => suggestRoles(n).wolf), [2, 2, 3, 3, 4]); // the table of the rulebook
  for (let n = 4; n <= 24; n++) assert.deepEqual(roleProblems(suggestRoles(n), n), [], 'n=' + n);
  assert.ok(roleProblems({ ...suggestRoles(8), seer: 2, villager: 3 }, 8).includes('badCount'));
});

test('saved games restore exactly', () => {
  const g = make({ n: 10, bots: true, seed: 5, twisted: true });
  for (let i = 0; i < 60; i++) { g.clock.t += 500; g.tick(); }
  const h = Game.restore(JSON.parse(JSON.stringify(g.s)), { now: () => g.clock.t });
  assert.deepEqual(h.s, g.s);
  for (let i = 0; i < 20000 && h.s.phase !== 'end'; i++) { g.clock.t += 500; if (!h.tick() && ['dawn', 'dusk'].includes(h.s.phase) && !h.s.card) h.next(); }
  assert.equal(h.s.phase, 'end');
});

test('wolves kill, guard saves, seer learns the role', () => {
  let g = toNight(cast(make(), C8));
  night(g, ['P4'], { P3: ['P5'], P2: ['P0'] });
  assert.deepEqual(dead(g), ['P4']);
  assert.deepEqual(g.s.news.P2[0].p, { name: 'P0', role: 'wolf' });
  g = toNight(cast(make(), C8));
  night(g, ['P4'], { P3: ['P4'] });
  assert.deepEqual(dead(g), []);
});

test('seer confirmation is final and shown at once', () => {
  const g = call(toNight(cast(make(), C8)), 'seer');
  pick(g, 'P2', 'P0');
  assert.ok(g.submit('P2', { a: 'confirm' }));
  assert.equal(g.viewFor('P2').pick.answer.p.role, 'wolf');
  assert.equal(g.submit('P2', { a: 'pick', t: ['P1'] }), false);
});

test('no survey answer kills, unless the player is offline', () => {
  const g = toNight(cast(make(), C8));
  g.setOnline('P5', false);
  call(g, 'village');
  for (const id of ['P0', 'P1', 'P2', 'P3', 'P6', 'P7']) pick(g, id, id === 'P0' ? 'P1' : 'P0');
  endNight(g);
  assert.deepEqual(dead(g), ['P4']);
  assert.ok(!JSON.stringify(g.viewFor('P6')).includes('survey'), 'cause must stay hidden');
});

test('lovers die together and a wolf pack cannot target itself', () => {
  const g = toNight(cast(make({ n: 10, roles: { wolf: 2, seer: 1, guard: 1, cupid: 1, medium: 1, mayor: 1, villager: 3 } }), ['wolf', 'wolf', 'seer', 'guard', 'cupid', 'medium', 'mayor', 'villager', 'villager', 'villager']));
  assert.deepEqual(g.s.night.calls, ['cupid', 'wolf', 'guard', 'seer', 'village'], 'no medium while nobody was voted out');
  assert.equal(call(g, 'cupid').submit('P0', { a: 'pick', t: ['P7'] }), false, 'the wolves wait for their call');
  assert.equal(g.submit('P4', { a: 'pick', t: ['P4', 'P7'] }), false);
  night(g, ['P7'], { P4: ['P7', 'P8'] });
  assert.deepEqual(dead(g).sort(), ['P7', 'P8']);
});

test('vote: quorum, mayor weight, tie, runoff, second tie', () => {
  const roles = ['wolf', 'wolf', 'seer', 'guard', 'mayor', 'villager', 'villager', 'villager'];
  const start = () => { const g = toNight(cast(make(), roles)); night(g); g.next(); g.next(); assert.equal(g.s.phase, 'vote'); return g; };
  let g = start(); // 8 alive: 3 votes are not enough
  for (const id of ['P5', 'P6', 'P7']) pick(g, id, 'P0');
  g.next(true);
  assert.deepEqual(dead(g), []);
  g = start(); // the mayor breaks a 3-3 tie
  for (const id of ['P5', 'P6', 'P7']) pick(g, id, 'P0');
  for (const id of ['P0', 'P1', 'P4']) pick(g, id, 'P5');
  g.next(true);
  assert.deepEqual(dead(g), ['P5']);
  g = start();
  const split = () => { for (const id of ['P5', 'P6']) pick(g, id, 'P0'); for (const id of ['P0', 'P1']) pick(g, id, 'P6'); g.next(true); };
  split();
  assert.equal(g.s.vote.kind, 'runoff');
  assert.deepEqual([...g.s.vote.candidates].sort(), ['P0', 'P6']);
  assert.equal(g.submit('P2', { a: 'pick', t: ['P7'] }), false);
  split();
  assert.equal(g.s.phase, 'dusk');
  assert.deepEqual(dead(g), []);
});

const eventNight = (id, n = 10) => {
  const roles = ['wolf', 'wolf', 'seer', 'guard', ...Array(n - 4).fill('villager')];
  const count = { wolf: 2, seer: 1, guard: 1, villager: n - 4 };
  return toNight(cast(make({ n, roles: count, twisted: true, force: { night: [id], day: [null], dawn: [null], postvote: [null], dusk: [null] } }), roles));
};
test('night events', () => {
  let g = eventNight('bloodmoon');
  night(g, ['P4', 'P5'], { P3: ['P4'] });
  assert.deepEqual(dead(g), ['P5']);
  assert.equal(g.viewFor('P9').note, 'bloodmoon');

  g = call(eventNight('quiet'), 'wolf');
  assert.equal(g.submit('P0', { a: 'pick', t: ['P4'] }), false);
  night(g); assert.deepEqual(dead(g), []);

  g = eventNight('bite');
  night(g, ['P4'], { hunt: { bite: true } });
  assert.deepEqual(dead(g), []);
  assert.equal(g.p('P4').role, 'wolf');
  assert.deepEqual(news(g, 'P4'), ['bitten']);
  assert.deepEqual(news(g, 'P0'), ['joined']);
  assert.deepEqual(news(g, 'P5'), []);

  g = eventNight('scent');
  night(g, ['P4'], { hunt: { sniff: 'P2' } });
  assert.equal(g.s.news.P1.find((x) => x.k === 'sniffed').p.role, 'seer');

  g = call(eventNight('lonewolf'), 'wolf');
  assert.equal(['P0', 'P1'].filter((id) => g.submit(id, { a: 'pick', t: ['P4'] })).length, 1);

  g = eventNight('traitor');
  const to = g.s.night.offer.to;
  assert.ok(!g.viewFor(to).offer, 'not yet');
  call(g, 'wolf');
  assert.equal(g.viewFor('P0').packEvent, null);
  call(g, 'village');
  assert.ok(g.viewFor(to).offer && !g.viewFor('P0').offer);
  g.submit(to, { a: 'offer', yes: true });
  night(g);
  assert.equal(g.p(to).role, 'wolf');
});

const eventDay = (force, n = 10) => {
  const roles = ['wolf', 'wolf', 'seer', 'guard', ...Array(n - 4).fill('villager')];
  const g = toNight(cast(make({
    n, roles: { wolf: 2, seer: 1, guard: 1, villager: n - 4 }, twisted: true,
    force: { night: [null, null], day: [null], dawn: [null, null], postvote: [null], dusk: [null], ...force },
  }), roles));
  night(g); g.next();
  return g;
};
const toVote = (g) => { while (g.s.phase !== 'vote') g.next(true); };
test('day events', () => {
  let g = eventDay({ day: ['truce'] });
  assert.equal(g.publicView().card, 'truce');
  g.next(); g.next(); assert.equal(g.s.phase, 'dusk'); assert.deepEqual(dead(g), []);

  g = eventDay({ day: ['secret'] }); toVote(g);
  pick(g, 'P4', 'P0');
  assert.equal(g.viewFor('P5').vote.votes, null);
  voteAll(g, 'P0', 'P4');
  assert.equal(g.publicView().result.rank, null);
  assert.deepEqual(dead(g), ['P0']);

  g = eventDay({ day: ['double'] }); toVote(g);
  for (const id of ['P0', 'P1', 'P2', 'P3', 'P4']) pick(g, id, 'P5');
  for (const id of ['P5', 'P6', 'P7']) pick(g, id, 'P0');
  g.next(true);
  assert.deepEqual(dead(g).sort(), ['P0', 'P5']);

  g = eventDay({ day: ['chain'] }); g.next(); g.next();
  let guard = 0;
  while (g.s.phase === 'chain' && guard++ < 20) {
    assert.equal(g.submit(g.s.chain.turn, { a: 'pick', t: [g.s.chain.turn] }), false);
    pick(g, g.s.chain.turn, g.unsaved[0]);
  }
  assert.equal(dead(g).length, 1);

  g = eventDay({ day: ['witness'] });
  const told = Object.keys(g.s.news).find((id) => g.s.news[id].some((x) => x.k === 'witness'));
  const name = g.s.news[told].find((x) => x.k === 'witness').p.name;
  assert.notEqual(g.p(name).role, 'wolf'); assert.notEqual(name, told);
  assert.equal(g.publicView().event, undefined);

  g = eventDay({ day: ['immunity'] }); toVote(g); g.next(true); g.next();
  assert.equal(g.s.night.poll, 'immune');
  night(g, ['P5'], Object.fromEntries(['P4', 'P5', 'P6', 'P7', 'P8', 'P9'].map((id) => [id, ['P5']])));
  assert.deepEqual(dead(g), []);
});

test('after the vote', () => {
  let g = eventDay({ postvote: ['lastchance'] }); toVote(g); voteAll(g, 'P4', 'P5');
  assert.equal(g.publicView().card, 'lastchance'); g.next();
  assert.equal(g.submit('P5', { a: 'pick', t: ['P6', 'P7'] }), false);
  assert.ok(g.submit('P4', { a: 'pick', t: ['P6', 'P7'], ok: true }));
  assert.equal(g.s.vote.voters.length, 7);
  assert.equal(g.submit('P4', { a: 'pick', t: ['P6'] }), false);
  for (const id of g.s.vote.voters) pick(g, id, 'P6');
  g.next(); assert.deepEqual(dead(g), ['P6']);

  g = eventDay({ postvote: ['lastchance'] }); toVote(g); voteAll(g, 'P4', 'P5');
  g.next(); g.next(); assert.equal(g.s.phase, 'lastpick', 'the host cannot skip it');
  g.clock.t += 31000; g.tick(); assert.deepEqual(dead(g), ['P4']);

  g = eventDay({ postvote: ['vengeance'], dusk: ['reveal'] }); toVote(g); voteAll(g, 'P4', 'P5');
  g.next(); pick(g, 'P4', 'P0');
  assert.deepEqual(dead(g).sort(), ['P0', 'P4']);
  assert.equal(g.publicView().players[4].role, 'villager');
  assert.equal(g.publicView().players[0].role, null, 'only the voted player is revealed');
});

test('suspected player gets a gift that works', () => {
  for (const [gift, check] of Object.entries({
    shield: (g, id) => { toVote(g); voteAll(g, id, id === 'P4' ? 'P5' : 'P4'); assert.ok(g.p(id).alive); },
    extravote: (g, id) => assert.equal(g.weight(id), 2),
    clue: (g, id) => assert.ok(g.s.news[id].some((x) => x.k.startsWith('clue'))),
    safenight: (g, id) => { toVote(g); g.next(true); g.next(); night(g, [id]); assert.ok(g.p(id).alive); },
  })) {
    const g = toNight(cast(make({ n: 10, twisted: true, roles: { wolf: 2, seer: 1, guard: 1, villager: 6 }, force: { night: [null, null], dawn: ['suspected', null], day: [null], postvote: [null], dusk: [null] } }), ['wolf', 'wolf', 'seer', 'guard', ...Array(6).fill('villager')]));
    call(g, 'village');
    for (const id of ['P0', 'P1', 'P2', 'P3', 'P5', 'P6', 'P7', 'P8', 'P9']) pick(g, id, 'P4');
    pick(g, 'P4', 'P5'); endNight(g);
    assert.equal(g.s.suspect.id, 'P4');
    assert.ok(!('gift' in g.viewFor('P5')) && g.viewFor('P5').favour);
    g.s.suspect.gifts[0] = gift;
    assert.equal(g.submit('P5', { a: 'gift', i: 0 }), false);
    assert.ok(g.submit('P4', { a: 'gift', i: 0 }));
    g.next(); check(g, 'P4');
  }
});

test('human narrator: lovers first, dead roles still called, votes entered as totals', () => {
  const roles = ['wolf', 'seer', 'guard', 'cupid', 'medium', 'villager', 'villager', 'villager'];
  const g = cast(make({ mode: 'narrator', roles: { wolf: 1, seer: 1, guard: 1, cupid: 1, medium: 1, villager: 3 } }), roles);
  for (const x of g.s.players) g.submit(x.id, { a: 'ack' });
  g.next();
  assert.equal(g.s.phase, 'first');
  assert.equal(g.narrateLovers('P3', ['P3', 'P5']), false);
  assert.ok(g.narrateLovers('P3', ['P5', 'P6']));
  g.next();
  assert.deepEqual(g.nightSteps().map((x) => x.role), ['wolf', 'guard', 'seer']);
  assert.ok(g.narrate(['P0'], { a: 'pick', t: ['P1'] }));
  g.next(true);
  assert.deepEqual(dead(g), ['P1']);
  g.next(); g.narrateDay(5, 1); g.next();
  g.narrateVotes({ P5: 3, P0: 2 });
  assert.deepEqual(dead(g).sort(), ['P1', 'P5', 'P6']);
  g.next();
  const steps = g.nightSteps();
  assert.ok(steps.find((x) => x.role === 'seer').dead);
  assert.ok(steps.find((x) => x.role === 'medium').task.targets.includes('P5'));
  assert.ok(!steps.find((x) => x.role === 'medium').task.targets.includes('P1'));
});

test('a dropped player is replaced by a bot and can come back', () => {
  const g = call(toNight(cast(make(), C8)), 'village');
  g.setOnline('P4', false);
  g.clock.t += 14000; g.tick(); assert.equal(g.p('P4').auto, false);
  g.clock.t += 2000; g.tick(); assert.equal(g.p('P4').auto, true);
  g.clock.t += 2000; g.tick(); assert.ok(g.s.night.answers.P4);
  g.setOnline('P4', true); assert.equal(g.p('P4').auto, false);
});

test('the night goes one call at a time, by the clock, whoever is alive', () => {
  const g = toNight(cast(make(), C8)), seen = [];
  g.p('P3').alive = false; // the guard is gone, and nobody can tell
  while (g.s.phase === 'night') {
    const { n, rest, call: role } = g.publicView().night;
    const awake = g.alive.filter((x) => g.viewFor(x.id).task.kind !== 'wait').map((x) => x.id);
    seen.push([role, rest, awake.join()]);
    assert.equal(g.publicView().ready, false);
    g.next();
    assert.equal(g.publicView().night.n, n, 'the host cannot skip a call');
    const from = g.clock.t, seq = g.s.seq;
    while (g.s.seq === seq) { g.clock.t += 500; g.tick(); }
    assert.equal(g.clock.t - from, role === null ? 8000 : rest ? 4000 : { wolf: 25000, guard: 15000, seer: 20000, village: 20000 }[role], role);
  }
  assert.deepEqual(seen, [[null, true, ''], ['wolf', false, 'P0,P1'], ['wolf', true, ''], ['guard', false, ''], ['guard', true, ''], ['seer', false, 'P2'], ['seer', true, ''], ['village', false, 'P0,P1,P2,P4,P5,P6,P7']]); // the last question is for everybody
});

test('a human narrator moves the calls on when the players have chosen', () => {
  const g = toNight(cast(make({ autoTalk: false }), C8));
  g.next();
  assert.equal(g.s.night.calls[g.s.night.call], 'wolf');
  g.next();
  assert.equal(g.s.night.call, 0, 'the wolves have not chosen');
  pick(g, 'P0', 'P4'); pick(g, 'P1', 'P4');
  g.next();
  assert.ok(g.s.night.rest);
});

test('open eyes: everybody answers at once, and a second time when there is a witch', () => {
  let g = toNight(cast(make({ eyes: 'open' }), C8));
  assert.deepEqual(g.s.night.calls, ['all']);
  g.next(true);
  assert.deepEqual(g.alive.map((x) => g.viewFor(x.id).task.kind), ['hunt', 'hunt', 'see', 'guard', 'suspect', 'suspect', 'suspect', 'suspect']);
  assert.ok(!g.viewFor('P4').packPicks && g.viewFor('P0').packPicks);
  for (const [id, to] of [['P0', 'P4'], ['P1', 'P4'], ['P2', 'P0'], ['P3', 'P3'], ['P4', 'P0'], ['P5', 'P0'], ['P6', 'P0']]) pick(g, id, to);
  assert.equal(g.publicView().left, 45000);
  pick(g, 'P7', 'P0');
  assert.equal(g.publicView().left, 6000, 'all have chosen: a few seconds to change idea');
  assert.equal(g.publicView().ready, false);
  g.clock.t += 6000; g.tick();
  assert.deepEqual([g.s.phase, dead(g)], ['dawn', ['P4']]);

  g = table(['wolf', 'witch', 'seer', V, V, V, V], { eyes: 'open' });
  assert.deepEqual(g.s.night.calls, ['all', 'again']);
  g.next(true);
  assert.equal(g.viewFor('P1').task.kind, 'suspect', 'she does not know the prey yet');
  for (const [id, to] of [['P0', 'P3'], ['P1', 'P0'], ['P2', 'P0'], ['P3', 'P0'], ['P4', 'P0'], ['P5', 'P0']]) pick(g, id, to); // P6 says nothing
  g.next(true); g.next(true);
  assert.deepEqual(g.alive.map((x) => g.viewFor(x.id).task.kind), ['suspect', 'brew', 'suspect', 'suspect', 'suspect', 'suspect', 'suspect']);
  assert.deepEqual([g.viewFor('P1').task.prey, g.viewFor('P3').pick.t], [['P3'], ['P0']]);
  assert.ok(g.submit('P1', { a: 'pick', t: [], heal: true }));
  pick(g, 'P0', 'P1'); pick(g, 'P2', 'P0');
  g.next(true);
  assert.deepEqual(dead(g), ['P6'], 'healed; and whoever never answered is out');
  assert.equal(g.s.news.P2[0].k, 'seen');
});

test('three ways to vote: open, totals only, secret', () => {
  for (const [ballot, live, votes, rank] of [['open', true, true, true], ['count', false, false, true], ['secret', false, false, false]]) {
    const g = toNight(cast(make({ ballot }), C8));
    night(g); g.next(); g.next();
    pick(g, 'P4', 'P0');
    for (const v of [g.viewFor('P5'), g.narratorView()]) { assert.equal(!!v.vote.votes, live, ballot); assert.equal(v.vote.secret, !live); }
    assert.equal(g.viewFor('P4').myVote, 'P0');
    voteAll(g, 'P0', 'P4');
    const r = g.viewFor('P5').result;
    assert.equal(!!r.votes, votes, ballot);
    assert.equal(!!r.rank, rank, ballot);
    assert.deepEqual(dead(g), ['P0']);
  }
});

// ---------- the roles added to the classic game ----------
const only = (counts) => ({ ...Object.fromEntries(ROLE_IDS.map((r) => [r, 0])), ...counts });
/** A match with exactly these roles, in this order. */
function table(roles, o = {}) {
  const counts = {};
  for (const r of roles) counts[r] = (counts[r] ?? 0) + 1;
  return toNight(cast(make({ n: roles.length, roles: counts, ...o }), roles));
}
const V = 'villager';
const untilVote = (g) => { while (g.s.phase !== 'vote') g.next(true); return g; };

test('a hand-made match may use any role: only impossible ones are refused', () => {
  assert.deepEqual(roleProblems({ wolf: 1, villager: 7 }, 8), []);
  assert.deepEqual(roleProblems({ wolf: 3, hunter: 1, tanner: 1, prince: 1, witch: 1, cupid: 1 }, 8), []);
  assert.deepEqual(roleProblems({ villager: 8 }, 8), ['noWolf']);
  assert.deepEqual(roleProblems({ wolf: 4, villager: 4 }, 8), ['wolves']);
  assert.deepEqual(roleProblems({ wolf: 1, villager: 6 }, 8), ['total']);
  assert.deepEqual(roleAdvice(only({ wolf: 2, seer: 1, villager: 5 }), 8), []); // the basic match of the rulebooks
  const keys = (c, n) => roleAdvice(only(c), n).map((x) => x.k);
  assert.deepEqual(keys({ wolf: 1, seer: 1, mason: 1, villager: 7 }, 10), ['wolvesOne', 'mason', 'easyVillage']);
  assert.ok(keys({ wolf: 2, apprentice: 1, villager: 5 }, 8).includes('heir') && keys({ wolf: 2, villager: 6 }, 8).includes('seer'));
});

test('the random mix is valid, balanced and different every time', () => {
  for (let n = 6; n <= 24; n++) {
    const seen = new Set(), used = new Set();
    for (let s = 0; s < 60; s++) {
      const c = mixRoles(n, seeded(s * 100 + n));
      assert.deepEqual(roleProblems(c, n), [], 'n=' + n);
      assert.ok(c.villager >= 1 && c.mason !== 1 && Math.abs(powerOf(c)) <= 8, JSON.stringify(c));
      seen.add(JSON.stringify(c));
      ROLE_IDS.filter((r) => c[r]).forEach((r) => used.add(r));
    }
    assert.ok(seen.size > 8, `n=${n}: ${seen.size}`);
    if (n >= 9) assert.equal(used.size, ROLE_IDS.length, 'every role comes up, n=' + n);
  }
});

test('minion and masons know their people from the start', () => {
  const deal = (seed) => make({ n: 9, seed, roles: { wolf: 2, minion: 1, mason: 2, villager: 4 } });
  for (let seed = 1; seed < 20; seed++) {
    const g = deal(seed), names = (r) => g.s.players.filter((x) => x.role === r).map((x) => x.name);
    for (const x of g.s.players) {
      const v = g.viewFor(x.id).me.news[0];
      if (x.role === 'minion') assert.deepEqual([v.k, v.p.names], ['minion', names('wolf')]);
      else if (x.role === 'mason') assert.deepEqual([v.k, v.p.names], ['masons', names('mason').filter((n) => n !== x.name)]);
      else assert.equal(v, undefined);
    }
  }
  const g = table(['wolf', 'minion', V, V, V]);
  night(g); untilVote(g); voteAll(g, 'P0', 'P1');
  assert.equal(g.s.winner, 'village'); // the minion alone does not keep the pack alive
});

test('witch: sees the prey, heals once, poisons once, one potion a night', () => {
  let g = call(table(['wolf', 'witch', V, V, V, V, V]), 'wolf');
  pick(g, 'P0', 'P2');
  assert.equal(g.submit('P1', { a: 'pick', t: ['P3'] }), false, 'not her turn yet');
  call(g, 'witch');
  assert.deepEqual(g.viewFor('P1').task.prey, ['P2']);
  assert.ok(!JSON.stringify(['P0', 'P2', 'P3'].map((id) => g.viewFor(id))).includes('"prey"'));
  assert.ok(g.submit('P1', { a: 'pick', t: ['P3'] }) && g.submit('P1', { a: 'pick', t: [], heal: true }));
  endNightQuietly(g);
  assert.deepEqual(dead(g), []);
  untilVote(g); g.next(true); g.next(true); // nobody votes
  call(g, 'wolf'); pick(g, 'P0', 'P2'); call(g, 'witch');
  assert.equal(g.submit('P1', { a: 'pick', t: [], heal: true }), false, 'that potion is finished');
  pick(g, 'P1', 'P3'); endNightQuietly(g);
  assert.deepEqual(dead(g), ['P2', 'P3']);
  untilVote(g); g.next(true); g.next(true); call(g, 'village');
  assert.equal(g.s.night.tasks.P1.kind, 'sleep'); // no potions left: she answers like the others
  g = call(table(['wolf', 'witch', 'guard', V, V, V]), 'wolf');
  pick(g, 'P0', 'P3'); call(g, 'guard'); pick(g, 'P2', 'P3'); call(g, 'witch');
  assert.deepEqual(g.viewFor('P1').task.prey, []); // the guard was enough
  assert.equal(g.submit('P1', { a: 'pick', t: [], heal: true }), false);
  g = table(['wolf', 'witch', V, V, V], { mode: 'pass' });
  assert.equal(g.viewFor('P1').task.prey, null);
  assert.ok(g.submit('P1', { a: 'pick', t: [], heal: true }) && g.submit('P0', { a: 'pick', t: ['P1'] })); // in any order
  g.next(true);
  assert.deepEqual(dead(g), []);
});
/** Ends the night answering the compulsory questions. */
function endNightQuietly(g) {
  while (g.s.phase === 'night') {
    if (!g.s.night.rest && g.s.night.calls[g.s.night.call] === 'village') for (const x of g.alive) pick(g, x.id, g.taskNow(x.id).targets[0]);
    g.next(true);
  }
}

test('hunter: shoots when the pack or the vote kills, before anybody wins', () => {
  let g = table(['wolf', 'hunter', V]);
  night(g, ['P1']);
  assert.equal(g.s.phase, 'dawn'); // one wolf and one villager: it would be over
  assert.equal(g.viewFor('P2').players[1].role, 'hunter');
  g.next();
  assert.equal(g.s.phase, 'vengeance');
  pick(g, 'P1', 'P0');
  assert.deepEqual([g.s.phase, g.s.winner], ['end', 'village']);
  g = table(['wolf', 'hunter', V, V, V, V]);
  night(g, ['P1']); g.next(); pick(g, 'P1', 'P2');
  assert.deepEqual([g.s.phase, g.s.outs, dead(g)], ['dawn', ['P2'], ['P1', 'P2']]);
  g.next();
  assert.equal(g.s.phase, 'day');
  g = table(['wolf', 'hunter', V]);
  night(g, ['P1']); g.next(); g.next(true); // did not shoot
  assert.deepEqual([g.s.phase, g.s.winner], ['end', 'wolves']);
  g = table(['wolf', 'hunter', V, V, V, V]);
  night(g); untilVote(g); voteAll(g, 'P1', 'P0');
  assert.equal(g.s.phase, 'vengeance');
  pick(g, 'P1', 'P2');
  assert.deepEqual([g.s.phase, g.s.outs], ['dusk', ['P1', 'P2']]);
  g = call(table(['wolf', 'witch', 'hunter', V, V, V]), 'witch');
  pick(g, 'P1', 'P2'); endNightQuietly(g); g.next();
  assert.equal(g.s.phase, 'day', 'poison gives no time to shoot');
});

test('prince, tanner and apprentice', () => {
  let g = table(['wolf', 'prince', V, V, V]);
  night(g); untilVote(g); voteAll(g, 'P1', 'P0');
  assert.deepEqual([g.s.phase, g.s.outs, g.publicView().spared, dead(g)], ['dusk', [], ['P1'], []]);
  assert.equal(g.viewFor('P0').players[1].role, 'prince');
  g.next(); night(g, ['P1']);
  assert.deepEqual(dead(g), ['P1']);
  g = table(['wolf', 'tanner', V, V, V]);
  night(g); untilVote(g); voteAll(g, 'P1', 'P0');
  assert.deepEqual([g.s.phase, g.s.winner], ['end', 'tanner']);
  g = table(['wolf', 'tanner', V, V, V]);
  night(g, ['P1']);
  assert.notEqual(g.s.phase, 'end');
  g = table(['wolf', 'seer', 'apprentice', V, V, V, V]);
  assert.equal(g.s.night.tasks.P2.kind, 'sleep');
  night(g, ['P1']); untilVote(g); g.next(true); g.next(true);
  assert.deepEqual([g.p('P2').role, g.s.night.tasks.P2.kind, news(g, 'P2')], ['seer', 'see', ['promoted']]);
});

test('a person who narrates: the witch is told who was attacked', () => {
  const g = table(['wolf', 'witch', 'hunter', V, V, V], { mode: 'narrator' });
  g.narrate(['P0'], { a: 'pick', t: ['P2'] });
  const step = g.nightSteps().find((x) => x.role === 'witch');
  assert.deepEqual(step.task.prey, ['P2']);
  g.next(true);
  assert.deepEqual([g.s.phase, dead(g)], ['dawn', ['P2']]);
});
