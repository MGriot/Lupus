// The players: a hall and the instruments, all generated on the device. No audio files.

export const hz = (n) => 440 * 2 ** ((n - 69) / 12); // n: MIDI note number
export const some = (list) => list[Math.floor(Math.random() * list.length)];
export const turn = (list, i) => list[i % list.length];
export const maybe = (chance) => Math.random() < chance;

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
    // ----- the inn, the market and the village -----
    fiddle(n, at, length, v) {
      const g = hold(at, length, v, 0.05, 0.08), o = osc('sawtooth', hz(n), at, length, filter('lowpass', Math.min(3200, hz(n) * 4), 0.8, g));
      g.connect(out);
      if (length > 0.3) vibrato(o, at, length, 5.6, 13);
    },
    /** Shawm above, bassoon below. */
    reed(n, at, length, v) {
      const g = hold(at, length, v, 0.03, 0.06);
      g.connect(out);
      osc('square', hz(n), at, length, filter('lowpass', hz(n) * 4, 1.5, filter('highpass', hz(n) * 0.9, 0.5, g)));
    },
    /** A harpsichord. */
    quill(n, at, v, length = 0.9) {
      const g = swell(at, length, v, 0.006), f = filter('highpass', 350, 0.5, g);
      g.connect(out);
      osc('sawtooth', hz(n), at, length, f);
      osc('square', hz(n + 12), at, length * 0.6, f).detune.value = 4;
    },
    /** People singing with their mouth closed, or nearly. */
    hum(notes, at, length, v) {
      const g = hold(at, length, v, length * 0.2, length * 0.25);
      g.connect(out);
      const mouth = [filter('bandpass', 620, 3, g), filter('bandpass', 1080, 5, g)];
      for (const n of notes) for (const cents of [-8, 8]) {
        const o = osc('sawtooth', hz(n), at, length, mouth[0]);
        o.detune.value = cents;
        o.connect(mouth[1]);
      }
    },
    /** The low strings of a hurdy-gurdy, which never stop. */
    drone(notes, at, length, v) {
      const g = hold(at, length + 0.12, v, 0.12, 0.12), f = filter('lowpass', 900, 1, g);
      g.connect(out);
      for (const n of notes) osc('sawtooth', hz(n), at, length + 0.12, f).detune.value = Math.random() * 8 - 4;
    },
    strum(notes, at, v, length = 0.6) { notes.forEach((n, i) => b.pluck(n, at + i * 0.016, v, length)); },
    tambourine(at, v) { b.noise(at, 0.13, v * 2, { from: 7500, q: 0.8, type: 'highpass', attack: 0.05 }); b.noise(at, 0.05, v * 1.6, { from: 900, q: 0.9, attack: 0.05 }); },
    /** Many people talking: nobody can make out a word. */
    crowd(at, length, v) {
      b.noise(at, length, v * 1.4, { from: 400, to: 460, q: 0.8, attack: 0.45 });
      for (let i = 0; i < length * 3; i++) { const f = 330 + Math.random() * 520; b.noise(at + Math.random() * Math.max(0.1, length - 0.3), 0.1 + Math.random() * 0.16, v * 1.4 * (1.5 + Math.random() * 2.5), { from: f, to: f * (0.8 + Math.random() * 0.5), q: 3, attack: 0.35 }); }
    },
    laugh(at, v) { const f = 330 + Math.random() * 160; for (let i = 0; i < 5; i++) { b.noise(at + i * 0.13, 0.1, v * 2.5, { from: f * 2.4, q: 3, attack: 0.2 }); b.tone(f * (1.1 - i * 0.05), f * (0.95 - i * 0.05), at + i * 0.13, 0.1, v * 1.25, 'triangle', 0.2); } },
    mugs(at, v) { b.wood(at, v, 520); b.tone(1870, 1840, at, 0.22, v * 0.35, 'sine', 0.01); b.tone(2790, 2760, at + 0.01, 0.16, v * 0.22, 'sine', 0.01); },
    coins(at, v) { for (let i = 0; i < 4; i++) { const f = 3400 + Math.random() * 1500; b.tone(f, f, at + i * 0.07 + Math.random() * 0.03, 0.14, v, 'sine', 0.02); } },
    hen(at, v) { [0, 0.17, 0.31, 0.46].forEach((d, i) => b.tone(i === 3 ? 560 : 640, i === 3 ? 980 : 470, at + d, i === 3 ? 0.24 : 0.08, v * 2.5, 'sawtooth', 0.2)); },
    sheep(at, v) { const f = 300 + Math.random() * 70; for (let i = 0; i < 7; i++) b.tone(f * (1.06 - i * 0.015), f * (1 - i * 0.015), at + i * 0.085, 0.09, v * 2, 'sawtooth', 0.35); },
    dog(at, v) { [0, 0.24].forEach((d) => { b.tone(430, 210, at + d, 0.13, v, 'sawtooth', 0.12); b.noise(at + d, 0.1, v * 0.8, { from: 900, to: 500, q: 1.2, attack: 0.1 }); }); },
    hooves(at, v) { [0, 0.13, 0.42, 0.55].forEach((d, i) => b.wood(at + d, v, i % 2 ? 260 : 310)); },
    anvil(at, v) { b.tone(1245, 1240, at, 0.6, v, 'sine', 0.008); b.tone(3310, 3300, at, 0.35, v * 0.5, 'sine', 0.01); b.wood(at, v * 0.8, 800); },
    dice(at, v) { for (let i = 0; i < 6; i++) b.wood(at + i * 0.055 + Math.random() * 0.02, v * (1 - i * 0.1), 950 + Math.random() * 500); },
    fire(at, length, v) { for (let i = 0; i < length * 3; i++) b.noise(at + Math.random() * (length - 0.05), 0.02 + Math.random() * 0.03, v * 3 * (0.3 + Math.random()), { from: 1500 + Math.random() * 3000, q: 1, attack: 0.05 }); },
    bubbles(at, length, v) { for (let i = 0; i < length * 3; i++) { const f = 220 + Math.random() * 380; b.tone(f, f * 2.1, at + Math.random() * (length - 0.15), 0.09 + Math.random() * 0.05, v * 1.6, 'sine', 0.3); } },
    /** Somebody speaks under their breath. */
    whisper(at, length, v) { for (let t = 0; t < length; t += 0.09 + Math.random() * 0.12) b.noise(at + t, 0.06 + Math.random() * 0.1, v * 2.5 * (0.4 + Math.random() * 0.6), { from: 2200 + Math.random() * 3600, q: 1.6, attack: 0.3 }); },
    wind(at, length, v) { b.noise(at, length, v, { from: 320, to: 620, q: 2.5, attack: 0.5 }); },
  };
  return b;
}

/** Plays a line written as "note:beats note:beats"; "-" is a rest. */
export const sing = (line, beat, at, fn) => line.split(' ').reduce((when, x) => {
  const [n, beats] = x.split(':').map(Number);
  if (n) fn(n, when, beats * beat);
  return when + beats * beat;
}, at);
