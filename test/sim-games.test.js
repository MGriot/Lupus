import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../web/js/engine.js';
import { suggestRoles, EVENTS } from '../web/js/rules.js';
import { simulate, range } from './helper.js';

test('1000 random bot games finish with a correct winner and every event appears', () => {
  const { wins, seen } = simulate(Game, suggestRoles, range(0, 1000));
  console.log('winners', wins);
  assert.deepEqual(seen, Object.keys(EVENTS).sort());
  assert.ok(wins.village > 300 && wins.wolves > 300, JSON.stringify(wins));
});
