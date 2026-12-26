// "One night" rules: roles, card limits, artifacts and ready-made matches. No state and no text lives here.
// Role ids start with "n" because some share a name, not a behaviour, with the classic roles.

// max: copies available. wolf: counts as a werewolf. box: 1 = first booklet, 2 = second.
export const NIGHT = {
  nWolf: { team: 'wolves', wolf: true, max: 3 },
  nAlpha: { team: 'wolves', wolf: true, max: 1 },
  nMystic: { team: 'wolves', wolf: true, max: 1 },
  nDream: { team: 'wolves', wolf: true, max: 1 },
  nMinion: { team: 'wolves', max: 1 },
  nVillager: { team: 'village', max: 5 },
  nSentinel: { team: 'village', max: 1 },
  nDoppel: { team: 'changing', max: 1 },
  nMason: { team: 'village', max: 2 },
  nSeer: { team: 'village', max: 1 },
  nApprentice: { team: 'village', max: 1 },
  nInvestigator: { team: 'village', max: 1 },
  nRobber: { team: 'village', max: 1 },
  nWitch: { team: 'village', max: 1 },
  nTrouble: { team: 'village', max: 1 },
  nIdiot: { team: 'village', max: 1 },
  nAura: { team: 'village', max: 1 },
  nDrunk: { team: 'village', max: 1 },
  nInsomniac: { team: 'village', max: 1 },
  nRevealer: { team: 'village', max: 1 },
  nCurator: { team: 'village', max: 1 },
  nHunter: { team: 'village', max: 1 },
  nBodyguard: { team: 'village', max: 1 },
  nPrince: { team: 'village', max: 1 },
  nTanner: { team: 'tanner', max: 1 },
};
export const NIGHT_IDS = Object.keys(NIGHT);
export const isWolf = (r) => !!NIGHT[r]?.wolf;

export const CENTER = 3;
export const NIGHT_MIN = 3;
export const NIGHT_MAX = 10;

// The first three replace the role of whoever holds them; the last two only change how to behave.
export const ARTIFACTS = { claw: 'nWolf', brand: 'nVillager', cudgel: 'nTanner', fog: null, silence: null, shame: null };

/** Who is called at night, in order. sec: how long everybody waits, whether or not somebody holds the card. */
export const CALLS = [
  { role: 'nSentinel', sec: 14 }, { role: 'nDoppel', sec: 28 }, { role: 'nWolf', sec: 14 }, { role: 'nAlpha', sec: 14 },
  { role: 'nMystic', sec: 14 }, { role: 'nMinion', sec: 9 }, { role: 'nMason', sec: 9 }, { role: 'nSeer', sec: 18 },
  { role: 'nApprentice', sec: 14 }, { role: 'nInvestigator', sec: 18 }, { role: 'nRobber', sec: 15 }, { role: 'nWitch', sec: 20 },
  { role: 'nTrouble', sec: 15 }, { role: 'nIdiot', sec: 12 }, { role: 'nAura', sec: 9, late: 9 }, { role: 'nDrunk', sec: 12 },
  { role: 'nInsomniac', sec: 9, late: 9 }, { role: 'nRevealer', sec: 14, late: 14 }, { role: 'nCurator', sec: 14, late: 14 },
];

const list = (text) => text.split(' ').filter(Boolean).map((x) => { const [, k, r] = x.match(/^(\d?)(\w+)$/); return ['n' + r, Number(k || 1)]; });
export function tally(...texts) {
  const c = {};
  for (const [r, n] of texts.flatMap(list)) c[r] = (c[r] ?? 0) + n;
  return c;
}
// from: smallest table. base: its cards. plus: what each larger table uses on top of the base.
const SCENARIOS = [
  { id: 'first', level: 1, from: 3, base: '2Wolf Seer Robber Trouble Villager', plus: ['Villager', '2Villager'] },
  { id: 'moon', level: 1, from: 3, base: '2Wolf Insomniac Robber Trouble Villager', plus: ['Villager', 'Villager Seer', '2Villager Seer'] },
  { id: 'lonely', level: 1, from: 3, base: 'Wolf Seer Robber Trouble 2Villager', plus: ['Villager'] },
  { id: 'dawn', level: 1, from: 3, base: 'Wolf Mystic Revealer Witch Apprentice Villager', plus: ['Sentinel', 'Sentinel Villager', 'Sentinel Villager Dream'] },
  { id: 'confusion', level: 2, from: 3, base: '2Wolf Drunk Robber Trouble Insomniac', plus: ['Villager', 'Villager Seer', '2Villager Seer', '3Villager Seer', '3Villager Seer Minion', '2Villager Seer Minion 2Mason'] },
  { id: 'payback', level: 2, from: 4, base: '2Wolf Hunter Seer Robber Drunk Insomniac', plus: ['Trouble', 'Trouble Villager', 'Trouble 2Villager'] },
  { id: 'secret', level: 2, from: 6, base: '2Wolf Minion Hunter Seer Robber Trouble 2Mason', plus: ['Villager'] },
  { id: 'despair', level: 2, from: 4, base: '2Wolf Tanner Seer Robber Drunk Insomniac', plus: ['Trouble', 'Trouble Villager', 'Trouble 2Mason', 'Trouble 2Mason Hunter', 'Trouble 2Mason Hunter Minion', 'Trouble 2Mason Hunter Minion Villager'] },
  { id: 'howl', level: 2, from: 5, base: 'Villager Mystic Alpha Sentinel Apprentice Revealer Witch Aura', plus: ['Bodyguard', 'Bodyguard Investigator', 'Bodyguard Investigator Curator', 'Bodyguard Investigator Curator Dream', 'Bodyguard Investigator Curator Dream Prince'] },
  { id: 'informed', level: 2, from: 5, base: 'Wolf Mystic Seer Apprentice Investigator Insomniac Witch Revealer', plus: ['Trouble', '2Mason', '2Mason Trouble', '2Mason Trouble Minion', '2Mason Trouble Minion Robber'] },
  { id: 'twilight', level: 3, from: 5, base: '2Wolf 2Mason Minion Robber Trouble Insomniac', plus: ['Drunk', 'Drunk Seer', 'Drunk Seer Villager', 'Drunk Seer 2Villager', 'Drunk Seer 2Villager Tanner'] },
  { id: 'revived', level: 3, from: 8, base: '2Wolf Doppel Minion Hunter Seer Robber Trouble Villager 2Mason', plus: ['Insomniac', 'Insomniac Drunk'] },
  { id: 'foe', level: 3, from: 3, base: 'Alpha Witch Idiot Apprentice Sentinel Bodyguard', plus: ['Revealer'] },
  { id: 'unstable', level: 3, from: 3, base: 'Alpha Witch Curator Investigator Revealer Idiot', plus: ['Aura', 'Aura Sentinel', 'Aura Sentinel Apprentice', 'Aura Sentinel Apprentice Mystic'] },
  { id: 'evil', level: 3, from: 3, base: 'Alpha Mystic Doppel Minion Robber Witch', plus: ['Insomniac', 'Insomniac Wolf', 'Insomniac Wolf Trouble', 'Insomniac Wolf Trouble Seer', 'Insomniac Wolf Trouble Seer Curator', 'Insomniac Wolf Trouble Seer Curator Investigator', 'Insomniac Wolf Trouble Seer Curator Investigator Apprentice'] },
  { id: 'trust', level: 3, from: 3, base: 'Alpha Dream Doppel Tanner Robber Witch', plus: ['Insomniac', 'Insomniac Wolf', 'Insomniac Wolf Trouble', 'Insomniac Wolf Trouble Seer'] },
];

export function nightPresets(n) {
  if (n < NIGHT_MIN || n > NIGHT_MAX) return [];
  const fixed = SCENARIOS.filter((s) => n >= s.from && n <= s.from + s.plus.length)
    .map((s) => ({ id: s.id, level: s.level, roles: tally(s.base, s.plus[n - s.from - 1] ?? '') }));
  return [...fixed, { id: 'anarchy', level: 3, draw: 'anarchy' }, { id: 'anarchy2', level: 3, draw: 'anarchy2' }];
}

const BOX1 = '3Villager 2Wolf Seer Robber Trouble Tanner Drunk Hunter 2Mason Insomniac Minion Doppel';
const BOX2 = 'Alpha Revealer Idiot 2Villager Investigator Witch Apprentice Curator Bodyguard Prince Mystic Dream Sentinel Wolf Aura';
const cardsOf = (counts) => Object.entries(counts).flatMap(([r, k]) => Array(k).fill(r));

/** Random decks: the players do not know what is in them. */
export function drawDeck(kind, n, shuffle) {
  if (kind === 'anarchy') {
    const rest = tally(BOX1);
    rest.nWolf -= 2; rest.nVillager -= 1;
    const pool = shuffle(cardsOf(rest)), deck = pool.splice(0, n);
    const alone = deck.filter((r) => r === 'nMason').length === 1;
    if (alone) deck[deck.indexOf('nMason')] = pool.find((r) => r !== 'nMason') ?? 'nVillager'; // masons only make sense as a pair
    return ['nWolf', 'nWolf', 'nVillager', ...deck];
  }
  const deck = [];
  for (const r of shuffle(cardsOf(tally(BOX2)))) {
    if (deck.length < n + CENTER && !(isWolf(r) && deck.filter(isWolf).length >= 3)) deck.push(r);
  }
  return deck;
}

/** Problem keys for a hand-made deck; empty means it is playable. */
export function nightProblems(counts, n) {
  const get = (r) => counts[r] ?? 0;
  if (NIGHT_IDS.some((r) => !Number.isInteger(get(r)) || get(r) < 0 || get(r) > NIGHT[r].max)) return ['badCount'];
  const out = [];
  if (NIGHT_IDS.reduce((a, r) => a + get(r), 0) !== n + CENTER) out.push('nightTotal');
  if (!NIGHT_IDS.some((r) => isWolf(r) && get(r))) out.push('nightWolf');
  return out;
}
/** The booklet recommends using both masons, but does not demand it. */
export const nightAdvice = (counts) => (counts.nMason === 1 ? [{ k: 'mason' }] : []);
