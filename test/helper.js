export function seeded(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays bot-only games for the given seeds, calling `each` on every changed state. */
export function simulate(Game, suggestRoles, seeds, each = () => {}, options = {}) {
  const wins = { village: 0, wolves: 0, tanner: 0, none: 0 }, seen = new Set();
  for (const seed of seeds) {
    const n = 4 + (seed % 21);
    let t = 0, steps = 0;
    const g = new Game({
      players: Array.from({ length: n }, (_, i) => ({ id: 'P' + i, name: 'P' + i, bot: true })),
      roles: suggestRoles(n), twisted: n >= 8, ...options,
    }, { rng: seeded(seed), now: () => t });
    while (g.s.phase !== 'end') {
      t += 500;
      if (g.tick()) each(g);
      else if (['dawn', 'dusk'].includes(g.s.phase) && !g.s.card) g.next();
      if (++steps > 60000) throw new Error(`stuck in ${g.s.phase}, seed ${seed}`);
    }
    const w = g.wolves.length, o = g.others.length;
    if (g.s.winner === 'village' ? w !== 0 || o === 0 : g.s.winner === 'wolves' && w < o) throw new Error('wrong winner, seed ' + seed);
    wins[g.s.winner]++;
    g.s.used.forEach((e) => seen.add(e));
  }
  return { wins, seen: [...seen].sort() };
}
export const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
