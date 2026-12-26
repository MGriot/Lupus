// Voice, music, effects and vibration of this device: what is on, how loud, and when. How it sounds is in score.js.
import { lang, LOCALES, t } from './i18n.js';
import { EFFECTS, MUSIC, THEMES, band, mixer } from './score.js';

// ---------- what this device wants to hear ----------
const HOST = new URLSearchParams(location.search).has('host');
// The host's device speaks and plays for the table; on the others voice and music start off.
export const prefs = { voice: HOST, music: HOST, effects: true, vibrate: true, voiceVol: 1, musicVol: 0.5, effectsVol: 0.8, voices: {} };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('lupus.audio')) ?? {});
} catch { /* private mode or damaged: keep the defaults */ }
export function setPref(key, value) {
  prefs[key] = value;
  try { localStorage.setItem('lupus.audio', JSON.stringify(prefs)); } catch { /* private mode */ }
  if (key === 'voice' && !value) hush();
  if (key === 'music') nextBar = 0; // start at once, not where the silent bar would have ended
  level();
}

// ---------- voice ----------
const native = () => window.LupusNative; // Android: the page has no speech of its own
const synth = window.speechSynthesis;
let saying = null; // kept on purpose: Chromium goes silent when an utterance is thrown away while it speaks
let blocked = null; // refused because nobody had touched the page yet: said at the first tap
let talkingUntil = 0;
/** 'idle', 'ok', 'none' (no voice for this language), 'blocked' or 'failed'. */
export let voiceState = 'idle';
let onState = () => {};
export const onVoice = (fn) => { onState = fn; synth?.addEventListener?.('voiceschanged', fn); };
const state = (x) => { if (voiceState !== x) { voiceState = x; onState(); } };

/** Voices for the current language, those that work without Internet first. */
export const voices = () => (native() ? phoneVoices() : synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang())) ?? [])
  .sort((a, b) => b.localService - a.localService || (b.lang.replace('_', '-') === LOCALES[lang()]) - (a.lang.replace('_', '-') === LOCALES[lang()]));

/** Android names its voices "it-it-x-itb-local": here they get a number, the same for the online twin of a voice. */
function phoneVoices() {
  const all = JSON.parse(native().voices(LOCALES[lang()])).filter((v) => !v.name.endsWith('-language')), numbers = {}; // "-language" is the automatic voice again
  all.sort((a, b) => b.home - a.home || a.place.localeCompare(b.place) || a.name.localeCompare(b.name));
  const abroad = all.some((v) => v.place !== all[0].place);
  return all.map((v) => {
    const n = numbers[v.name.replace(/-(local|network)$/, '')] ??= Object.keys(numbers).length + 1;
    return { ...v, label: [t('settings.voiceNumber', { n }), abroad && v.place, !v.localService && t('settings.online')].filter(Boolean).join(' · '), lang: v.home ? LOCALES[lang()] : '' };
  });
}

export function hush() {
  saying = blocked = null;
  talkingUntil = 0;
  native()?.stop();
  synth?.cancel();
}
export function speak(text, always = false) {
  if (!(prefs.voice || always) || !text) return;
  talkingUntil = Date.now() + 900 + text.length * 75;
  level();
  if (native()) { state(native().speak(text, LOCALES[lang()], prefs.voiceVol, prefs.voices[lang()] ?? '')); return; }
  if (!synth) { state('none'); return; }
  if (synth.speaking || synth.pending) synth.cancel();
  const say = (voice, retry) => {
    const u = saying = new SpeechSynthesisUtterance(text);
    let begun = false;
    u.voice = voice;
    u.lang = voice?.lang ?? LOCALES[lang()];
    Object.assign(u, { rate: 0.95, pitch: 0.9, volume: prefs.voiceVol });
    const failed = () => {
      if (saying !== u) return;
      if (retry) say(null, false); else { talkingUntil = 0; state(voices().length ? 'failed' : 'none'); }
    };
    u.onstart = () => { begun = true; state('ok'); };
    u.onend = () => { if (saying === u) { talkingUntil = 0; level(); } };
    u.onerror = (e) => {
      if (saying !== u || begun) return;
      if (e.error === 'not-allowed') { blocked = text; talkingUntil = 0; state('blocked'); } else failed();
    };
    synth.resume();
    synth.speak(u);
    setTimeout(() => { if (saying === u && !begun && !blocked) { synth.cancel(); failed(); } }, 4000); // e.g. an online voice without Internet
  };
  const list = voices();
  say(list.find((v) => v.name === prefs.voices[lang()]) ?? list[0] ?? null, true);
}

// ---------- music and effects ----------
let ctx = null, musicBus, effectsBus;
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    ({ music: musicBus, effects: effectsBus } = mixer(ctx));
    musicBus.gain.value = 0;
    level();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
/** Applies the volumes. The music steps back while somebody speaks. */
function level() {
  if (!ctx) return;
  const duck = Date.now() < talkingUntil ? 0.3 : 1;
  musicBus.gain.setTargetAtTime(prefs.music ? prefs.musicVol * 2.2 * duck : 0, ctx.currentTime, 0.25);
  effectsBus.gain.setTargetAtTime(prefs.effects ? prefs.effectsVol : 0, ctx.currentTime, 0.05);
}
/** Sound may only start inside a tap: call this on every one. */
export function unlock() {
  try { audio(); } catch { return; }
  if (blocked) { const text = blocked; blocked = null; speak(text, true); }
}

const heard = {}; // how many times each sound was played here, to go through its versions
/** `nth` picks the version; by default the next one. */
export function play(name, nth = heard[name] ?? 0) {
  if (!prefs.effects || !EFFECTS[name]) return;
  heard[name] = nth + 1;
  try { audio(); if (ctx.state === 'running') EFFECTS[name][nth % EFFECTS[name].length](band(ctx, effectsBus), ctx.currentTime + 0.02); } catch { /* sound is optional */ }
}

const SECTION = 45; // seconds after which a long moment moves on to its next theme
const visits = {}; // how many themes each moment has already used
let moment = null, layer = null, nextBar = 0;
/** Fades from what is playing into the next theme of this moment. */
function change(at) {
  const list = MUSIC[moment], n = visits[moment] ?? 0, name = list[n % list.length], old = layer;
  visits[moment] = n + 1;
  if (old?.name === name) { old.bar = 0; return; } // the same music simply goes on
  const gain = ctx.createGain(), t = THEMES[name];
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(t.level, at, 0.35);
  gain.connect(musicBus);
  layer = { name, gain, bar: 0, played: 0, of: Math.ceil(SECTION / t.bar / 4) * 4, band: band(ctx, gain) };
  nextBar = at;
  if (old) { old.gain.gain.setTargetAtTime(0, at, 0.7); setTimeout(() => old.gain.disconnect(), 7000); }
}
/** Tells the music which moment of the game this is. */
export function music(name) {
  if (name === moment) return;
  moment = name;
  if (layer && prefs.music) change(ctx.currentTime + 0.25);
  else { layer?.gain.disconnect(); layer = null; }
}
/** Writes the next bar shortly before it is due. Call several times a second. */
export function musicBeat() {
  if (!ctx || ctx.state !== 'running') return;
  level();
  if (!prefs.music || !moment) return;
  if (!layer) change(ctx.currentTime + 0.3);
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1; // the device was asleep
  while (nextBar < ctx.currentTime + 1.2) {
    if (layer.bar >= layer.of) change(nextBar);
    const t = THEMES[layer.name];
    t.play(layer.band, layer.played++, nextBar);
    layer.bar++;
    nextBar += t.bar;
  }
}

// ---------- vibration ----------
export const canVibrate = () => !!navigator.vibrate && (!!native() || matchMedia('(pointer: coarse)').matches); // computers have the function but nothing that moves
/**
 * A new call at night. Every phone moves, or makes the same sound, at the same moment: only whoever holds it can
 * feel the longer double buzz that means "your turn", so the noise gives nobody away. True if it was a buzz.
 */
export function signal(mine, sound = 'turn', nth) {
  if (canVibrate() && prefs.vibrate) { navigator.vibrate(mine ? [260, 120, 260] : 60); return true; }
  play(sound, nth);
  return false;
}
