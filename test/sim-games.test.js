import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../web/js/engine.js';
import { suggestRoles, mixRoles, EVENTS } from '../web/js/rules.js';
import { simulate, seeded, range } from './helper.js';

test('1000 random bot games finish with a correct winner and every event appears', () => {
  const { wins, seen } = simulate(Game, suggestRoles, range(0, 1000));
  console.log('winners', wins);
  assert.deepEqual(seen, Object.keys(EVENTS).sort());
  assert.ok(wins.village > 300 && wins.wolves > 300, JSON.stringify(wins));
});

test('500 games with open eyes finish correctly and every side can win', () => {
  let seed = 0;
  const { wins } = simulate(Game, (n) => mixRoles(n, seeded(++seed)), range(8000, 8500), undefined, { eyes: 'open' });
  console.log('winners with open eyes', wins);
  assert.ok(wins.village > 120 && wins.wolves > 120, JSON.stringify(wins));
});

test('800 games with random mixes finish correctly and every side can win', () => {
  let seed = 0;
  const { wins } = simulate(Game, (n) => mixRoles(n, seeded(++seed)), range(5000, 5800));
  console.log('winners of the mixes', wins);
  assert.ok(wins.village > 200 && wins.wolves > 200 && wins.tanner > 5, JSON.stringify(wins));
});
