// The score: every sound of the game, and which music and sound belong to each moment.
// `audio.js` decides when to play; the instruments are in `band.js`, the musics in `themes.js`.
import { hz } from './band.js';
export { band, mixer } from './band.js';
export { THEMES } from './themes.js';

// ---------- sounds ----------
const notes = (list, type) => (b, at) => list.forEach(([from, to, d, l, v]) => b.tone(from, to, at + d, l, v * 1.6, type));
const bells = notes([[587, 587, 0, 0.6, 0.09], [440, 440, 0.22, 0.6, 0.09]]);
/** Each sound in its versions, heard in turn. */
export const EFFECTS = {
  // story
  night: [
    notes([[220, 440, 0, 0.9, 0.12], [440, 330, 0.8, 1.6, 0.12]]),
    (b, at) => { b.howl(at, 2.3, 0.08, 67); b.howl(at + 1.1, 2.1, 0.045, 71); b.wind(at, 3.2, 0.12); },
    (b, at) => { b.owl(at, 0.24); b.owl(at + 1.5, 0.1); b.crickets(at + 0.6, 0.04); b.wind(at, 3.4, 0.14); },
    (b, at) => { b.hum([50, 57], at, 3, 0.12); b.bell(62, at + 0.4, 0.09, 3); b.owl(at + 1.8, 0.14); },
    (b, at) => { b.noise(at, 0.5, 0.22, { from: 500, to: 800, q: 9, attack: 0.5 }); [0.6, 0.95].forEach((d) => b.wood(at + d, 0.3, 230)); b.dog(at + 1.6, 0.05); b.wind(at, 3.2, 0.1); },
  ],
  omen: [
    notes([[392, 392, 0, 0.7, 0.09], [370, 370, 0.16, 0.7, 0.09], [294, 294, 0.32, 0.7, 0.09]], 'triangle'),
    (b, at) => { b.bell(41, at, 0.22, 4); for (let i = 0; i < 6; i++) b.noise(at + 0.15 + i * 0.27 + Math.random() * 0.1, 0.9, 0.42 - i * 0.055, { from: 420 - i * 40, to: 110, q: 0.6, type: 'lowpass', attack: 0.06 }); },
    (b, at) => { b.strings([57, 60, 63, 66], at, 1.6, 0.05, 1500); b.drum(at + 1.5, 0.4, 70); },
  ],
  rooster: [
    (b, at) => { [[0, 0.16, 560, 640], [0.2, 0.16, 640, 700], [0.42, 0.24, 700, 900], [0.7, 0.75, 900, 560]].forEach(([d, l, f, to]) => { b.tone(f, to, at + d, l, 0.15, 'sawtooth', 0.15); b.tone(f * 2, to * 2, at + d, l, 0.12, 'triangle', 0.15); }); b.bird(at + 1.7, 0.03); },
    notes([[523, 523, 0, 0.9, 0.08], [659, 659, 0.18, 0.9, 0.08], [784, 784, 0.36, 0.9, 0.08]]),
    (b, at) => { [0, 0.8].forEach((d) => b.hen(at + d, 0.09)); [0.3, 0.7, 1.3].forEach((d) => b.bird(at + d, 0.04)); [67, 71, 74].forEach((n, i) => b.pluck(n, at + 1 + i * 0.16, 0.09, 1.2)); },
    (b, at) => [74, 71, 67, 62].forEach((n, i) => b.bell(n, at + i * 0.4, 0.1, 2)),
  ],
  toll: [
    (b, at) => [0, 1.7].forEach((d) => b.bell(50, at + d, 0.2, 3.6)),
    (b, at) => { b.bell(45, at, 0.2, 4); [69, 65, 62].forEach((n, i) => b.pluck(n, at + 0.7 + i * 0.35, 0.11, 1.8)); },
    (b, at) => { b.hum([45, 52, 57, 60], at, 3, 0.16); b.bell(45, at + 0.2, 0.15, 4); },
  ],
  birds: [
    (b, at) => { [0, 0.45, 0.8, 1.35].forEach((d) => b.bird(at + d, 0.05)); [72, 76, 79].forEach((n, i) => b.pluck(n, at + i * 0.16, 0.09, 1.2)); },
    (b, at) => [67, 72, 71, 67].forEach((n, i) => b.bell(n, at + i * 0.32, 0.09, 1.6)),
    (b, at) => { b.crowd(at, 2.4, 0.2); b.hooves(at + 0.2, 0.16); b.hen(at + 1.3, 0.05); b.coins(at + 1.9, 0.04); }, // the market opens
    (b, at) => { b.crowd(at, 2, 0.16); b.mugs(at + 0.1, 0.2); b.laugh(at + 0.6, 0.12); b.mugs(at + 1.3, 0.14); }, // the inn opens
    (b, at) => { b.anvil(at, 0.09); b.anvil(at + 0.45, 0.07); b.anvil(at + 0.9, 0.06); b.sheep(at + 1.3, 0.06); b.bird(at + 0.6, 0.04); },
  ],
  vote: [
    (b, at) => [0, 0.35].forEach((d) => { b.tone(120, 60, at + d, 0.3, 0.48, 'triangle'); b.wood(at + d + 0.05, 0.16, 380); }),
    (b, at) => [0, 0.28, 0.75].forEach((d) => { b.wood(at + d, 0.55, 380); b.drum(at + d, 0.25, 90); }),
    (b, at) => { for (let i = 0; i < 7; i++) b.bell(i % 2 ? 83 : 79, at + i * 0.13, 0.07, 0.6); b.crowd(at + 0.5, 1.2, 0.16); b.wood(at + 1.3, 0.5, 380); }, // the crier
  ],
  drums: [
    (b, at) => { for (let i = 0; i < 14; i++) { b.drum(at + i * 0.085, 0.05 + i * 0.013, 120); b.wood(at + i * 0.085, 0.05 + i * 0.015, 330); } b.drum(at + 1.25, 0.42, 80); },
    (b, at) => { [0, 0.4, 0.8].forEach((d) => b.drum(at + d, 0.35, 75)); b.horn(57, at + 0.8, 1.1, 0.12); b.horn(58, at + 0.8, 1.1, 0.07); },
    (b, at) => { [57, 58, 60, 61].forEach((n, i) => b.fiddle(n, at + i * 0.22, 0.2, 0.08)); b.fiddle(63, at + 0.88, 0.8, 0.1); b.drum(at + 0.88, 0.4, 80); },
  ],
  chain: [(b, at) => [0, 0.09, 0.21].forEach((d, i) => b.bell(88 + i * 3, at + d, 0.06, 0.5)), bells],
  door: [
    (b, at) => { b.noise(at, 0.55, 0.3, { from: 500, to: 900, q: 9, attack: 0.5 }); b.drum(at + 0.6, 0.45, 70); b.wood(at + 0.62, 0.5, 260); b.wood(at + 0.95, 0.25, 900); },
    (b, at) => { [0, 0.4, 0.8, 1.2].forEach((d, i) => { b.wood(at + d, 0.2 - i * 0.045, 190); b.noise(at + d, 0.12, 0.09 - i * 0.02, { from: 700, q: 0.7 }); }); b.bell(50, at + 1.6, 0.13, 2.8); },
    (b, at) => { b.hooves(at, 0.3); b.hooves(at + 0.75, 0.17); b.hooves(at + 1.5, 0.08); b.wind(at + 0.6, 2, 0.13); },
  ],
  relief: [(b, at) => [60, 65, 69].forEach((n, i) => b.pluck(n, at + i * 0.12, 0.12, 1.6)), (b, at) => { b.box(84, at, 0.09); b.box(79, at + 0.2, 0.09); b.box(76, at + 0.4, 0.09); }],
  fanfare: [
    (b, at) => { [[67, 0, 0.2], [72, 0.2, 0.2], [76, 0.4, 0.2], [79, 0.6, 0.45], [76, 1.05, 0.2], [79, 1.25, 1.1]].forEach(([n, d, l]) => { b.horn(n, at + d, l, 0.1); b.horn(n - 12, at + d, l, 0.07); }); b.drum(at, 0.25); b.drum(at + 1.25, 0.35); [0, 1, 2, 3].forEach((i) => b.bell(84 + i * 2, at + 1.3 + i * 0.12, 0.03, 1.5)); },
    notes([[294, 294, 0, 1.2, 0.08], [370, 370, 0.2, 1.2, 0.08], [440, 440, 0.4, 1.2, 0.08], [587, 587, 0.6, 1.2, 0.08]]),
    (b, at) => { b.crowd(at, 2.6, 0.26); [0, 0.5, 1.3].forEach((d) => b.mugs(at + d, 0.2)); b.laugh(at + 0.8, 0.12); [[74, 0], [78, 0.2], [81, 0.4], [86, 0.6]].forEach(([n, d]) => b.fiddle(n, at + d, n === 86 ? 1.2 : 0.18, 0.09)); },
  ],
  pack: [
    (b, at) => { [[0, 67], [0.5, 71], [0.9, 62], [1.4, 74]].forEach(([d, n]) => b.howl(at + d, 2.4, 0.055, n)); b.drum(at, 0.35, 65); },
    (b, at) => { b.growl(at, 1.4, 0.22); b.howl(at + 1, 2.6, 0.075, 69); [0, 0.5, 1].forEach((d) => b.drum(at + d, 0.35, 70)); },
    (b, at) => { [0, 0.18, 0.36, 0.72, 0.9].forEach((d) => b.drum(at + d, 0.32, 78)); [64, 65, 68, 71].forEach((n, i) => b.reed(n, at + i * 0.18, i === 3 ? 0.8 : 0.16, 0.09)); b.howl(at + 0.9, 2.4, 0.07, 71); },
  ],
  gossip: [
    (b, at) => { b.crowd(at, 1.2, 0.26); b.wood(at, 0.2, 300); },
    (b, at) => { b.crowd(at + 0.1, 1, 0.22); [62, 61].forEach((n, i) => b.reed(n, at + i * 0.2, 0.18, 0.06)); },
    (b, at) => { b.whisper(at, 1.1, 0.16); b.wood(at + 0.1, 0.16, 520); },
  ],
  // One for each kind of call in the night. Every device plays the same version, so it tells nothing.
  hunt: [(b, at) => { b.growl(at, 1.1, 0.24); b.drum(at + 0.1, 0.25, 75); }, bells, (b, at) => b.howl(at, 1.7, 0.07, 69)],
  watch: [bells, (b, at) => [0, 0.3].forEach((d) => { b.bell(70, at + d, 0.09, 0.7); b.noise(at + d, 0.08, 0.16, { from: 2600, q: 0.8, attack: 0.05 }); }), (b, at) => { b.horn(57, at, 0.35, 0.12); b.horn(64, at + 0.35, 0.8, 0.12); }],
  stars: [(b, at) => [72, 76, 79, 83, 86, 91].forEach((n, i) => b.box(n + 12, at + i * 0.09, 0.075, 1.4)), bells, (b, at) => { b.bell(84, at, 0.08, 2); b.bell(91, at + 0.3, 0.06, 2); }],
  spirits: [bells, (b, at) => { b.ghost(76, 69, at, 1.7, 0.08); b.noise(at, 1.5, 0.16, { from: 2200, to: 900, q: 3, attack: 0.4 }); }],
  love: [(b, at) => [53, 60, 65, 69, 72, 77, 81, 84].forEach((n, i) => b.pluck(n, at + i * 0.07, 0.1, 1.6)), bells],
  lullaby: [(b, at) => { b.owl(at, 0.22); b.crickets(at + 0.7, 0.04); }, bells, (b, at) => [79, 76, 74, 72].forEach((n, i) => b.box(n, at + i * 0.22, 0.1, 1.4))],
  brew: [(b, at) => { b.bubbles(at, 1.6, 0.13); b.laugh(at + 0.8, 0.09); }, bells, (b, at) => { b.mugs(at, 0.2); b.bubbles(at + 0.3, 1.3, 0.12); b.reed(51, at + 0.5, 0.5, 0.07); }],
  drunk: [(b, at) => { b.mugs(at, 0.26); b.tone(400, 900, at + 0.5, 0.13, 0.15, 'triangle', 0.2); b.mugs(at + 0.9, 0.16); }, bells],
  guild: [(b, at) => [0, 0.4, 0.8].forEach((d, i) => b.anvil(at + d, 0.12 - i * 0.02)), bells],
  tricks: [(b, at) => { [60, 63, 66].forEach((n, i) => b.pluck(n, at + i * 0.14, 0.24, 0.35)); b.tone(hz(66), hz(78), at + 0.46, 0.3, 0.17, 'triangle', 0.3); }, bells, (b, at) => { [0, 0.18, 0.36].forEach((d) => b.wood(at + d, 0.4, 700)); b.pluck(66, at + 0.55, 0.24, 0.6); }],
  // table
  turn: [bells, (b, at) => [74, 69].forEach((n, i) => b.bell(n, at + i * 0.22, 0.09, 0.9))],
  tick: [notes([[880, 880, 0, 0.08, 0.06]], 'square'), (b, at) => b.wood(at, 0.16, 1100)],
  flip: [(b, at) => { b.noise(at, 0.14, 0.2, { from: 1400, to: 4200, q: 0.8, attack: 0.5 }); b.wood(at + 0.13, 0.09, 500); }],
  tap: [(b, at) => b.wood(at, 0.07, 640)],
  knock: [(b, at) => { [0, 0.16].forEach((d) => b.wood(at + d, 0.4, 300)); [76, 81].forEach((n, i) => b.pluck(n, at + 0.36 + i * 0.12, 0.11, 0.8)); }],
  leave: [(b, at) => [72, 65].forEach((n, i) => b.pluck(n, at + i * 0.16, 0.09, 0.8))],
  ballot: [(b, at) => { b.noise(at, 0.1, 0.22, { from: 3200, to: 1500, q: 0.8, attack: 0.3 }); b.wood(at + 0.1, 0.24, 420); }],
};

// ---------- which one, and when ----------
/** The themes of each moment. They take turns: another one every time the moment comes back, or when it lasts long. */
export const MUSIC = {
  menu: ['calm', 'hearth', 'tavern'], lobby: ['tavern', 'hearth', 'dice', 'inn'], deal: ['deal', 'dice'],
  night: ['night', 'moon', 'embers', 'lullaby'], lullaby: ['lullaby', 'moon', 'embers'],
  hunt: ['hunt', 'prowl'], watch: ['watch', 'rampart'], stars: ['stars', 'crystal'], spirits: ['spirits', 'seance'],
  love: ['love', 'serenade'], brew: ['cauldron', 'tricks'], tricks: ['tricks', 'sneak'], drunk: ['tipsy', 'sneak'], guild: ['guild', 'watch'],
  dawn: ['dawn', 'lark'], mourn: ['mourn', 'requiem'], omen: ['omen', 'tense'],
  day: ['market', 'day', 'inn', 'square', 'lane', 'suspicion', 'fair', 'minstrel', 'murmur', 'harvest'],
  vote: ['tense', 'verdict'], duel: ['duel', 'blades'], dusk: ['vespers', 'calm'],
  feast: ['feast', 'carol'], pack: ['pack', 'moonfeast'], joker: ['fool', 'tricks'], nobody: ['requiem', 'mourn'],
};
/** The music of a role: it joins the long moments when everybody knows that the role was dealt, alive or not. */
export const ROLE_MUSIC = {
  day: { hunter: 'chase', mayor: 'council', prince: 'court', mason: 'guild', tanner: 'fool', minion: 'whispers', apprentice: 'pupil', cupid: 'serenade', drunk: 'tipsy', robber: 'sneak' },
  night: { wolf: 'prowl', guard: 'rampart', witch: 'cauldron', seer: 'crystal', medium: 'seance' },
};
const plain = (role) => role.replace(/^n([A-Z])/, (_, x) => x.toLowerCase()); // nHunter, of the one-night game, sounds like hunter
/** The n-th theme of a moment. `cast`: the roles everybody knows were dealt. Every second one is about one of them. */
export function themeOf(moment, n, cast = null) {
  const list = MUSIC[moment], known = (cast ?? []).map(plain), own = Object.entries(ROLE_MUSIC[moment] ?? {}).filter(([r]) => known.includes(r)).map(([, x]) => x);
  if (!own.length) return list[n % list.length];
  return n % 2 ? own[(n >> 1) % own.length] : list[(n >> 1) % list.length];
}
/** The roles everybody knows were dealt, or null when the draw is a secret. */
export const castOf = (v) => v?.cast ?? (v?.counts ? Object.keys(v.counts).filter((r) => v.counts[r]) : null);
/** The mood of each call of the night: name of its music and of its sound. */
export const MOODS = {
  wolf: 'hunt', guard: 'watch', witch: 'brew', seer: 'stars', medium: 'spirits', cupid: 'love', village: 'lullaby',
  nWolf: 'hunt', nAlpha: 'hunt', nMystic: 'hunt', nMinion: 'hunt', nSentinel: 'watch', nMason: 'guild',
  nSeer: 'stars', nApprentice: 'stars', nInvestigator: 'stars', nAura: 'stars', nRevealer: 'stars',
  nDoppel: 'tricks', nRobber: 'tricks', nTrouble: 'tricks', nIdiot: 'tricks', nDrunk: 'drunk', nCurator: 'tricks',
  nWitch: 'brew', nInsomniac: 'lullaby',
};
const lost = (v) => !!v.outs?.length;
const mainVote = (v) => !v.vote?.kind || v.vote.kind === 'main'; // a one-night game has a single vote

/** The moment of the game, from what everybody can see: never from anything private. `step`: the role a narrator calls. */
export function momentOf(v, step = null) {
  if (!v) return 'menu';
  if (v.card) return 'omen';
  switch (v.phase) {
    case 'lobby': case 'deal': return v.phase;
    case 'first': return 'love';
    case 'night': return MOODS[step ?? v.night?.call ?? v.night?.role] ?? 'night';
    case 'dawn': return lost(v) ? 'mourn' : 'dawn';
    case 'dusk': return lost(v) ? 'mourn' : 'dusk';
    case 'vote': return mainVote(v) ? 'vote' : 'duel';
    case 'chain': case 'lastpick': case 'vengeance': return 'duel';
    case 'end': return { village: 'feast', both: 'feast', wolves: 'pack', tanner: 'joker' }[v.winner] ?? 'nobody';
    default: return 'day';
  }
}
/** The sound that opens this moment, or undefined. */
export function soundFor(v) {
  if (v.card) return 'omen';
  switch (v.phase) {
    case 'night': case 'first': return 'night';
    case 'dawn': return lost(v) ? 'toll' : 'rooster';
    case 'day': return 'birds';
    case 'vote': return mainVote(v) ? 'vote' : 'drums';
    case 'chain': case 'lastpick': case 'vengeance': return 'drums';
    case 'dusk': return lost(v) ? 'door' : 'relief';
    case 'end': return { village: 'fanfare', both: 'fanfare', wolves: 'pack', tanner: 'tricks' }[v.winner] ?? 'toll';
    default: return undefined;
  }
}
