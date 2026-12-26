// The score: every music and sound of the game, original and generated on the device. No audio files.
// `audio.js` decides when to play; here is only how things sound.

const hz = (n) => 440 * 2 ** ((n - 69) / 12); // n: MIDI note number
const some = (list) => list[Math.floor(Math.random() * list.length)];
const turn = (list, i) => list[i % list.length];
const maybe = (chance) => Math.random() < chance;

/** One hall for everything, and a limiter so that many sounds together never crackle. */
export function mixer(ctx) {
  const out = ctx.createDynamicsCompressor(), hall = ctx.createGain();
  Object.entries({ threshold: -8, knee: 6, ratio: 12, attack: 0.003, release: 0.2 }).forEach(([k, v]) => { out[k].value = v; });
  out.connect(ctx.destination);
  // Four echoes that feed themselves, darker each time: a real reverb costs a phone far more.
  for (const [time, back] of [[0.0797, 0.72], [0.1013, 0.68], [0.1277, 0.63], [0.1511, 0.59]]) {
    const echo = ctx.createDelay(0.5), again = ctx.createGain(), dark = ctx.createBiquadFilter();
    echo.delayTime.value = time;
    again.gain.value = back;
    dark.type = 'lowpass'; dark.frequency.value = 2600; dark.Q.value = 0;
    hall.connect(echo);
    echo.connect(dark).connect(again).connect(echo);
    dark.connect(out);
  }
  const bus = (wet) => {
    const main = ctx.createGain(), send = ctx.createGain();
    send.gain.value = wet;
    main.connect(out);
    main.connect(send).connect(hall);
    return main;
  };
  return { music: bus(0.16), effects: bus(0.12) };
}

const hiss = new WeakMap(); // one second and a half of noise for each audio context
function noiseOf(ctx) {
  if (!hiss.has(ctx)) {
    const b = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate), data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hiss.set(ctx, b);
  }
  return hiss.get(ctx);
}

/** The players. Times are in seconds on the clock of the context, volumes from 0 to 1. */
export function band(ctx, out) {
  /** Rises to v, then dies away: things that are struck or swell. */
  const swell = (at, length, v, attack) => {
    const g = ctx.createGain();
    g.gain.value = 0; // it is 1 until the first event, and that would click
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(v, at + length * attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    return g;
  };
  /** Holds v until the end: things that are blown or bowed. */
  const hold = (at, length, v, rise = 0.12, fall = 0.18) => {
    const g = ctx.createGain(), up = Math.min(rise, length / 3), down = Math.min(fall, length / 3);
    g.gain.value = 0;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + up);
    g.gain.setValueAtTime(v, at + length - down);
    g.gain.linearRampToValueAtTime(0, at + length);
    return g;
  };
  const osc = (type, f, at, length, to) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.connect(to);
    o.start(at);
    o.stop(at + length);
    return o;
  };
  const filter = (type, f, q, to) => {
    const x = ctx.createBiquadFilter();
    x.type = type; x.frequency.value = f; x.Q.value = q;
    x.connect(to);
    return x;
  };
  const vibrato = (o, at, length, rate, cents) => {
    const depth = ctx.createGain();
    depth.gain.value = cents;
    depth.connect(o.detune);
    osc('sine', rate, at, length, depth);
  };
  const b = {
    tone(from, to, at, length, v, type = 'sine', attack = 0.2) {
      const g = swell(at, length, v, attack);
      g.connect(out);
      const o = osc(type, from, at, length, g);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + length); // a still note costs a phone much less
    },
    noise(at, length, v, { from, to = from, q = 1, type = 'bandpass', attack = 0.1 }) {
      const g = swell(at, length, v, attack), f = filter(type, from, q, g), src = ctx.createBufferSource();
      g.connect(out);
      if ('automationRate' in f.frequency) f.frequency.automationRate = 'k-rate';
      if (to !== from) { f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + length); }
      Object.assign(src, { buffer: noiseOf(ctx), loop: true });
      src.connect(f);
      src.start(at, Math.random());
      src.stop(at + length);
    },
    // An octave above every low note keeps it audible on the small speaker of a phone.
    pad(notes, at, length, v) {
      for (const n of notes) { b.tone(hz(n), hz(n), at, length, v, 'sine', 0.4); b.tone(hz(n + 12), hz(n + 12), at, length, v * 0.3, 'triangle', 0.45); }
    },
    pluck(n, at, v, length = 1.4) {
      b.tone(hz(n), hz(n), at, length, v, 'triangle', 0.015);
      b.tone(hz(n + 12), hz(n + 12), at, length * 0.5, v * 0.35, 'sine', 0.02);
    },
    bell(n, at, v, length = 2.6) {
      for (const [k, w, l] of [[1, 1, 1], [2, 0.5, 0.8], [2.76, 0.4, 0.6], [5.4, 0.18, 0.35]]) b.tone(hz(n) * k, hz(n) * k, at, length * l, v * w, 'sine', 0.006);
    },
    box(n, at, v, length = 1.6) {
      b.tone(hz(n), hz(n), at, length, v, 'sine', 0.008);
      b.tone(hz(n + 24), hz(n + 24), at, length * 0.35, v * 0.22, 'sine', 0.01);
    },
    strings(notes, at, length, v, bright = 1100) {
      const g = hold(at, length, v, length * 0.3, length * 0.3), f = filter('lowpass', bright, 0.5, g);
      g.connect(out);
      for (const n of notes) for (const cents of [-7, 7]) osc('sawtooth', hz(n), at, length, f).detune.value = cents;
    },
    flute(n, at, length, v) {
      const g = hold(at, length, v, 0.07);
      g.connect(out);
      const o = osc('triangle', hz(n), at, length, g);
      vibrato(o, at, length, 5, 9);
      b.noise(at, Math.min(0.12, length), v * 0.25, { from: hz(n) * 2, q: 2 });
    },
    horn(n, at, length, v) {
      const g = hold(at, length, v, 0.09, 0.2);
      g.connect(out);
      osc('sawtooth', hz(n), at, length, filter('lowpass', hz(n) * 3, 0.7, g));
    },
    /** A voice without words that slides from one note to the next. */
    ghost(from, to, at, length, v) {
      const g = hold(at, length, v, length * 0.3, length * 0.35);
      g.connect(out);
      const o = osc('sine', hz(from), at, length, g);
      o.frequency.setValueAtTime(hz(from), at + length * 0.3);
      o.frequency.exponentialRampToValueAtTime(hz(to), at + length * 0.6);
      vibrato(o, at, length, 5.6, 28);
    },
    drum(at, v, f = 85) {
      b.tone(f * 1.7, f * 0.6, at, 0.32, v, 'sine', 0.03);
      b.noise(at, 0.08, v * 0.9, { from: 1300, to: 400, q: 0.7, attack: 0.05 }); // the skin: what a phone can play of it
    },
    wood(at, v, f = 420) {
      b.tone(f, f * 0.7, at, 0.09, v, 'triangle', 0.03);
      b.noise(at, 0.05, v * 0.7, { from: f * 3, q: 1.5, attack: 0.05 });
    },
    shaker(at, v) { b.noise(at, 0.07, v, { from: 6000, q: 0.7, type: 'highpass', attack: 0.3 }); },
    howl(at, length, v, n = 67) {
      const g = hold(at, length, v, length * 0.18, length * 0.4), f = filter('lowpass', hz(n) * 2.4, 1, g);
      g.connect(out);
      for (const [type, cents] of [['triangle', 0], ['sawtooth', 5]]) {
        const o = osc(type, hz(n - 9), at, length, f);
        o.detune.value = cents;
        o.frequency.exponentialRampToValueAtTime(hz(n), at + length * 0.25);
        o.frequency.setValueAtTime(hz(n), at + length * 0.6);
        o.frequency.exponentialRampToValueAtTime(hz(n - 6), at + length);
        vibrato(o, at, length, 4.5, 22);
      }
    },
    growl(at, length, v) {
      const g = hold(at, length, v, length * 0.3, length * 0.4), shake = ctx.createGain(), f = filter('lowpass', 750, 2, shake);
      shake.gain.value = 0.55;
      shake.connect(g).connect(out);
      const depth = ctx.createGain();
      depth.gain.value = 0.45;
      depth.connect(shake.gain);
      osc('square', 24, at, length, depth).frequency.exponentialRampToValueAtTime(31, at + length);
      osc('sawtooth', 92, at, length, f).frequency.exponentialRampToValueAtTime(68, at + length);
      osc('sawtooth', 139, at, length, f).frequency.exponentialRampToValueAtTime(97, at + length);
    },
    bird(at, v) {
      const f = 2300 + Math.random() * 1300, n = 2 + Math.floor(Math.random() * 4), up = maybe(0.5) ? 1.25 : 0.8;
      for (let i = 0; i < n; i++) b.tone(f, f * up, at + i * 0.13, 0.1, v, 'sine', 0.3);
    },
    owl(at, v) { [[0, 0.3], [0.45, 0.16], [0.68, 0.7]].forEach(([d, l]) => { b.tone(380, 345, at + d, l, v, 'triangle', 0.3); }); },
    crickets(at, v) { for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) b.tone(4300, 4300, at + i * 0.42 + k * 0.045, 0.035, v, 'sine', 0.4); },
    wind(at, length, v) { b.noise(at, length, v, { from: 320, to: 620, q: 2.5, attack: 0.5 }); },
  };
  return b;
}

/** Plays a line written as "note:beats note:beats"; "-" is a rest. */
const sing = (line, beat, at, fn) => line.split(' ').reduce((when, x) => {
  const [n, beats] = x.split(':').map(Number);
  if (n) fn(n, when, beats * beat);
  return when + beats * beat;
}, at);

// ---------- music ----------
const TAVERN = ['74:2 76:1', '77:1 76:1 72:1', '76:1 74:1 72:1', '74:1 69:2', '72:1 71:1 69:1', '74:1 77:1 81:1', '81:2 79:1', '79:1 76:1 72:1', '77:1 76:1 74:1', '74:3'];
const TAVERN_CHORDS = [[50, 62, 65], [53, 65, 69], [48, 64, 67], [50, 62, 65], [45, 60, 64], [50, 62, 65], [53, 65, 69], [48, 64, 67], [46, 62, 65], [50, 62, 65]];
const LULLABY = ['79:2 76:1', '74:1 76:1 79:1', '81:2 79:1', '76:3', '77:2 74:1', '71:1 74:1 77:1', '76:1 74:1 71:1', '72:3'];
const LULLABY_CHORDS = [[48, 60, 64], [48, 60, 64], [53, 60, 65], [45, 60, 64], [50, 62, 65], [43, 59, 65], [43, 59, 62], [48, 60, 64]];
const FEAST = ['79:1 83:1 86:1 83:1 79:1 83:1', '84:1 83:1 81:1 79:2 74:1', '76:1 79:1 84:1 83:1 79:1 76:1', '78:1 81:1 86:1 84:1 81:1 78:1', '79:1 83:1 86:1 83:1 79:1 83:1', '88:2 86:1 84:1 83:1 81:1', '84:1 81:1 78:1 81:1 78:1 74:1', '79:3 79:1 74:1 71:1'];
const FEAST_CHORDS = [[43, 59, 62], [43, 59, 62], [48, 60, 64], [50, 57, 66], [43, 59, 62], [48, 60, 64], [50, 57, 66], [43, 59, 62]];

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
};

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
  ],
  omen: [
    notes([[392, 392, 0, 0.7, 0.09], [370, 370, 0.16, 0.7, 0.09], [294, 294, 0.32, 0.7, 0.09]], 'triangle'),
    (b, at) => { b.bell(41, at, 0.22, 4); for (let i = 0; i < 6; i++) b.noise(at + 0.15 + i * 0.27 + Math.random() * 0.1, 0.9, 0.42 - i * 0.055, { from: 420 - i * 40, to: 110, q: 0.6, type: 'lowpass', attack: 0.06 }); },
    (b, at) => { b.strings([57, 60, 63, 66], at, 1.6, 0.05, 1500); b.drum(at + 1.5, 0.4, 70); },
  ],
  rooster: [
    (b, at) => { [[0, 0.16, 560, 640], [0.2, 0.16, 640, 700], [0.42, 0.24, 700, 900], [0.7, 0.75, 900, 560]].forEach(([d, l, f, to]) => { b.tone(f, to, at + d, l, 0.15, 'sawtooth', 0.15); b.tone(f * 2, to * 2, at + d, l, 0.12, 'triangle', 0.15); }); b.bird(at + 1.7, 0.03); },
    notes([[523, 523, 0, 0.9, 0.08], [659, 659, 0.18, 0.9, 0.08], [784, 784, 0.36, 0.9, 0.08]]),
  ],
  toll: [
    (b, at) => [0, 1.7].forEach((d) => b.bell(50, at + d, 0.2, 3.6)),
    (b, at) => { b.bell(45, at, 0.2, 4); [69, 65, 62].forEach((n, i) => b.pluck(n, at + 0.7 + i * 0.35, 0.11, 1.8)); },
  ],
  birds: [
    (b, at) => { [0, 0.45, 0.8, 1.35].forEach((d) => b.bird(at + d, 0.05)); [72, 76, 79].forEach((n, i) => b.pluck(n, at + i * 0.16, 0.09, 1.2)); },
    (b, at) => [67, 72, 71, 67].forEach((n, i) => b.bell(n, at + i * 0.32, 0.09, 1.6)),
  ],
  vote: [
    (b, at) => [0, 0.35].forEach((d) => { b.tone(120, 60, at + d, 0.3, 0.48, 'triangle'); b.wood(at + d + 0.05, 0.16, 380); }),
    (b, at) => [0, 0.28, 0.75].forEach((d) => { b.wood(at + d, 0.55, 380); b.drum(at + d, 0.25, 90); }),
  ],
  drums: [
    (b, at) => { for (let i = 0; i < 14; i++) { b.drum(at + i * 0.085, 0.05 + i * 0.013, 120); b.wood(at + i * 0.085, 0.05 + i * 0.015, 330); } b.drum(at + 1.25, 0.42, 80); },
    (b, at) => { [0, 0.4, 0.8].forEach((d) => b.drum(at + d, 0.35, 75)); b.horn(57, at + 0.8, 1.1, 0.12); b.horn(58, at + 0.8, 1.1, 0.07); },
  ],
  chain: [(b, at) => [0, 0.09, 0.21].forEach((d, i) => b.bell(88 + i * 3, at + d, 0.06, 0.5)), bells],
  door: [
    (b, at) => { b.noise(at, 0.55, 0.3, { from: 500, to: 900, q: 9, attack: 0.5 }); b.drum(at + 0.6, 0.45, 70); b.wood(at + 0.62, 0.5, 260); b.wood(at + 0.95, 0.25, 900); },
    (b, at) => { [0, 0.4, 0.8, 1.2].forEach((d, i) => { b.wood(at + d, 0.2 - i * 0.045, 190); b.noise(at + d, 0.12, 0.09 - i * 0.02, { from: 700, q: 0.7 }); }); b.bell(50, at + 1.6, 0.13, 2.8); },
  ],
  relief: [(b, at) => [60, 65, 69].forEach((n, i) => b.pluck(n, at + i * 0.12, 0.12, 1.6)), (b, at) => { b.box(84, at, 0.09); b.box(79, at + 0.2, 0.09); b.box(76, at + 0.4, 0.09); }],
  fanfare: [
    (b, at) => { [[67, 0, 0.2], [72, 0.2, 0.2], [76, 0.4, 0.2], [79, 0.6, 0.45], [76, 1.05, 0.2], [79, 1.25, 1.1]].forEach(([n, d, l]) => { b.horn(n, at + d, l, 0.1); b.horn(n - 12, at + d, l, 0.07); }); b.drum(at, 0.25); b.drum(at + 1.25, 0.35); [0, 1, 2, 3].forEach((i) => b.bell(84 + i * 2, at + 1.3 + i * 0.12, 0.03, 1.5)); },
    notes([[294, 294, 0, 1.2, 0.08], [370, 370, 0.2, 1.2, 0.08], [440, 440, 0.4, 1.2, 0.08], [587, 587, 0.6, 1.2, 0.08]]),
  ],
  pack: [
    (b, at) => { [[0, 67], [0.5, 71], [0.9, 62], [1.4, 74]].forEach(([d, n]) => b.howl(at + d, 2.4, 0.055, n)); b.drum(at, 0.35, 65); },
    (b, at) => { b.growl(at, 1.4, 0.22); b.howl(at + 1, 2.6, 0.075, 69); [0, 0.5, 1].forEach((d) => b.drum(at + d, 0.35, 70)); },
  ],
  // One for each kind of call in the night. Every device plays the same version, so it tells nothing.
  hunt: [(b, at) => { b.growl(at, 1.1, 0.24); b.drum(at + 0.1, 0.25, 75); }, bells, (b, at) => b.howl(at, 1.7, 0.07, 69)],
  watch: [bells, (b, at) => [0, 0.3].forEach((d) => { b.bell(70, at + d, 0.09, 0.7); b.noise(at + d, 0.08, 0.16, { from: 2600, q: 0.8, attack: 0.05 }); }), (b, at) => { b.horn(57, at, 0.35, 0.12); b.horn(64, at + 0.35, 0.8, 0.12); }],
  stars: [(b, at) => [72, 76, 79, 83, 86, 91].forEach((n, i) => b.box(n + 12, at + i * 0.09, 0.075, 1.4)), bells, (b, at) => { b.bell(84, at, 0.08, 2); b.bell(91, at + 0.3, 0.06, 2); }],
  spirits: [bells, (b, at) => { b.ghost(76, 69, at, 1.7, 0.08); b.noise(at, 1.5, 0.16, { from: 2200, to: 900, q: 3, attack: 0.4 }); }],
  love: [(b, at) => [53, 60, 65, 69, 72, 77, 81, 84].forEach((n, i) => b.pluck(n, at + i * 0.07, 0.1, 1.6)), bells],
  lullaby: [(b, at) => { b.owl(at, 0.22); b.crickets(at + 0.7, 0.04); }, bells, (b, at) => [79, 76, 74, 72].forEach((n, i) => b.box(n, at + i * 0.22, 0.1, 1.4))],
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
  menu: ['calm', 'tavern'], lobby: ['tavern', 'calm'], deal: ['deal', 'calm'],
  night: ['night', 'lullaby'], hunt: ['hunt', 'night'], watch: ['night', 'watch'], stars: ['stars', 'night'],
  spirits: ['night', 'spirits'], love: ['love', 'night'], lullaby: ['night', 'lullaby'], tricks: ['tricks', 'night'],
  dawn: ['dawn', 'day'], mourn: ['mourn', 'day'], day: ['day', 'square', 'suspicion'], omen: ['omen', 'tense'],
  vote: ['tense', 'duel'], duel: ['duel', 'tense'], dusk: ['calm', 'dawn'],
  feast: ['feast', 'calm'], pack: ['pack', 'night'], joker: ['tricks', 'calm'], nobody: ['mourn', 'calm'],
};
/** The mood of each call of the night: name of its music and of its sound. */
export const MOODS = {
  wolf: 'hunt', guard: 'watch', witch: 'tricks', seer: 'stars', medium: 'spirits', cupid: 'love', village: 'lullaby',
  nWolf: 'hunt', nAlpha: 'hunt', nMystic: 'hunt', nMinion: 'hunt', nSentinel: 'watch', nMason: 'watch',
  nSeer: 'stars', nApprentice: 'stars', nInvestigator: 'stars', nAura: 'stars', nRevealer: 'stars',
  nDoppel: 'tricks', nRobber: 'tricks', nTrouble: 'tricks', nIdiot: 'tricks', nDrunk: 'tricks', nCurator: 'tricks',
  nWitch: 'spirits', nInsomniac: 'lullaby',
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
