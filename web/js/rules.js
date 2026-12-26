// Static game data: roles, events, limits. No state and no text lives here.

// max: copies in a match. power: how much the role helps the village (+) or its enemies (-), a rough guide to balance.
export const ROLES = {
  wolf: { team: 'wolves', power: -6 },
  minion: { team: 'wolves', max: 1, power: -5 },
  villager: { team: 'village', power: 1 },
  seer: { team: 'village', max: 1, power: 7 },
  apprentice: { team: 'village', max: 1, power: 4 },
  guard: { team: 'village', max: 1, power: 3 },
  witch: { team: 'village', max: 1, power: 4 },
  hunter: { team: 'village', max: 1, power: 3 },
  medium: { team: 'village', power: 3 },
  mason: { team: 'village', max: 2, power: 2 },
  mayor: { team: 'village', power: 2 },
  prince: { team: 'village', max: 1, power: 3 },
  cupid: { team: 'village', power: -3 },
  tanner: { team: 'tanner', max: 1, power: -2 },
};
export const ROLE_IDS = Object.keys(ROLES);

export const MIN_CLASSIC = 4;
export const MIN_TWISTED = 8;
export const MAX_PLAYERS = 24;
export const MAX_BOTS = 7;

export const minPlayers = (twisted) => (twisted ? MIN_TWISTED : MIN_CLASSIC);

/** Wolves in the printed rulebooks for n players, [fewest, most]. Their tables go from 6 to 18 players. */
export function usualWolves(n) {
  if (n < 8) return [1, 1];
  if (n < 12) return [n === 8 ? 1 : 2, 2];
  return n < 16 ? [2, 3] : [3, n < 18 ? 3 : 4];
}
export const wolvesFor = (n) => (n < 8 ? 1 : n < 12 ? 2 : n < 18 ? 3 : n < 21 ? 4 : 5);

/** Automatic role proposal for n players. */
export function suggestRoles(n) {
  const counts = Object.fromEntries(ROLE_IDS.map((id) => [id, 0]));
  Object.assign(counts, { wolf: wolvesFor(n), seer: 1, guard: 1, medium: +(n >= 9), mayor: +(n >= 10), cupid: +(n >= 11), hunter: +(n >= 12), witch: +(n >= 13), minion: +(n >= 13) });
  counts.villager = n - ROLE_IDS.reduce((sum, id) => sum + counts[id], 0);
  return counts;
}

/** Highest count the plus button may reach for a role. The wolves must start as a minority, or the game would be over. */
export const maxFor = (id, n) => (id === 'wolf' ? Math.max(1, Math.floor((n - 1) / 2)) : ROLES[id].max ?? n);

/** Only what makes a match impossible to play; empty means that it can start. */
export function roleProblems(counts, n) {
  const get = (id) => counts[id] ?? 0;
  if (ROLE_IDS.some((id) => !Number.isInteger(get(id)) || get(id) < 0 || (id !== 'wolf' && get(id) > maxFor(id, n)))) return ['badCount'];
  const problems = [];
  if (ROLE_IDS.reduce((sum, id) => sum + get(id), 0) !== n) problems.push('total');
  if (get('wolf') < 1) problems.push('noWolf');
  else if (get('wolf') > maxFor('wolf', n)) problems.push('wolves');
  return problems;
}

export const powerOf = (counts) => ROLE_IDS.reduce((sum, id) => sum + (counts[id] ?? 0) * ROLES[id].power, 0);

/** What differs from the rulebooks or may spoil the match. It never stops anybody from playing. */
export function roleAdvice(counts, n) {
  const [a, b] = usualWolves(n), w = counts.wolf, power = powerOf(counts), out = [];
  if (n >= 6 && n <= 18 && (w < a || w > b)) out.push({ k: a !== b ? 'wolves' : a === 1 ? 'oneWolf' : 'wolvesOne', p: { n, a, b } });
  if (counts.mason === 1) out.push({ k: 'mason' });
  if (!counts.seer) out.push({ k: counts.apprentice ? 'heir' : 'seer' });
  if (Math.abs(power) >= 8) out.push({ k: power > 0 ? 'easyVillage' : 'easyWolves' });
  return out;
}

/** A balanced random mix: always wolves and a seer, the other roles change every time. */
export function mixRoles(n, rng = Math.random) {
  const pool = ROLE_IDS.filter((id) => !['wolf', 'villager', 'seer'].includes(id)), free = n - wolvesFor(n) - 1;
  let best = null;
  for (let i = 0; i < 60; i++) {
    const counts = { ...Object.fromEntries(ROLE_IDS.map((id) => [id, 0])), wolf: wolvesFor(n), seer: 1 };
    const wanted = Math.min(free - 1, Math.round(n * (0.25 + rng() * 0.3)));
    for (let left = [...pool], used = 0; left.length && used < wanted;) {
      const [id] = left.splice(Math.floor(rng() * left.length), 1), k = id === 'mason' ? 2 : 1;
      if (used + k <= wanted) { counts[id] = k; used += k; }
    }
    counts.villager = n - ROLE_IDS.reduce((sum, id) => sum + counts[id], 0);
    if (!best || Math.abs(powerOf(counts)) < Math.abs(powerOf(best))) best = counts;
    if (Math.abs(powerOf(counts)) <= 4) return counts;
  }
  return best;
}

// slot: when it may be drawn. secret: no public card. turn: needs a private turn for everybody.
// ok(ctx): ctx = { alive, wolves, others, dead }
export const EVENTS = {
  bloodmoon: { slot: 'night', secret: true, ok: (c) => c.others - c.wolves >= 4 },
  quiet: { slot: 'night', secret: true, ok: () => true },
  bite: { slot: 'night', secret: true, ok: (c) => c.wolves + 1 < c.others - 1 },
  scent: { slot: 'night', secret: true, ok: (c) => c.others >= 3 },
  lonewolf: { slot: 'night', secret: true, ok: (c) => c.wolves >= 2 },
  traitor: { slot: 'night', secret: true, ok: (c) => c.wolves + 1 < c.others - 2 },
  chain: { slot: 'day', ok: (c) => c.alive >= 5 },
  secret: { slot: 'day', ok: () => true },
  immunity: { slot: 'day', turn: true, ok: (c) => c.alive >= 5 },
  double: { slot: 'day', ok: (c) => c.alive >= 7 },
  truce: { slot: 'day', ok: (c) => c.alive >= 5 },
  witness: { slot: 'day', secret: true, ok: (c) => c.others >= 3 },
  lastchance: { slot: 'postvote', twist: true, ok: (c) => c.alive >= 6 },
  vengeance: { slot: 'postvote', twist: true, ok: (c) => c.alive >= 5 },
  reveal: { slot: 'dusk', ok: () => true },
  suspected: { slot: 'dawn', turn: true, ok: (c) => c.alive >= 5 },
};

export const EVENT_CHANCE = { night: 0.5, day: 0.5, postvote: 0.3, dusk: 0.25, dawn: 0.3 };

export const GIFTS = ['shield', 'extravote', 'clue', 'safenight'];

/** Den, at night: who is called and for how many seconds. A call lasts the same when nobody can answer it. */
export const TURNS = { cupid: 20, wolf: 25, guard: 15, witch: 20, seer: 20, medium: 15, village: 20 };
/** Night with open eyes: everybody answers at once, then once more if there is a witch, who must know the prey. */
export const OPEN_TURNS = { all: 45, again: 25 };
/** How a den spends the night: 'closed' eyes and one call after the other, or 'open' eyes and all together. */
export const NIGHTS = ['closed', 'open'];
/** What the others learn about a vote: who chose whom, only the totals, or only who leaves. */
export const BALLOTS = ['open', 'count', 'secret'];

export const TIMES = { night: 30, settle: 8, rest: 4, vote: 30, chain: 10, pick: 30, card: 20, discuss: 180, offline: 15 };
