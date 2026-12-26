import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import it from '../web/js/lang/it.js';
import { languages, LOCALES } from '../web/js/i18n.js';
import { BALLOTS, NIGHTS, OPEN_TURNS, ROLE_IDS, EVENTS, TURNS } from '../web/js/rules.js';
import { ARTIFACTS, CALLS, NIGHT_IDS } from '../web/js/night-rules.js';
import { presetsFor } from '../web/js/presets.js';

const flat = (o, at = '') => (typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => flat(v, at + '.' + k)) : [[at.slice(1), o]]);
const holes = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();

test('every language has the same keys and placeholders', () => {
  const a = new Map(flat(it));
  assert.deepEqual(Object.keys(languages), Object.keys(LOCALES));
  for (const [id, texts] of Object.entries(languages)) {
    const b = new Map(flat(texts)), missing = [...a.keys()].filter((k) => !b.has(k)), extra = [...b.keys()].filter((k) => !a.has(k));
    assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, id);
    for (const [k, v] of a) { assert.ok(v && b.get(k), `${id} ${k}`); assert.equal(holes(v), holes(b.get(k)), `${id} ${k}`); }
  }
});

test('every key used by the engine and the screens exists', () => {
  const get = (key) => key.split('.').reduce((o, k) => o?.[k], it);
  const src = (f) => fs.readFileSync(new URL('../web/js/' + f, import.meta.url), 'utf8');
  const engine = src('engine.js');
  for (const id of ROLE_IDS) assert.ok(get(`role.${id}.long`), id);
  for (const id of Object.keys(TURNS)) for (const k of ['story.call_', 'story.rest_', 'turn.who.']) assert.ok(get(k + id), k + id);
  for (const k of ['shut1', 'shut', 'rest_all', ...Object.keys(OPEN_TURNS).map((c) => 'call_' + c)]) assert.ok(get('story.' + k), k);
  for (const id of NIGHTS) assert.ok(get('eyes.' + id) && get(`eyes.${id}Text`), id);
  for (const id of BALLOTS) assert.ok(get('ballot.' + id) && get(`ballot.${id}Text`), id);
  for (const id of Object.keys(EVENTS)) assert.ok(get(`ev.${id}.text`), id);
  for (const m of engine.matchAll(/this\.note\('(\w+)'/g)) if (!m[1].startsWith('ev_') && m[1] !== 'win_') assert.ok(get('diary.' + m[1]), m[1]);
  for (const m of engine.matchAll(/this\.give\([^,]+, '(\w+)'/g)) if (m[1] !== 'gift_') assert.ok(get('news.' + m[1]), m[1]);
  for (const f of fs.readdirSync(new URL('../web/js/', import.meta.url)).filter((x) => x.endsWith('.js'))) {
    for (const m of src(f).matchAll(/\bt\('([\w.]*\w)'/g)) if (!m[1].endsWith('_')) assert.equal(typeof get(m[1]) === 'string' || Array.isArray(get(m[1])), true, f + ': ' + m[1]);
  }
});

test('every text of the one-night game and of the ready-made matches exists', () => {
  const has = (key) => assert.ok(key.split('.').reduce((o, k) => o?.[k], it), key);
  for (const r of NIGHT_IDS) for (const k of ['name', 'short', 'long']) has(`role.${r}.${k}`);
  for (const c of CALLS) { has('story.call_' + c.role); if (c.late) has('story.late_' + c.role); }
  for (const a of Object.keys(ARTIFACTS)) has('news.n_token_' + a);
  for (const w of ['village', 'wolves', 'tanner', 'both', 'none']) { has('one.winner.' + w); has('story.n_win_' + w); }
  for (const n of [3, 4, 5, 6, 8, 9, 10, 20]) for (const rules of ['classic', 'one']) for (const p of presetsFor(rules, n)) { has('presets.names.' + p.id); has('presets.level' + p.level); }
  const engine = fs.readFileSync(new URL('../web/js/night.js', import.meta.url), 'utf8');
  for (const [, k] of engine.matchAll(/'(n_\w*[a-zA-Z])'/g)) assert.ok(it.news[k] || it.story[k], k);
  for (const [, k] of engine.matchAll(/case '(n[A-Z]\w+)'/g)) assert.ok(it.one.ask[k], k);
});
