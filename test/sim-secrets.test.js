import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../web/js/engine.js';
import { mixRoles } from '../web/js/rules.js';
import { simulate, seeded, range } from './helper.js';

test('nobody can read another role from their view', () => {
  let checked = 0;
  simulate(Game, (n) => mixRoles(Math.max(n, 4), seeded(n * 7 + checked)), range(2000, 2150), (g) => {
    if (g.s.phase === 'end') return;
    for (const x of g.s.players) {
      const v = g.viewFor(x.id);
      for (const o of v.players) assert.ok(!o.role || g.s.shown[o.id] === o.role);
      if (x.role !== 'wolf') assert.ok(!v.me.pack.length && !v.packPicks && !('packEvent' in v));
      assert.ok(!('narrator' in v) && !JSON.stringify(v).includes('"cause"'));
      checked++;
    }
  });
  assert.ok(checked > 10000);
});
