// Static game data: roles, events, limits. No state and no text lives here.

export const ROLE_IDS = ['wolf', 'villager', 'seer', 'guard', 'medium', 'mayor', 'cupid'];

export const ROLES = {
  wolf: { team: 'wolves', required: true },
  villager: { team: 'village', required: true },
  seer: { team: 'village', required: true, max: 1 },
  guard: { team: 'village', required: true, max: 1 },
  medium: { team: 'village' },
  mayor: { team: 'village' },
  cupid: { team: 'village', neutral: true },
};

export const MIN_CLASSIC = 4;
export const MIN_TWISTED = 8;
export const MAX_PLAYERS = 24;
export const MAX_BOTS = 7;

export const minPlayers = (twisted) => (twisted ? MIN_TWISTED : MIN_CLASSIC);

export function limits(n) {
  return {
    wolfMin: Math.max(1, Math.floor(n / 8)),
    wolfMax: Math.max(1, Math.floor(n / 3)),
    neutralMax: Math.floor(n / 5),
  };
}

/** Automatic role proposal for n players. */
export function suggestRoles(n) {
  const { wolfMin, wolfMax } = limits(n);
  const counts = Object.fromEntries(ROLE_IDS.map((id) => [id, 0]));
  counts.wolf = Math.min(wolfMax, Math.max(wolfMin, Math.round(n / 4)));
  counts.seer = 1;
  counts.guard = 1;
  if (n >= 9) counts.medium = 1;
  if (n >= 10) counts.mayor = 1;
  if (n >= 11) counts.cupid = 1;
  counts.villager = n - ROLE_IDS.reduce((sum, id) => sum + counts[id], 0);
  return counts;
}

/** Returns a list of problem keys; empty means the setup is valid. */
export function roleProblems(counts, n) {
  const problems = [];
  const get = (id) => counts[id] ?? 0;
  const total = ROLE_IDS.reduce((sum, id) => sum + get(id), 0);
  if (ROLE_IDS.some((id) => !Number.isInteger(get(id)) || get(id) < 0)) return ['badCount'];
  if (total !== n) problems.push('total');
  const { wolfMin, wolfMax, neutralMax } = limits(n);
  if (get('wolf') < wolfMin || get('wolf') > wolfMax) problems.push('wolves');
  if (get('villager') < 1) problems.push('villager');
  if (get('seer') !== 1) problems.push('seer');
  if (get('guard') !== 1) problems.push('guard');
  if (get('cupid') > neutralMax) problems.push('neutral');
  return problems;
}

/** Highest count the plus button may reach for a role. */
export function maxFor(id, n) {
  if (id === 'wolf') return limits(n).wolfMax;
  if (id === 'cupid') return limits(n).neutralMax;
  return ROLES[id].max ?? n;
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
export const TURNS = { cupid: 20, wolf: 25, guard: 15, seer: 20, medium: 15, village: 20 };
/** What the others learn about a vote: who chose whom, only the totals, or only who leaves. */
export const BALLOTS = ['open', 'count', 'secret'];

export const TIMES = { night: 30, settle: 8, rest: 4, vote: 30, chain: 10, pick: 30, card: 20, discuss: 180, offline: 15 };
