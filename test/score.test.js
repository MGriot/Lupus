import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS, MOODS, MUSIC, ROLE_MUSIC, THEMES, band, castOf, mixer, momentOf, soundFor, themeOf } from '../web/js/score.js';
import { ROLES, TURNS } from '../web/js/rules.js';
import { Game } from '../web/js/engine.js';
import { CALLS } from '../web/js/night-rules.js';

/** A context that plays nothing and refuses what a browser would refuse. */
function fakeContext(log) {
  const ok = (...x) => x.forEach((n) => assert.ok(Number.isFinite(n), 'not a number: ' + n));
  const param = () => ({
    value: 0, setValueAtTime(v, t) { ok(v, t); }, linearRampToValueAtTime(v, t) { ok(v, t); },
    exponentialRampToValueAtTime(v, t) { ok(v, t); assert.ok(v > 0); },
  });
  const node = (more = {}) => ({ connect: (to) => to, disconnect() {}, gain: param(), frequency: param(), detune: param(), Q: param(), ...more });
  const source = () => node({ start(t) { ok(t); assert.ok(t >= 10); log.push(t); }, stop(t) { ok(t); log.end = Math.max(log.end ?? 0, t); } });
  return {
    sampleRate: 8000, currentTime: 10, destination: node(), createGain: node, createBiquadFilter: node, createDelay: () => node({ delayTime: param() }), createOscillator: source, createBufferSource: source,
    createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createBuffer: (c, length) => ({ getChannelData: () => new Float32Array(length) }),
  };
}

test('every theme and every sound can be played', () => {
  const log = [], ctx = fakeContext(log), { music, effects } = mixer(ctx), clear = () => { log.length = 0; log.end = 0; };
  for (const [name, t] of Object.entries(THEMES)) for (let i = 0; i < 40; i++) {
    clear();
    t.play(band(ctx, music), i, 10);
    assert.ok(log.length && t.level > 0, name);
    assert.ok(Math.max(...log) < 10 + t.bar + 2.5, `${name} runs far beyond its bar`);
  }
  for (const [name, versions] of Object.entries(EFFECTS)) for (const f of versions) {
    clear();
    f(band(ctx, effects), 10);
    assert.ok(log.length && log.end < 16.5, name);
  }
});

test('every moment has music, and every call of the night its own sound', () => {
  for (const [moment, list] of Object.entries(MUSIC)) { assert.ok(list.length > 1, moment); for (const x of list) assert.ok(THEMES[x], x); }
  assert.deepEqual(Object.keys(THEMES).filter((x) => ![...Object.values(MUSIC).flat(), ...Object.values(ROLE_MUSIC).flatMap((o) => Object.values(o))].includes(x)), []);
  for (const role of [...Object.keys(TURNS), ...CALLS.map((c) => c.role)]) assert.ok(MUSIC[MOODS[role]] && EFFECTS[MOODS[role]], role);
  const views = ['lobby', 'deal', 'first', 'night', 'dawn', 'day', 'vote', 'chain', 'lastpick', 'vengeance', 'dusk'].flatMap((phase) => [[], [{ id: 'a' }]].map((outs) => ({ phase, outs, round: 1 })));
  for (const winner of ['village', 'wolves', 'none', 'both', 'tanner']) views.push({ phase: 'end', winner });
  for (const kind of ['main', 'runoff', 'last']) views.push({ phase: 'vote', vote: { kind } });
  for (const v of views) {
    assert.ok(MUSIC[momentOf(v)], JSON.stringify(v));
    if (!['lobby', 'deal'].includes(v.phase)) assert.ok(EFFECTS[soundFor(v)], JSON.stringify(v));
  }
});

test('the roles in play bring their own music, only when everybody knows them', () => {
  const heard = (moment, cast) => new Set(Array.from({ length: 60 }, (_, n) => themeOf(moment, n, cast)));
  assert.deepEqual([...heard('day', null)].sort(), [...MUSIC.day].sort());
  assert.ok(heard('day', ['wolf', 'hunter', 'mayor']).has('chase') && heard('day', ['nWolf', 'nHunter']).has('chase') && !heard('day', ['wolf', 'seer']).has('chase'));
  for (const x of MUSIC.day) assert.ok(heard('day', Object.keys(ROLES)).has(x), x); // and the others are still heard
  for (const own of Object.values(ROLE_MUSIC)) for (const x of Object.values(own)) assert.ok(THEMES[x], x);
  const roles = { wolf: 1, seer: 1, hunter: 1, villager: 4 }, players = Array.from({ length: 7 }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
  const open = new Game({ players, roles }), secret = new Game({ players, roles, draw: 'mix' });
  assert.deepEqual(castOf(open.publicView()).sort(), ['hunter', 'seer', 'villager', 'wolf']);
  open.p('p0').alive = false; open.p('p1').role = 'villager';
  assert.equal(new Set(players.map((p) => JSON.stringify(castOf(open.viewFor(p.id))))).size, 1);
  assert.equal(castOf(open.publicView()).length, 4);
  assert.equal(castOf(secret.publicView()), null);
  assert.equal(castOf(null), null);
});

test('music and sounds never depend on anything private', () => {
  const v = { phase: 'night', round: 2, night: { call: 'wolf', n: 1, rest: false } };
  const secret = (role, task) => ({ ...v, me: { role, alive: true }, task, offer: { yes: null } });
  assert.equal(new Set([v, secret('wolf', { kind: 'hunt' }), secret('villager', { kind: 'wait' })].map((x) => momentOf(x) + soundFor(x))).size, 1);
});
