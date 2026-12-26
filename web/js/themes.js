// Every music of the game, original. `score.js` says which one belongs to which moment.
import { hz, maybe, sing, some, turn } from './band.js';

const TAVERN = ['74:2 76:1', '77:1 76:1 72:1', '76:1 74:1 72:1', '74:1 69:2', '72:1 71:1 69:1', '74:1 77:1 81:1', '81:2 79:1', '79:1 76:1 72:1', '77:1 76:1 74:1', '74:3'];
const TAVERN_CHORDS = [[50, 62, 65], [53, 65, 69], [48, 64, 67], [50, 62, 65], [45, 60, 64], [50, 62, 65], [53, 65, 69], [48, 64, 67], [46, 62, 65], [50, 62, 65]];
const LULLABY = ['79:2 76:1', '74:1 76:1 79:1', '81:2 79:1', '76:3', '77:2 74:1', '71:1 74:1 77:1', '76:1 74:1 71:1', '72:3'];
const LULLABY_CHORDS = [[48, 60, 64], [48, 60, 64], [53, 60, 65], [45, 60, 64], [50, 62, 65], [43, 59, 65], [43, 59, 62], [48, 60, 64]];
const FEAST = ['79:1 83:1 86:1 83:1 79:1 83:1', '84:1 83:1 81:1 79:2 74:1', '76:1 79:1 84:1 83:1 79:1 76:1', '78:1 81:1 86:1 84:1 81:1 78:1', '79:1 83:1 86:1 83:1 79:1 83:1', '88:2 86:1 84:1 83:1 81:1', '84:1 81:1 78:1 81:1 78:1 74:1', '79:3 79:1 74:1 71:1'];
const FEAST_CHORDS = [[43, 59, 62], [43, 59, 62], [48, 60, 64], [50, 57, 66], [43, 59, 62], [48, 60, 64], [50, 57, 66], [43, 59, 62]];

/** A second voice: the note of the chord that lies a third or more below n. */
const under = (chord, n) => Math.max(...chord.flatMap((c) => [0, 12, 24].map((o) => c + o)).filter((x) => x < n - 2));

/** level: measured, so that all sound equally loud. bar: seconds for one bar. play(b, i, at): writes bar number i starting at that time. */
export const THEMES = {
  // menus: a harp by the fire
  calm: { level: 1.1, bar: 4.8, play(b, i, at) {
    const c = turn([[45, 52, 60, 64], [41, 53, 57, 60], [48, 55, 60, 64], [43, 50, 59, 62]], i);
    b.pad(c.slice(0, 2), at, 5.4, 0.06);
    [0, 2, 3, 1].forEach((k, j) => b.pluck(c[k] + 12, at + j * 1.2, 0.07, 2.4));
    if (i % 8 > 3) sing(turn(['76:2 72:2', '69:1 72:3', '67:2 76:2', '74:4'], i), 1.2, at, (n, t, l) => b.flute(n, t, l, 0.022));
  } },
  // the den fills up: a waltz at the inn
  tavern: { level: 0.9, bar: 1.26, play(b, i, at) {
    const c = turn(TAVERN_CHORDS, i), beat = 0.42;
    b.pluck(c[0], at, 0.11, 1.1);
    for (const k of [1, 2]) { b.pluck(c[1], at + k * beat, 0.045, 0.4); b.pluck(c[2], at + k * beat, 0.045, 0.4); b.shaker(at + k * beat, 0.015); }
    if (i % 20 > 9) sing(turn(TAVERN, i), beat, at, (n, t, l) => b.flute(n, t, l * 0.92, 0.05));
    else if (i % 2) b.pluck(c[2] + 12, at + beat, 0.035, 0.9);
  } },
  // cards on the table: everybody hides something
  deal: { level: 1.4, bar: 2.4, play(b, i, at) {
    const line = turn(['64:1 -:1 63:1 64:1 69:2 -:2', '65:1 -:1 64:1 65:1 71:2 -:2', '64:1 -:1 60:1 64:1 57:2 -:2', '59:1 60:1 59:1 56:1 52:2 -:2'], i);
    sing(line, 0.3, at, (n, t) => b.pluck(n, t, 0.09, 0.45));
    b.pluck(turn([45, 41, 45, 40], i), at, 0.12, 1.6);
    b.pad([turn([57, 53, 57, 56], i)], at, 2.6, 0.035);
    [2, 5, 6].forEach((k) => b.shaker(at + k * 0.3, 0.02));
  } },
  // the village at night
  night: { level: 1.15, bar: 6, play(b, i, at) {
    const c = turn([[33, 45, 52, 60], [41, 45, 53, 60], [38, 45, 50, 57], [40, 47, 52, 56]], i);
    b.pad(c, at, 6.8, 0.06);
    for (let k = 0; k < 2; k++) b.pluck(some(c.slice(1)) + 24, at + 0.6 + Math.random() * 4.8, 0.045, 3);
    b.crickets(at + 1 + Math.random() * 3, 0.008);
    if (maybe(0.3)) b.wind(at, 5.5, 0.05);
    if (maybe(0.18)) b.howl(at + 2, 2.4, 0.018); else if (maybe(0.2)) b.owl(at + 3, 0.035);
  } },
  // wolves awake
  hunt: { level: 1.1, bar: 2.4, play(b, i, at) {
    [0, 0.3, 1.2, 1.5, 2.1].forEach((d, k) => b.drum(at + d, k % 2 ? 0.13 : 0.24, 80));
    b.strings(turn([[38, 45], [38, 45], [39, 46], [36, 43]], i), at, 2.6, 0.022, 600);
    sing(turn(['50:1 50:1 53:1 50:1 51:1 50:1 48:1 50:1', '50:1 50:1 53:1 50:1 56:1 55:1 53:1 51:1'], i), 0.3, at, (n, t) => b.pluck(n, t, 0.075, 0.35));
    if (i % 4 === 3) b.horn(turn([62, 63], i >> 2), at + 0.6, 1.6, 0.035);
    if (i % 4 === 1 && maybe(0.6)) b.growl(at + 0.4, 1.3, 0.05);
  } },
  // the guard on his round
  watch: { level: 0.9, bar: 2.6, play(b, i, at) {
    const beat = 0.65, c = turn([[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]], i);
    [0, 1, 2, 3].forEach((k) => b.drum(at + k * beat, k % 2 ? 0.09 : 0.16, 110));
    [2.5, 2.75, 3.5].forEach((k) => b.noise(at + k * beat, 0.09, 0.03, { from: 1900, q: 0.7, attack: 0.05 }));
    b.pad(c.slice(1), at, 2.9, 0.025);
    b.pluck(c[0], at, 0.1, 2);
    sing(turn(['69:2 64:1 69:1', '72:3 69:1', '67:2 64:1 67:1', '71:2 74:2'], i), beat, at, (n, t, l) => b.horn(n - 12, t, l * 0.9, 0.05));
  } },
  // the seer looks up
  stars: { level: 1.1, bar: 3.6, play(b, i, at) {
    const c = turn([[60, 64, 67, 71, 74, 78], [57, 64, 67, 71, 72, 76], [53, 60, 64, 67, 71, 76], [55, 62, 66, 69, 74, 78]], i);
    b.pad([c[0] - 12, c[1], c[2]], at, 4.2, 0.03);
    for (let k = 0; k < 8; k++) b.box(c[(k * 2 + i) % 6] + 12, at + k * 0.45, 0.035, 1.8);
    if (i % 2) b.bell(some(c.slice(3)) + 12, at + 1.8, 0.022, 3);
  } },
  // the medium calls
  spirits: { level: 0.8, bar: 5, play(b, i, at) {
    b.pad(turn([[45, 52, 56], [44, 51, 56], [41, 48, 56], [40, 47, 56]], i), at, 5.8, 0.045);
    const [from, to] = turn([[69, 76], [75, 72], [68, 77], [76, 64]], i);
    b.ghost(from, to, at + 0.6, 3.8, 0.05);
    b.wind(at + 1, 4, 0.09);
    if (maybe(0.6)) b.bell(turn([80, 81, 77, 76], i), at + 3.4, 0.014, 3);
  } },
  // Cupid
  love: { level: 0.95, bar: 3.2, play(b, i, at) {
    const c = turn([[41, 60, 65, 69, 72], [38, 57, 62, 65, 69], [43, 58, 62, 65, 70], [48, 58, 64, 67, 72]], i);
    b.pluck(c[0], at, 0.09, 3);
    [1, 2, 3, 4, 3, 2, 3, 2].forEach((k, j) => b.pluck(c[k], at + j * 0.4, 0.045, 1.8));
    if (i % 8 > 1) sing(turn(['81:3 79:1', '77:2 76:1 77:1', '79:3 74:1', '76:4'], i), 0.8, at, (n, t, l) => b.flute(n, t, l * 0.95, 0.032));
  } },
  // the village sleeps: a music box
  lullaby: { level: 0.95, bar: 2.1, play(b, i, at) {
    const c = turn(LULLABY_CHORDS, i);
    sing(turn(LULLABY, i), 0.7, at, (n, t) => b.box(n, t, 0.075, 1.9));
    b.box(c[0] + 12, at, 0.05, 2);
    [1, 2].forEach((k) => b.box(c[k], at + k * 0.7, 0.035, 1.2));
    if (i % 8 === 7) b.owl(at + 0.9, 0.03);
    if (i % 4 === 2) b.crickets(at, 0.006);
  } },
  // whoever swaps the cards: on tiptoe
  tricks: { level: 1.6, bar: 2, play(b, i, at) {
    sing(turn(['48:1 55:1 51:1 55:1', '48:1 55:1 54:1 53:1', '44:1 51:1 48:1 51:1', '43:1 50:1 47:1 50:1'], i), 0.5, at, (n, t) => b.pluck(n, t, 0.1, 0.4));
    sing(turn(['-:1 72:.5 71:.5 72:1 -:1', '75:.5 74:.5 72:1 -:1 66:1', '-:1 72:.5 71:.5 72:.5 75:1.5', '74:.5 71:.5 67:1 -:2'], i), 0.5, at, (n, t) => b.pluck(n, t + 0.04, 0.07, 0.3));
    [1, 3].forEach((k) => b.wood(at + k * 0.5, 0.045, 700));
    if (i % 4 === 3) b.tone(hz(60), hz(72), at + 1.4, 0.35, 0.04, 'triangle', 0.3);
  } },
  // a surprise event
  omen: { level: 1.05, bar: 3, play(b, i, at) {
    b.strings(turn([[45, 51, 57], [44, 50, 56]], i), at, 3.2, 0.018, 900);
    for (let k = 0; k < 12; k++) b.pluck(turn([69, 70], k), at + k * 0.25, 0.02 + (k % 6) * 0.006, 0.3);
    b.drum(at, 0.26, 70);
    if (i % 2 === 0) b.bell(45, at, 0.09, 4);
  } },
  // everybody woke up
  dawn: { level: 0.8, bar: 3.6, play(b, i, at) {
    const c = turn([[48, 60, 64, 67], [53, 60, 65, 69], [45, 60, 64, 69], [43, 59, 62, 67]], i);
    b.pad(c.slice(0, 3), at, 4.2, 0.045);
    [0, 1, 2, 3].forEach((k) => b.pluck(c[k] + 12, at + k * 0.45, 0.05, 2.2));
    sing(turn(['67:1 72:1 76:2', '77:2 76:1 72:1', '76:1 74:1 72:2', '74:4'], i), 0.9, at, (n, t, l) => b.flute(n + (i % 8 > 3 ? 12 : 0), t, l * 0.95, 0.034));
    b.bird(at + 0.5 + Math.random() * 2.6, 0.012);
  } },
  // somebody did not
  mourn: { level: 0.9, bar: 4.4, play(b, i, at) {
    const c = turn([[38, 57, 62, 65], [46, 58, 62, 65], [43, 58, 62, 67], [45, 57, 61, 64]], i);
    b.strings(c, at, 4.8, 0.016, 1300);
    sing(turn(['77:2 76:1 74:1', '74:3 70:1', '70:1 74:1 79:2', '76:3 73:1'], i), 1.1, at, (n, t, l) => b.flute(n, t, l, 0.03));
    if (i % 2 === 0) b.bell(50, at, 0.055, 4.5);
  } },
  // the discussion
  day: { level: 1.25, bar: 2.7, play(b, i, at) {
    const c = turn([[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [45, 52, 57, 61]], i);
    b.pluck(c[0] - 12, at, 0.12, 2.4);
    [1, 2, 3, 2, 1, 2].forEach((k, j) => b.pluck(c[k] + (j === 2 && maybe(0.3) ? 12 : 0), at + j * 0.45, 0.055, 0.9));
    if (i % 8 > 3) sing(turn(['74:3 77:3', '76:2 74:1 72:3', '70:3 74:3', '73:2 76:1 73:3'], i), 0.45, at, (n, t, l) => b.flute(n, t, l * 0.9, 0.025));
    if (maybe(0.25)) b.bird(at + Math.random() * 2, 0.008);
  } },
  // everybody in the square
  square: { level: 1.15, bar: 2.4, play(b, i, at) {
    const c = turn([[43, 58, 62, 67], [41, 57, 60, 65], [39, 55, 58, 63], [38, 57, 60, 66]], i), step = 0.3;
    b.pluck(c[0], at, 0.12, 1.4); b.pluck(c[0] + 7, at + 4 * step, 0.08, 1);
    [2, 3, 6, 7].forEach((k) => b.pluck(c[1 + (k % 3)], at + k * step, 0.045, 0.45));
    [0, 3, 6].forEach((k) => b.wood(at + k * step, 0.03, 520));
    if (i % 8 > 1) sing(turn(['-:1 74:1 72:1 70:1 74:2 67:2', '-:1 72:1 70:1 69:1 72:4', '-:1 70:1 69:1 67:1 70:2 75:2', '74:3 72:1 69:4'], i), step, at, (n, t, l) => b.flute(n, t, l * 0.85, 0.036));
  } },
  // nobody trusts anybody
  suspicion: { level: 1.5, bar: 2.4, play(b, i, at) {
    sing(turn(['45:1 48:1 51:1 52:1', '45:1 43:1 42:1 41:1', '38:1 41:1 44:1 45:1', '40:1 44:1 47:1 50:1'], i), 0.6, at, (n, t) => b.pluck(n, t, 0.12, 0.7));
    const c = turn([[60, 64, 67], [57, 60, 63], [57, 60, 65], [56, 59, 62]], i);
    [1.5, 3.5].forEach((k) => c.forEach((n) => b.pluck(n, at + k * 0.6, 0.032, 0.35)));
    [0, 1, 1.66, 2, 3, 3.66].forEach((k) => b.shaker(at + k * 0.6, k % 1 ? 0.012 : 0.022));
    if (i % 4 === 1) sing('-:1 75:.66 74:.34 72:.66 69:1.34', 0.6, at, (n, t, l) => b.horn(n, t, l, 0.03));
    if (i % 4 === 3) sing('-:1 71:.66 74:.34 76:2', 0.6, at, (n, t, l) => b.horn(n, t, l, 0.03));
  } },
  // the vote: a heartbeat
  tense: { level: 1.15, bar: 2, play(b, i, at) {
    const c = turn([[40, 41], [40, 41], [40, 43], [40, 39]], i);
    [0, 0.32].forEach((d) => { b.tone(75, 42, at + d, 0.3, 0.3, 'sine', 0.05); b.wood(at + d, 0.03, 150); });
    b.pad([c[0] - 12, c[0]], at, 2.3, 0.05);
    b.pluck(c[0] + 24, at + 1, 0.06, 0.7); b.pluck(c[1] + 24, at + 1.5, 0.06, 0.7);
    if (i % 4 > 1) b.strings([64 + (i % 4)], at, 2.1, 0.016, 1600);
  } },
  // two names left, or a last word
  duel: { level: 0.95, bar: 1.6, play(b, i, at) {
    [0, 0.6, 0.8, 1.4].forEach((d, k) => b.drum(at + d, k % 2 ? 0.14 : 0.24, 90));
    const n = turn([52, 52, 53, 51, 52, 52, 55, 54], i);
    for (let k = 0; k < 8; k++) b.pluck(k % 4 === 3 ? n + 13 : n + 12, at + k * 0.2, k % 4 ? 0.045 : 0.07, 0.25);
    b.strings([n - 12, n - 5], at, 1.7, 0.02, 800);
    if (i % 4 === 3) b.horn(n + 12, at + 0.4, 1.1, 0.04);
  } },
  // the village wins: a jig
  feast: { level: 0.9, bar: 1.2, play(b, i, at) {
    const c = turn(FEAST_CHORDS, i), eighth = 0.2;
    sing(turn(FEAST, i), eighth, at, (n, t, l) => (i % 16 > 7 ? b.flute(n, t, l * 0.9, 0.055) : b.pluck(n, t, 0.08, 0.5)));
    b.pluck(c[0], at, 0.12, 0.6); b.pluck(c[0] + 7, at + 0.6, 0.09, 0.6);
    [2, 5].forEach((k) => { b.pluck(c[1], at + k * eighth, 0.045, 0.3); b.pluck(c[2], at + k * eighth, 0.045, 0.3); });
    b.drum(at, 0.12, 100); b.drum(at + 0.6, 0.08, 100);
    [1, 2, 4, 5].forEach((k) => b.shaker(at + k * eighth, 0.018));
  } },
  // the wolves win: the wood celebrates
  pack: { level: 0.8, bar: 2.8, play(b, i, at) {
    [0, 0.7, 1.05, 1.4, 2.1, 2.45].forEach((d, k) => b.drum(at + d, k % 3 ? 0.13 : 0.26, 75));
    const c = turn([[38, 50, 53, 57], [34, 46, 53, 58], [41, 48, 53, 57], [36, 48, 52, 55]], i);
    b.strings(c, at, 3, 0.02, 1000);
    sing(turn(['62:1.5 65:.5 69:2', '70:2 69:1 65:1', '69:1.5 67:.5 65:2', '64:2 60:2'], i), 0.7, at, (n, t, l) => b.horn(n, t, l * 0.95, 0.045));
    if (i % 4 === 3) b.howl(at + 0.4, 2.3, 0.03, 69);
  } },

  // ----- the day: market, inn, village -----
  // market day: hurdy-gurdy, pipe and tambourine among the stalls
  market: { level: 0.95, bar: 1.6, play(b, i, at) {
    const e = 0.2, k = i % 24, line = ((k >> 3) % 2) * 4 + (k % 4), c = [[43, 59, 62], [41, 57, 60], [43, 59, 62], [41, 57, 60], [43, 59, 62], [43, 59, 62], [41, 57, 60], [43, 59, 62]][line];
    b.drone([43, 50], at, 1.6, 0.02);
    b.crowd(at, 1.6, 0.05);
    [2, 6].forEach((x) => b.strum(c.slice(1), at + x * e, 0.04, 0.4));
    [0, 3, 4, 6].forEach((x) => b.tambourine(at + x * e, x ? 0.016 : 0.03));
    b.drum(at, 0.1, 110);
    if (k < 16) sing(['79:1 81:1 83:1 79:1 81:2 74:2', '77:1 76:1 74:1 76:1 77:2 72:2', '79:1 81:1 83:1 84:1 86:2 83:2', '81:1 79:1 77:1 81:1 79:4', '86:2 84:1 83:1 84:2 83:2', '83:2 81:1 79:1 81:2 79:2', '77:1 76:1 77:1 79:1 81:1 83:1 84:1 81:1', '83:1 81:1 77:1 81:1 79:4'][line], e, at, (n, t, l) => (k % 8 > 3 ? b.fiddle(n, t, l * 0.92, 0.03) : b.flute(n, t, l * 0.9, 0.05)));
    else if (k === 17) b.coins(at + 0.3, 0.02); else if (k === 19) b.hen(at + 0.2, 0.02); else if (k === 21) b.hooves(at, 0.06); else if (k === 22) [0, 0.2, 0.4].forEach((d) => b.bell(86, at + d, 0.02, 0.5));
  } },
  // the inn at noon: a fiddle, mugs and somebody who laughs
  inn: { level: 1.1, bar: 2.52, play(b, i, at) {
    const e = 0.21, D = [50, 57, 62, 65], C = [48, 55, 60, 64], F = [53, 57, 60, 65], two = turn([[D, D], [C, C], [D, F], [C, D], [F, C], [D, C], [F, C], [D, D]], i % 12);
    b.crowd(at, 2.52, 0.055);
    two.forEach((c, h) => { const t = at + h * 6 * e; b.pluck(c[0], t, 0.1, 0.9); b.strum(c.slice(1), t + 2 * e, 0.035, 0.35); b.strum(c.slice(1), t + 5 * e, 0.035, 0.35); b.wood(t + 3 * e, 0.04, 230); });
    if (i % 12 < 8) sing(['74:2 77:1 81:2 79:1 77:2 76:1 74:3', '72:2 76:1 79:2 77:1 76:2 74:1 72:3', '74:2 77:1 81:2 82:1 81:2 79:1 77:3', '76:2 77:1 76:2 72:1 74:6', '81:3 84:2 81:1 79:2 77:1 79:3', '77:3 81:2 77:1 76:2 74:1 76:3', '81:3 84:2 81:1 79:2 77:1 76:2 72:1', '74:2 76:1 77:2 76:1 74:6'][i % 12], e, at, (n, t, l) => b.fiddle(n, t, l * 0.9, 0.034));
    else b.fire(at, 2.5, 0.02);
    if (maybe(0.4)) b.mugs(at + Math.random() * 2, 0.07);
    if (i % 12 > 7 && maybe(0.4)) b.laugh(at + Math.random() * 1.5, 0.025);
  } },
  // a lane of the village: a shepherd's pipe, sheep, hens and the smith far away
  lane: { level: 1.05, bar: 3.6, play(b, i, at) {
    const h = 1.8, F = [41, 57, 60, 65], G = [43, 58, 62, 65], C = [48, 58, 60, 64], B = [46, 58, 62, 65], D = [50, 57, 62, 65];
    turn([[F, F], [B, C], [F, F], [C, F], [F, C], [F, C], [D, C], [C, F], [F, F], [G, C]], i).forEach((c, x) => { b.pluck(c[0], at + x * h, 0.09, 2); b.pluck(c[1], at + x * h + 0.6, 0.045, 1.2); b.pluck(c[2 + (x % 2)], at + x * h + 1.2, 0.045, 1.2); });
    if (i % 10 < 8) sing(['81:2 79:1 77:2 72:1', '74:2 77:1 79:3', '81:2 82:1 84:2 81:1', '79:2 76:1 77:3', '84:2 81:1 82:2 79:1', '81:2 77:1 79:3', '74:1 76:1 77:1 79:2 76:1', '79:1 77:1 76:1 77:3'][i % 10], 0.6, at, (n, t, l) => b.flute(n, t, l * 0.94, 0.038));
    b.bird(at + Math.random() * 3, 0.008);
    if (i % 5 === 1) [0, 0.35, 0.9].forEach((d) => b.bell(some([79, 81, 84]), at + 1 + d, 0.009, 0.7));
    if (i % 5 === 2) b.sheep(at + 2, 0.014); if (i % 5 === 4) b.hen(at + 1.4, 0.014);
    if (i % 4 === 3) [0, 0.7, 1.4].forEach((d) => b.anvil(at + 1 + d, 0.007));
  } },
  // the fair: shawm and drums, everybody dances
  fair: { level: 0.65, bar: 2.04, play(b, i, at) {
    const e = 0.17, k = i % 20;
    b.drone([45, 52], at, 2.04, 0.02);
    [0, 3, 5, 6, 9, 11].forEach((x, j) => b.drum(at + x * e, j % 3 ? 0.09 : 0.18, 120));
    [2, 3, 8, 9, 10].forEach((x) => b.tambourine(at + x * e, 0.022));
    if (k % 10 < 8) sing(['81:1 83:1 84:1 83:2 81:1 79:2 76:1 79:3', '81:1 83:1 84:1 86:2 84:1 83:3 81:3', '88:2 86:1 84:2 83:1 84:1 83:1 81:1 79:3', '81:1 79:1 76:1 79:2 78:1 81:6', '88:3 88:2 86:1 84:2 86:1 88:3', '86:3 86:2 84:1 83:2 84:1 86:3', '84:2 83:1 81:2 79:1 78:2 79:1 81:3', '83:1 81:1 79:1 76:2 79:1 81:6'][k % 10], e, at, (n, t, l) => (k < 10 ? b.reed(n - 12, t, l * 0.85, 0.028) : b.flute(n, t, l * 0.85, 0.05)));
    else { b.crowd(at, 2, 0.07); [0, 6].forEach((x) => b.noise(at + x * e, 0.08, 0.09, { from: 1500, q: 0.8, attack: 0.05 })); }
  } },
  // a minstrel in the corner, and some who listen
  minstrel: { level: 0.8, bar: 2.4, play(b, i, at) {
    const q = 0.6, D = [50, 57, 62, 65], F = [53, 57, 60, 65], G = [43, 58, 62, 67], A = [45, 57, 61, 64], B = [46, 58, 62, 65];
    turn([[D, D], [F, D], [G, B], [A, A], [D, A], [D, F], [G, A], [D, D]], i % 12).forEach((c, h) => { b.pluck(c[0], at + h * 2 * q, 0.09, 2); [1, 2, 3].forEach((x) => b.pluck(c[x], at + (h * 2 + x * 0.5) * q, 0.035, 1)); });
    if (i % 12 < 8) sing(['69:1 74:1 76:.5 77:.5 76:1', '77:1.5 72:.5 69:2', '70:1 74:1 77:.5 76:.5 74:1', '73:1 76:1 69:2', '81:1.5 77:.5 79:1 76:1', '77:1 74:1 72:2', '74:1 70:1 69:.5 67:.5 69:1', '74:4'][i % 12], q, at, (n, t, l) => { b.pluck(n, t, 0.1, 0.5 + l); if (l > 0.8 && maybe(0.4)) { b.pluck(n + 2, t + l / 2, 0.05, 0.2); b.pluck(n, t + l / 2 + 0.09, 0.06, 0.6); } });
    else b.hum([D[2], D[3]], at, 2.5, 0.03);
    b.crowd(at, 2.4, 0.022);
    if (i % 12 === 11) b.coins(at + 1.2, 0.014);
  } },
  // a round dance after the harvest: the pipe asks, the people answer
  harvest: { level: 0.75, bar: 1.44, play(b, i, at) {
    const q = 0.36, C = [48, 60, 64, 67], F = [53, 60, 65, 69], G = [43, 59, 62, 67], D = [50, 62, 65, 69];
    const [c, d] = turn([[C, C], [F, C], [C, C], [C, G], [C, F], [D, G], [C, G], [C, C]], i), k = i % 16;
    b.pluck(c[0], at, 0.11, 0.7); b.pluck(d[0], at + 2 * q, 0.09, 0.7);
    b.strum(c.slice(1), at + q, 0.035, 0.3); b.strum(d.slice(1), at + 3 * q, 0.035, 0.3);
    [0, 1.5, 2, 3].forEach((x) => b.drum(at + x * q, x ? 0.07 : 0.15, 130));
    sing(['72:1 74:1 76:1 72:1', '77:1 76:.5 74:.5 76:2', '79:1 77:1 76:1 74:1', '72:1 76:1 74:2', '79:1 79:1 81:1 79:1', '77:1 76:1 74:2', '76:1 72:1 74:1 71:1', '72:4'][k % 8], q, at, (n, t, l) => (k < 8 ? b.flute(n, t, l * 0.9, 0.05) : b.hum([n - 12, n], t, l * 0.98, 0.05)));
    if (k > 7) [1, 3].forEach((x) => b.noise(at + x * q, 0.07, 0.07, { from: 1500, q: 0.8, attack: 0.05 }));
  } },
  // the day turns sour: people talk behind their hands
  murmur: { level: 1.2, bar: 4, play(b, i, at) {
    const e = 0.5, G = [43, 58, 62], D = [50, 57, 60], C = [48, 60, 63], [c, d] = turn([[G, G], [D, D], [C, C], [D, G]], i);
    b.crowd(at, 4, 0.04);
    b.whisper(at + 2 + Math.random(), 0.9, 0.018);
    b.pluck(c[0], at, 0.12, 1.6); b.pluck(d[0], at + 4 * e, 0.1, 1.6);
    [1, 3].forEach((x) => b.strum(c.slice(1), at + x * e, 0.03, 0.3)); [5, 7].forEach((x) => b.strum(d.slice(1), at + x * e, 0.03, 0.3));
    sing(turn(['55:1.5 58:.5 62:1 61:1 -:2 58:2', '54:1.5 57:.5 60:1 58:1 -:2 57:2', '55:1.5 60:.5 63:1 62:1 -:2 67:2', '66:1 62:1 60:1 57:1 55:4'], i), e, at, (n, t, l) => b.fiddle(n, t, l * 0.94, 0.035));
  } },

  // ----- the den -----
  // people hum by the fire
  hearth: { level: 1.35, bar: 3, play(b, i, at) {
    const G = [43, 59, 62, 67], D = [50, 57, 62, 66], C = [48, 60, 64, 67], A = [45, 60, 64, 69];
    turn([[G, D], [G, D], [G, G], [D, G], [C, G], [A, D], [G, C], [D, G]], i).forEach((c, h) => { b.pluck(c[0], at + h * 1.5, 0.1, 1.6); b.strum(c.slice(1), at + h * 1.5 + 0.5, 0.032, 0.7); b.strum(c.slice(1), at + h * 1.5 + 1, 0.032, 0.7); });
    if (i % 16 > 3) sing(turn(['74:2 71:1 72:2 69:1', '71:2 67:1 69:3', '74:2 76:1 74:2 71:1', '69:2 66:1 67:3', '76:2 79:1 74:2 71:1', '72:2 71:1 69:3', '71:1 72:1 74:1 76:2 72:1', '71:1 69:1 66:1 67:3'], i), 0.5, at, (n, t, l) => (i % 16 > 7 ? b.hum([n - 12, n], t, l, 0.045) : b.flute(n, t, l * 0.94, 0.036)));
    b.fire(at, 3, 0.03);
  } },
  // a game of dice while waiting
  dice: { level: 1.2, bar: 1.76, play(b, i, at) {
    const q = 0.44, A = [45, 57, 60, 64], E = [40, 56, 59, 64], D = [50, 57, 62, 65], C = [48, 60, 64, 67], G = [43, 59, 62, 67];
    turn([[A, E], [A, E], [A, D], [E, A], [C, G], [C, G], [A, D], [E, A]], i).forEach((c, h) => { b.pluck(c[0], at + h * 2 * q, 0.1, 0.7); b.strum(c.slice(1), at + (h * 2 + 1) * q, 0.035, 0.25); b.strum(c.slice(1), at + (h * 2 + 1.5) * q, 0.022, 0.2); });
    sing(turn(['69:.5 72:.5 76:1 74:.5 72:.5 71:1', '72:.5 71:.5 69:1 68:1 64:1', '69:.5 72:.5 76:1 77:.5 76:.5 74:1', '71:.5 74:.5 71:.5 68:.5 69:2', '76:1 76:.5 77:.5 79:1 74:1', '76:.5 74:.5 72:1 74:1 71:1', '72:1 74:.5 76:.5 77:1 74:1', '76:.5 74:.5 71:.5 68:.5 69:2'], i), q, at, (n, t, l) => (i % 16 > 7 ? b.quill(n, t, 0.045, 0.3 + l * 0.5) : b.pluck(n, t, 0.085, 0.45)));
    if (i % 4 === 3) b.dice(at + 1.2, 0.06);
  } },

  // ----- the night -----
  // a slow viol under the moon
  moon: { level: 1.3, bar: 4.4, play(b, i, at) {
    const c = turn([[40, 55, 59, 64], [43, 55, 59, 62], [48, 55, 60, 64], [47, 57, 59, 63], [45, 57, 60, 64], [40, 55, 59, 64], [47, 57, 63, 66], [40, 55, 59, 64]], i % 10);
    [0, 1, 2, 3, 2, 1].forEach((x, j) => b.pluck(c[x], at + j * 0.733, 0.05, 2.4));
    if (i % 10 < 8) sing(['64:2 67:1 66:1', '71:3 69:1', '67:2 64:1 62:1', '63:4', '72:2 71:1 69:1', '71:2 67:2', '69:1.5 67:.5 66:1 63:1', '64:4'][i % 10], 1.1, at, (n, t, l) => b.fiddle(n, t, l * 0.97, 0.028));
    b.crickets(at + 1 + Math.random() * 2, 0.006);
    if (maybe(0.2)) b.owl(at + 2.5, 0.025);
  } },
  // the last embers in the houses
  embers: { level: 1.2, bar: 4.8, play(b, i, at) {
    const c = turn([[38, 50, 57, 62], [43, 50, 58, 62], [36, 48, 55, 60], [38, 50, 57, 62], [41, 53, 57, 60], [36, 48, 55, 60], [34, 46, 53, 58], [38, 50, 57, 62]], i);
    b.pad(c.slice(1), at, 5.4, 0.035);
    b.pluck(c[0] + 12, at, 0.06, 3); b.pluck(c[3] + 12, at + 2.4, 0.035, 2.5);
    b.fire(at, 4.8, 0.03);
    if (i % 2 === 0 || i % 8 > 4) sing(['62:3 65:1', '67:2 65:1 62:1', '64:4', '62:4', '69:2 67:1 65:1', '67:4', '65:1 62:1 58:2', '62:4'][i % 8], 1.2, at, (n, t, l) => b.flute(n, t, l * 0.95, 0.036));
    if (maybe(0.25)) b.wind(at, 4.5, 0.04);
  } },
  // the wolves come closer, five steps at a time
  prowl: { level: 0.85, bar: 2.1, play(b, i, at) {
    const q = 0.42;
    sing(turn(['38:1 45:1 44:1 38:1 41:1', '38:1 45:1 46:1 44:1 41:1', '38:1 45:1 44:1 38:1 41:1', '39:1 46:1 45:1 42:1 39:1'], i), q, at, (n, t) => { b.pluck(n, t, 0.13, 0.5); b.pluck(n + 12, t, 0.05, 0.3); });
    b.drum(at, 0.22, 70); b.drum(at + 3 * q, 0.14, 70); b.drum(at + 3.5 * q, 0.08, 70);
    b.strings(turn([[50, 56], [50, 56], [50, 57], [51, 57]], i), at, 2.2, 0.018, 700);
    if (i % 4 === 2) sing('62:1 65:1 68:2 67:1', q, at, (n, t, l) => b.reed(n, t, l * 0.9, 0.022));
    if (i % 8 === 5) b.howl(at + 0.2, 2, 0.022, 66); if (i % 8 === 1) b.growl(at + 0.5, 1.2, 0.05);
    if (i % 2) b.noise(at + 1, 0.7, 0.03, { from: 700, to: 400, q: 1.2, attack: 0.5 });
  } },
  // up on the wall, all is well
  rampart: { level: 1.05, bar: 3.2, play(b, i, at) {
    const q = 0.8, C = [48, 55, 60, 63], B = [46, 58, 62, 65], A = [44, 56, 60, 63], G = [43, 55, 59, 62];
    turn([[C, C], [B, G], [A, A], [G, C]], i).forEach((c, h) => { b.strings(c.slice(1), at + h * 1.6, 1.8, 0.014, 900); b.pluck(c[0], at + h * 1.6, 0.1, 1.6); });
    [0, 1, 2, 3].forEach((x) => { b.wood(at + x * q, 0.05, 180); b.noise(at + x * q + 0.02, 0.1, 0.03, { from: 500, q: 0.8, attack: 0.1 }); });
    if (i % 8 > 1) sing(turn(['60:1.5 63:.5 67:2', '65:1 62:1 59:2', '60:1.5 63:.5 68:1 63:1', '62:1 59:1 60:2'], i), q, at, (n, t, l) => b.horn(n, t, l * 0.92, 0.045));
    if (i % 8 === 0) [0, 0.8].forEach((d) => b.bell(72, at + 0.8 + d, 0.03, 2.4));
  } },
  // inside the crystal ball
  crystal: { level: 1.05, bar: 4, play(b, i, at) {
    const c = turn([[52, 59, 64, 68, 71], [54, 61, 64, 70, 73], [49, 56, 64, 68, 71], [52, 59, 66, 68, 71]], i);
    b.pad(c.slice(0, 3), at, 4.6, 0.03);
    for (let k = 0; k < 10; k++) b.pluck(c[k < 5 ? k : 9 - k] + 12, at + k * 0.11, 0.022, 1.6);
    sing(turn(['83:2 87:1 88:3 -:2', '85:2 88:1 82:3 -:2', '80:2 83:1 88:3 87:2', '83:5 80:3'], i), 0.5, at, (n, t) => { b.box(n, t, 0.06, 2); b.box(n, t + 0.25, 0.015, 1.4); });
    if (i % 4 === 3) b.noise(at + 2, 1.8, 0.02, { from: 3000, to: 7000, q: 3, attack: 0.5 });
  } },
  // a table that knocks
  seance: { level: 1.05, bar: 5, play(b, i, at) {
    b.hum(turn([[50, 57, 62], [51, 58, 63], [50, 57, 62], [48, 55, 60]], i), at, 5.2, 0.05);
    const [x, y] = turn([[74, 77], [79, 75], [77, 74], [72, 70]], i);
    b.ghost(x, y, at + 1.2, 3.2, 0.028);
    if (i % 2) [0, 0.35, 0.7].slice(0, 1 + (i % 3)).forEach((d) => b.wood(at + 3.6 + d, 0.12, 170));
    if (i % 4 === 2) b.whisper(at + 1.5, 1.4, 0.02);
    b.wind(at, 4.8, 0.05);
  } },
  // the witch cooks: a bassoon waltz around the cauldron
  cauldron: { level: 0.8, bar: 2.28, play(b, i, at) {
    const e = 0.38, G = [43, 58, 62], C = [48, 60, 63], D = [50, 60, 66], [c, d] = turn([[G, G], [C, D], [G, G], [C, D], [G, G], [C, D], [G, C], [D, G]], i);
    [c, d].forEach((x, h) => { b.pluck(x[0], at + h * 3 * e, 0.11, 0.6); [1, 2].forEach((k) => b.strum(x.slice(1), at + (h * 3 + k) * e, 0.032, 0.2)); });
    sing(turn(['55:1 58:1 62:1 61:2 58:1', '60:1 63:1 60:1 62:2 57:1', '55:1 58:1 62:1 67:2 66:1', '63:1 60:1 57:1 54:2 50:1', '67:2 66:1 67:1 62:1 58:1', '63:2 60:1 60:1 57:1 54:1', '55:1 58:1 62:1 60:1 61:1 63:1', '66:1 62:1 57:1 55:3'], i), e, at, (n, t, l) => b.reed(n, t, l * 0.75, 0.035));
    b.bubbles(at, 2.28, 0.022);
    if (i % 8 === 7) b.laugh(at + 1.3, 0.03);
  } },
  // under a balcony
  serenade: { level: 1.4, bar: 3.6, play(b, i, at) {
    const e = 0.3, A = [45, 57, 61, 64], D = [50, 57, 62, 66], B = [47, 59, 62, 66], E = [40, 56, 59, 62], F = [42, 57, 61, 66];
    turn([[A, A], [D, B], [A, F], [E, A]], i).forEach((c, h) => [0, 1, 2, 3, 2, 1].forEach((x, j) => b.pluck(c[x], at + (h * 6 + j) * e, j ? 0.04 : 0.08, 1.2)));
    if (i % 12 > 1) sing(turn(['73:3 76:2 74:1 73:3 69:3', '74:3 78:2 76:1 74:3 71:3', '73:2 74:1 76:3 81:3 78:3', '76:2 74:1 71:2 68:1 69:6'], i), e, at, (n, t, l) => (i % 12 > 7 ? b.flute(n, t, l * 0.95, 0.034) : b.fiddle(n, t, l * 0.95, 0.026)));
  } },
  // somebody goes through the pockets
  sneak: { level: 1.45, bar: 2.4, play(b, i, at) {
    const e = 0.3;
    b.pluck(turn([36, 43, 44, 43], i) + 12, at, 0.1, 0.5); b.pluck(turn([43, 38, 39, 36], i) + 12, at + 4 * e, 0.1, 0.5);
    sing(turn(['60:1 -:1 63:1 60:1 -:1 66:1 67:2', '62:1 -:1 65:1 62:1 -:1 58:1 59:2', '60:1 -:1 63:1 68:1 -:1 70:1 68:2', '67:1 66:1 65:1 63:1 62:1 59:1 60:2'], i), e, at, (n, t) => { b.pluck(n, t, 0.085, 0.28); if (i % 8 > 3) b.reed(n - 12, t, 0.13, 0.025); });
    for (let k = 0; k < 8; k++) b.shaker(at + k * e, k % 2 ? 0.02 : 0.01);
    if (i % 4 === 1) b.coins(at + 1.5, 0.014);
    if (i % 8 === 7) b.noise(at + 1.6, 0.6, 0.05, { from: 500, to: 850, q: 9, attack: 0.5 });
  } },
  // one mug too many
  tipsy: { level: 1.35, bar: 2.76, play(b, i, at) {
    const q = 0.46, C = [48, 60, 64], G = [43, 59, 65], F = [41, 57, 60];
    turn([[C, C], [G, G], [F, F], [G, C]], i).forEach((c, h) => { const t = at + h * 3 * q; b.reed(c[0], t, 0.3, 0.04); [1, 2.14].forEach((x) => b.strum(c.slice(1), t + x * q, 0.035, 0.3)); });
    sing(turn(['67:2 72:1 71:1 72:1 76:1', '74:2 71:1 67:3', '68:1 69:2 77:2 72:1', '71:1 74:1 71:1 72:3'], i), q, at, (n, t, l) => { const late = Math.random() * 0.05; b.fiddle(n, t + late, l * 0.8, 0.026); b.fiddle(n + 0.18, t + late, l * 0.8, 0.018); });
    if (i % 4 === 1) b.tone(420, 900, at + 2.1, 0.12, 0.05, 'triangle', 0.2);
    if (i % 4 === 3) b.mugs(at + 1.4, 0.07);
  } },

  // ----- the roles in play -----
  // the masons build and sing
  guild: { level: 0.8, bar: 2, play(b, i, at) {
    const D = [50, 57, 62, 66], C = [48, 55, 60, 64], G = [43, 55, 59, 62], [c, d] = turn([[D, D], [D, D], [C, C], [D, D], [D, C], [G, D], [G, D], [D, D]], i % 12);
    b.pluck(c[0], at, 0.1, 1); b.pluck(d[0], at + 1, 0.1, 1);
    b.strum(c.slice(1), at + 0.5, 0.03, 0.4); b.strum(d.slice(1), at + 1.5, 0.03, 0.4);
    [0.5, 1.5].forEach((x) => b.anvil(at + x, 0.03)); b.drum(at, 0.16, 85); b.drum(at + 1, 0.12, 85);
    if (i % 12 < 8) sing(['62:1 62:1 69:1 66:1', '66:1 67:1 69:2', '72:1 71:1 72:1 67:1', '69:1 66:1 62:2', '74:1 74:1 72:1 67:1', '71:1 67:1 69:2', '67:1 71:1 66:1 69:1', '62:4'][i % 12], 0.5, at, (n, t, l) => b.hum([n - 12, n], t, l * 0.96, 0.055));
  } },
  // the hunter rides out: horns, hooves and hounds
  chase: { level: 1.2, bar: 2.16, play(b, i, at) {
    const e = 0.18, F = [53, 57, 60, 65], C = [48, 55, 60, 64], [c, d] = turn([[F, F], [F, F], [C, C], [C, F]], i);
    [c, d].forEach((x, h) => { b.pluck(x[0], at + h * 6 * e, 0.1, 0.6); [2, 5].forEach((k) => b.strum(x.slice(2), at + (h * 6 + k) * e, 0.032, 0.2)); });
    [0, 2, 3, 5, 6, 8, 9, 11].forEach((k) => b.wood(at + k * e, k % 3 ? 0.035 : 0.06, k % 3 ? 250 : 300));
    if (i % 12 < 8) sing(turn(['65:2 65:1 69:2 69:1 72:3 72:3', '69:2 72:1 77:3 72:2 69:1 65:3', '67:2 67:1 72:2 72:1 76:3 72:3', '76:2 72:1 67:2 70:1 69:6'], i), e, at, (n, t, l) => { b.horn(n, t, l * 0.85, 0.04); if (i % 12 > 3) b.horn(under(t < at + 6 * e - 0.01 ? c : d, n), t, l * 0.85, 0.02); });
    else if (i % 2) b.dog(at + 0.5 + Math.random(), 0.04);
  } },
  // the mayor has something to say
  council: { level: 0.75, bar: 2.2, play(b, i, at) {
    const q = 0.55, B = [46, 58, 62, 65], F = [41, 57, 60, 65], E = [51, 58, 63, 67], C = [48, 60, 63, 67];
    const [c, d] = turn([[B, B], [F, B], [C, E], [F, F], [B, B], [E, E], [B, F], [B, B]], i);
    [c, d].forEach((x, h) => { b.reed(x[0], at + h * 2 * q, 0.35, 0.03); b.strings(x.slice(1), at + h * 2 * q, 1.2, 0.012, 1200); });
    [0, 1, 2, 3, 3.5].forEach((x) => b.drum(at + x * q, x % 2 ? 0.08 : 0.16, 100)); [1.5, 1.75, 3.75].forEach((x) => b.noise(at + x * q, 0.08, 0.03, { from: 1900, q: 0.7, attack: 0.05 }));
    sing(turn(['70:1.5 72:.5 74:1 70:1', '77:1.5 72:.5 74:2', '75:1 72:1 70:1 67:1', '72:3 65:1', '74:1.5 72:.5 70:1 74:1', '79:1.5 77:.5 75:2', '74:1 70:1 72:1 69:1', '70:4'], i), q, at, (n, t, l) => b.horn(n, t, l * 0.9, 0.045));
  } },
  // the prince dances at court
  court: { level: 1.2, bar: 2.16, play(b, i, at) {
    const q = 0.36, C = [48, 60, 64, 67], G = [43, 59, 62, 67], A = [45, 57, 60, 64], E = [40, 56, 59, 64], F = [41, 57, 60, 65];
    turn([[C, C], [G, C], [G, C], [E, A], [A, F], [C, F], [C, G], [G, C]], i).forEach((c, h) => { b.quill(c[0], at + h * 3 * q, 0.05, 1); [1, 2].forEach((x) => c.slice(1).forEach((n, k) => b.quill(n, at + (h * 3 + x) * q + k * 0.012, 0.014, 0.4))); });
    sing(turn(['76:1 76:1 77:1 79:1.5 77:.5 76:1', '74:1 74:1 71:1 72:3', '71:1 72:1 74:1 76:1.5 74:.5 72:1', '71:1 69:1 68:1 69:3', '72:1 74:1 76:1 77:1.5 76:.5 74:1', '76:1 77:1 79:1 81:3', '79:1 77:1 76:1 74:1.5 72:.5 71:1', '74:1 72:1 71:1 72:3'], i), q, at, (n, t, l) => { b.quill(n, t, 0.04, 0.3 + l); if (i % 16 > 7) b.flute(n, t, l * 0.92, 0.026); });
    if (i % 2) b.bell(91, at + 3 * q, 0.008, 1);
  } },
  // the tanner limps about, seven steps to the bar
  fool: { level: 1.05, bar: 1.54, play(b, i, at) {
    const e = 0.22, c = turn([[50, 62, 65], [43, 58, 62], [45, 57, 61], [50, 62, 65]], i);
    b.pluck(c[0], at, 0.12, 0.5); b.pluck(c[0] + 7, at + 3 * e, 0.09, 0.4); [2, 5].forEach((x) => b.strum(c.slice(1), at + x * e, 0.032, 0.2));
    b.wood(at + 3 * e, 0.05, 420); b.wood(at + 6 * e, 0.03, 640);
    if (i % 12 < 8) sing(turn(['74:1 77:1 76:1 74:2 69:2', '70:1 74:1 73:1 70:2 67:2', '69:1 73:1 76:1 79:2 76:2', '77:1 76:1 73:1 74:4'], i), e, at, (n, t, l) => (i % 12 > 3 ? b.reed(n - 12, t, l * 0.75, 0.035) : b.fiddle(n, t, l * 0.8, 0.03)));
    if (i % 12 === 9) b.tone(hz(62), hz(55), at + 0.2, 0.9, 0.04, 'triangle', 0.2);
  } },
  // the minion smiles and says nothing
  whispers: { level: 1, bar: 3, play(b, i, at) {
    b.strings(turn([[40, 52], [41, 53], [40, 52], [38, 50]], i), at, 3.2, 0.02, 800);
    [0, 1.5, 2.5].forEach((x) => b.pluck(turn([52, 53, 52, 50], i), at + x, 0.08, 0.6));
    if (i % 2 === 0) b.whisper(at + 0.8, 1.4, 0.028);
    sing(turn(['64:2 65:1 64:1 62:1 59:1', '60:3 57:3', '64:2 65:1 68:2 65:1', '62:3 -:3'], i), 0.5, at, (n, t, l) => b.reed(n, t, l * 0.9, 0.02));
    if (i % 4 === 3) b.bell(76, at + 1.5, 0.014, 2.5);
  } },
  // the apprentice practises, and gets one note wrong
  pupil: { level: 0.85, bar: 2.88, play(b, i, at) {
    const e = 0.36, C = [48, 60, 64, 67], D = [50, 62, 65, 69], G = [43, 59, 62, 65], [c, d] = turn([[C, C], [D, D], [C, C], [G, C]], i);
    b.box(c[0] + 12, at, 0.05, 2); b.box(d[0] + 12, at + 4 * e, 0.05, 2); [2, 3].forEach((x) => { b.box(c[x], at + (x - 1) * e * 1.5, 0.025, 1); b.box(d[x], at + 4 * e + (x - 1) * e * 1.5, 0.025, 1); });
    sing(turn(['72:1 74:1 76:1 77:1 79:2 76:2', '74:1 76:1 77:1 79:1 81:2 77:2', i % 8 === 2 ? '79:1 77:1 76:1 74:1 73:1 -:1 72:2' : '79:1 77:1 76:1 74:1 72:2 76:2', '74:1 71:1 74:1 77:1 76:4'], i), e, at, (n, t) => b.box(n, t, 0.08, 1.5));
    if (i % 4 === 3) b.bell(88, at + 1.6, 0.012, 2);
  } },

  // ----- the other moments -----
  // a lark over the fields
  lark: { level: 0.95, bar: 3, play(b, i, at) {
    const G = [43, 59, 62, 67], D = [50, 57, 62, 66], C = [48, 60, 64, 67], E = [52, 59, 64, 67], [c, d] = turn([[G, G], [D, D], [C, G], [D, D], [E, C], [D, G], [C, D], [G, G]], i);
    [c, d].forEach((x, h) => [0, 1, 2, 3].forEach((k) => b.pluck(x[k], at + h * 1.5 + k * 0.375, k ? 0.045 : 0.08, 1.4)));
    sing(turn(['74:1 79:1 78:.5 79:.5 83:1', '81:2 78:1 74:1', '76:1 79:1 83:1 79:1', '81:3 -:1', '83:1 84:.5 83:.5 79:1 76:1', '78:1 81:1 79:2', '76:1 79:1 78:1 81:1', '79:4'], i), 0.75, at, (n, t, l) => b.flute(n, t, l * 0.94, 0.038));
    b.bird(at + Math.random(), 0.012); b.bird(at + 1.5 + Math.random(), 0.008);
    if (i % 8 === 7) b.hen(at + 1.5, 0.012);
  } },
  // people sing for whoever is gone
  requiem: { level: 1, bar: 4.8, play(b, i, at) {
    b.hum(turn([[57, 60, 64], [53, 57, 60], [50, 57, 62], [52, 56, 59]], i), at, 5, 0.05);
    if (i % 8 > 1) sing(turn(['76:2 74:1 72:1', '72:1 71:1 69:2', '74:2 72:1 69:1', '71:3 68:1'], i), 1.2, at, (n, t, l) => b.fiddle(n, t, l * 0.97, 0.022));
    if (i % 2 === 0) b.bell(45, at, 0.06, 4.5);
  } },
  // the village judges: a field drum and a clock
  verdict: { level: 1, bar: 2.4, play(b, i, at) {
    const q = 0.6;
    [0, 1, 2, 3].forEach((x) => b.wood(at + x * q, x % 2 ? 0.04 : 0.07, x % 2 ? 900 : 1100));
    b.drum(at, 0.24, 80); [2, 2.5, 3, 3.25, 3.5, 3.75].forEach((x, k) => b.noise(at + x * q, 0.09, 0.03 + k * 0.006, { from: 1900, q: 0.7, attack: 0.05 }));
    b.strings(turn([[45, 52, 57], [41, 53, 57], [45, 52, 60], [40, 52, 56]], i), at, 2.5, 0.018, 900);
    if (i % 8 > 1) sing(turn(['57:3 59:1', '57:3 53:1', '60:3 59:1', '56:4'], i), q, at, (n, t, l) => b.horn(n, t, l * 0.94, 0.04));
  } },
  // two against each other
  blades: { level: 0.7, bar: 1.2, play(b, i, at) {
    const e = 0.15, r = turn([52, 52, 53, 52, 52, 55, 53, 52], i);
    [0, 3, 6].forEach((x) => b.drum(at + x * e, x ? 0.14 : 0.24, 95));
    for (let k = 0; k < 8; k++) b.pluck(r + [0, 7, 12, 0, 7, 12, 0, 12][k], at + k * e, [0, 3, 6].includes(k) ? 0.09 : 0.045, 0.22);
    if (i % 16 > 3) sing(turn(['76:3 77:3 76:2', '71:3 74:3 71:2', '72:3 77:3 72:2', '71:6 -:2', '76:3 79:3 76:2', '74:3 79:3 74:2', '77:3 72:3 69:2', '76:6 -:2'], i), e, at, (n, t, l) => b.fiddle(n, t, l * 0.9, 0.032));
    if (i % 4 === 3) b.noise(at + 0.9, 0.35, 0.03, { from: 3200, to: 6500, q: 5, attack: 0.05 });
  } },
  // evening bells
  vespers: { level: 1.1, bar: 4, play(b, i, at) {
    const F = [53, 57, 60, 65], B = [46, 58, 62, 65], C = [48, 55, 60, 64];
    turn([[F, F], [C, F], [B, C], [C, F]], i).forEach((c, h) => { b.hum(c.slice(1), at + h * 2, 2.2, 0.035); b.pluck(c[0], at + h * 2, 0.07, 2.2); });
    sing(turn(['69:2 72:1 69:1', '67:2 65:2', '70:1 74:1 72:1 67:1', '67:2 65:2'], i), 1, at, (n, t) => b.bell(n + 12, t, 0.025, 2.2));
    if (maybe(0.4)) b.crickets(at + 2, 0.005);
  } },
  // the village sings in the square
  carol: { level: 0.9, bar: 2.4, play(b, i, at) {
    const q = 0.4, D = [50, 62, 66, 69], G = [43, 59, 62, 67], A = [45, 57, 61, 64], E = [52, 59, 64, 67];
    const [c, d] = turn([[D, D], [A, D], [G, E], [A, A], [D, D], [G, G], [D, A], [D, D]], i);
    [c, d].forEach((x, h) => { b.pluck(x[0], at + h * 3 * q, 0.1, 1); [1, 2].forEach((k) => b.strum(x.slice(1), at + (h * 3 + k) * q, 0.032, 0.4)); b.drum(at + h * 3 * q, h ? 0.08 : 0.14, 110); });
    sing(turn(['74:2 76:1 78:2 74:1', '81:2 79:1 78:3', '79:2 78:1 76:2 74:1', '76:3 73:3', '78:2 79:1 81:2 78:1', '83:2 81:1 79:3', '78:1 79:1 78:1 76:2 73:1', '74:6'], i), q, at, (n, t, l) => (i % 16 > 7 ? b.hum([n - 12, under(t < at + 3 * q - 0.01 ? c : d, n), n], t, l * 0.97, 0.05) : b.fiddle(n, t, l * 0.92, 0.036)));
    [1, 2, 4, 5].forEach((x) => b.tambourine(at + x * q, 0.014));
    if (i % 8 === 7) [0, 0.4, 0.8].forEach((x, k) => b.bell(86 - k * 5, at + 1 + x, 0.03, 1.6));
  } },
  // the pack dances around the fire
  moonfeast: { level: 0.6, bar: 1.44, play(b, i, at) {
    const e = 0.18;
    b.drone([40, 47], at, 1.44, 0.025);
    [0, 2, 3, 5, 6].forEach((x, k) => b.drum(at + x * e, k % 2 ? 0.13 : 0.24, 78)); [1, 4, 7].forEach((x) => b.tambourine(at + x * e, 0.022));
    if (i % 12 < 8) sing(turn(['64:1 65:1 68:2 65:1 64:1 62:2', '64:1 65:1 68:1 69:1 71:4', '72:1 71:1 69:1 68:1 69:1 68:1 65:2', '64:4 -:4'], i), e, at, (n, t, l) => { b.reed(n, t, l * 0.85, 0.035); if (i % 12 > 3) b.reed(n + 12, t, l * 0.85, 0.014); });
    else if (i % 2) b.howl(at, 2, 0.03, some([66, 69, 71]));
    b.fire(at, 1.44, 0.03);
  } },
};
