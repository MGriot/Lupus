// The interface. One page for the host, for guests in a browser, and for one-device games.
import { Game } from './engine.js';
import { OneNight } from './night.js';
import { ARTIFACTS, CALLS, CENTER, NIGHT, NIGHT_IDS } from './night-rules.js';
import { RULES, customFrom, fit, maxOf, maxPlayersFor, minFor, presetsFor, resolve, roleIds, rolesToDeal, spanOf, tweak } from './presets.js';
import { Room, cleanName, randomId } from './room.js';
import { BALLOTS, EVENTS, NIGHTS, ROLES, ROLE_IDS, TURNS } from './rules.js';
import { detectLang, find, lang, languages, setLang, storyText, t } from './i18n.js';
import { buzz, canVibrate, hush, music, musicBeat, onVoice, play, prefs, setPref, speak, unlock, voices, voiceState } from './audio.js';
import { castOf, momentOf, soundFor } from './score.js';
import { icon, scene } from './icons.js';
import { qrcode } from './vendor/qrcode.js';

const query = new URLSearchParams(location.search);
const HOST_KEY = query.get('host');
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const T = (k, p, v) => esc(t(k, p, v));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('lupus.' + k)); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem('lupus.' + k) : localStorage.setItem('lupus.' + k, JSON.stringify(v)); } catch { /* full or private */ } },
};

const A = {
  screen: HOST_KEY ? 'home' : 'join',
  form: { name: store.get('name') ?? '', code: (query.get('c') ?? '').toUpperCase(), address: '', narrator: 'app', rules: 'twisted', minutes: 5, ballot: 'open', names: ['', '', '', ''] },
  match: {}, // one device: the chosen ready-made or hand-made match
  error: '', sheet: null, revealed: false, mode: 'prey', bite: false, sel: [],
  net: { port: 0, addresses: [], native: null }, ip: null, wifi: null, hotspotFailed: false,
  view: null, viewAt: 0, status: 'idle', rev: 0, heard: 0,
  tab: null, rulesN: 0, tutHint: false,
};
let room = null; // den hosted here
let table = null; // one-device game hosted here: { game, kind: 'pass' | 'narrator', queue, stage, at, ... }

// ---------- small pieces ----------
const btn = (act, label, o = {}) => `<button class="btn ${o.cls ?? ''}" data-do="${act}" data-x="${esc(o.x ?? '')}" ${o.off ? 'disabled' : ''}>${label}</button>`;
const top = (title, { back = null, right = '' } = {}) => `<header class="top">
  ${back ? `<button class="round" data-do="${back}" aria-label="${T('back')}">${icon('back')}</button>` : '<span class="round ghost"></span>'}
  <h1>${title}</h1><div class="right">${right}<button class="round" data-do="sheet" data-x="settings" aria-label="${T('settings.title')}" title="${T('settings.title')}">${icon('gear')}</button></div></header>`;
const page = (head, body, foot = '') => `${head}<main>${body}</main>${foot ? `<footer>${foot}</footer>` : ''}`;
const note = (html, cls = '') => `<div class="note ${cls}">${html}</div>`;
const choice = (act, x, on, title, text) => `<button class="choice ${on ? 'on' : ''}" aria-pressed="${on}" data-do="${act}" data-x="${x}"><b>${title}</b><span>${text}</span></button>`;
const field = (name, label, ph, extra = '') => `<label class="field"><span>${label}</span><input data-in="${name}" value="${esc(A.form[name])}" placeholder="${ph}" autocomplete="off" ${extra}></label>`;
const roleName = (r) => T(`role.${r}.name`);
const teamOf = (r) => (ROLES[r] ?? NIGHT[r]).team;
const roleCard = (r, extra = '') => `<div class="role ${teamOf(r)}">${icon(r, 'emblem')}<h2>${roleName(r)}</h2><p>${T(`role.${r}.short`)}</p><small>${T('teams.' + teamOf(r))}</small>${extra}</div>`;
const timerBar = (v) => (v.left === null || v.left === undefined ? '' : `<div class="timer"><i data-bar></i></div><b class="clock" data-clock role="timer"></b>`);
const nameOf = (v, id) => v.players.find((p) => p.id === id)?.name ?? '';
const svgQr = (text) => {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return `<div class="qr">${q.createSvgTag({ scalable: true, margin: 4 })}</div>`;
};

/** Player cards. `can`: ids that may be tapped; `marks`: extra html per id; `hot`: the one to point out. */
function cards(v, { can = [], picked = [], marks = {}, act = 'pick', only = null, hot = null } = {}) {
  const list = only ? v.players.filter((p) => only.includes(p.id)) : v.players;
  return `<div class="cards">${list.map((p) => {
    const tags = [
      p.id === v.me?.id && T('you'), p.id === v.hostId && T('host'), p.bot && T('bot'),
      !p.alive && T('dead'), !p.bot && p.auto && T('standin'), !p.bot && !p.auto && p.on === false && T('offline'), p.role && roleName(p.role), p.shield && T('one.shield'), p.token && T('one.token'),
    ].filter(Boolean).join(' · ');
    const on = picked.includes(p.id), tap = can.includes(p.id);
    const body = `<span class="face">${esc([...p.name][0]?.toUpperCase())}</span><span class="who"><b>${esc(p.name)}</b>${tags ? `<small>${tags}</small>` : ''}${marks[p.id] ? `<em>${marks[p.id]}</em>` : ''}</span>`;
    return tap ? `<button class="card ${on ? 'on' : ''} ${p.id === hot ? 'hot' : ''}" aria-pressed="${on}" data-do="${act}" data-x="${p.id}">${body}</button>`
      : `<div class="card still ${p.alive ? '' : 'dead'} ${on ? 'on' : ''}">${body}</div>`;
  }).join('')}</div>`;
}

// ---------- menus ----------
const langRow = () => `<div class="langs" role="group" aria-label="${T('settings.lang')}">${Object.entries(languages).map(([id, x]) => `<button class="${id === lang() ? 'on' : ''}" lang="${id}" aria-pressed="${id === lang()}" data-do="lang" data-x="${id}">${x.langName}</button>`).join('')}</div>`;
const screens = {
  home() {
    const saved = store.get('save');
    const item = (act, title, text, cls = '') => `<button class="menu ${cls}" data-do="${act}"><b>${title}</b><span>${text}</span></button>`;
    return `<main class="home">${scene}<h1 class="logo">${T('title')}</h1><p class="tag">${T('tagline')}</p>${error()}
      ${saved ? item('resume', T('home.resume'), T('home.resumeText'), 'hot') : ''}
      ${item('go', T('home.den'), T('home.denText'), saved ? '' : 'hot').replace('data-do="go"', 'data-do="go" data-x="den"')}
      ${item('go', T('home.single'), T('home.singleText')).replace('data-do="go"', 'data-do="go" data-x="single"')}
      ${item('go', T('home.join'), T('home.joinText')).replace('data-do="go"', 'data-do="go" data-x="address"')}
      <nav><button class="link" data-do="sheet" data-x="rules">${T('home.rules')}</button><button class="link" data-do="tutorial">${T('home.tutorial')}</button></nav><button class="btn gear" data-do="sheet" data-x="settings">${icon('gear')}${T('settings.title')}</button></main>`;
  },
  den: () => page(top(T('setup.den'), { back: 'home' }), `${A.form.narrator === 'app' ? field('name', T('join.name'), T('join.namePh'), 'maxlength="16"') : ''}
    <h2>${T('setup.narrator')}</h2>${choice('narrator', 'app', A.form.narrator === 'app', T('setup.app'), T('setup.appDen'))}${choice('narrator', 'me', A.form.narrator === 'me', T('setup.me'), T('setup.meDen'))}${error()}`,
  btn('openDen', T('setup.create'), { cls: 'main' })),
  address: () => page(top(T('home.join'), { back: 'home' }), `${field('address', T('join.address'), T('join.addressPh'), 'inputmode="url"')}${note(T('join.addressHelp'))}${error()}`, btn('openAddress', T('join.open'), { cls: 'main' })),
  single: () => page(top(T('home.single'), { back: 'home' }), `${rulesPicker('rules', A.form.rules)}
    ${A.form.rules === 'one' ? note(T('setup.oneSingle')) : `<h2>${T('setup.narrator')}</h2>${choice('narrator', 'app', A.form.narrator === 'app', T('setup.app'), T('setup.appSingle'))}${choice('narrator', 'me', A.form.narrator === 'me', T('setup.me'), T('setup.meSingle'))}`}`,
  btn('go', T('next'), { x: 'names', cls: 'main' })),
  names: () => page(top(T('setup.players'), { back: 'single' }), `<p>${T('setup.order')}</p>${A.form.names.map((n, i) => `<div class="row"><label class="field grow"><span class="sr">${T('setup.playerN', { n: i + 1 })}</span><input data-in="names" data-i="${i}" value="${esc(n)}" maxlength="16" autocomplete="off" placeholder="${T('setup.playerN', { n: i + 1 })}"></label><button class="round" data-do="dropName" data-x="${i}" aria-label="${T('lobby.remove', { name: n || i + 1 })}">${icon('close')}</button></div>`).join('')}
    ${btn('addName', T('setup.add'), { off: A.form.names.length >= maxPlayersFor(A.form.rules) })}${error()}`, btn('toRoles', T('setup.toRoles'), { cls: 'main' })),
  roles: () => page(top(T('lobby.roles'), { back: 'names' }), `${matchPicker(A.form.rules, A.form.names.length, singlePlan(), A.form.minutes)}${A.form.rules === 'one' || A.form.narrator === 'app' ? ballotPicker(A.form.ballot) : ''}`,
    btn('startSingle', T('lobby.start'), { cls: 'main', off: singlePlan().problems.length > 0 })),
  join: () => page(top(T('title')), `${langRow()}${scene}<h2>${T('join.title')}</h2>${field('name', T('join.name'), T('join.namePh'), 'maxlength="16"')}
    ${query.get('c') && A.error !== 'badCode' ? '' : field('code', T('join.code'), 'ABCD', 'maxlength="4" autocapitalize="characters" class="code"')}${error()}<p class="dim">${T('join.hint')}</p>
    <button class="link" data-do="sheet" data-x="rules">${T('home.rules')}</button>`, btn('join', A.status === 'connecting' ? T('join.connecting') : T('join.enter'), { cls: 'main', off: A.status === 'connecting' })),
  tutorial() {
    const s = A.tut, v = { players: ['Alba', 'Bruno', 'Carla', 'Dino'].map((name, i) => ({ id: 'abcd'[i], name, alive: s < 5 || i !== 1 })) };
    const pickBruno = () => `${cards(v, { can: ['a', 'b', 'c', 'd'], act: 'tutPick', hot: 'b', marks: { b: T('tut.here') } })}${A.tutHint ? `<p class="error" role="alert">${T('tut.other')}</p>` : ''}`;
    const body = {
      1: () => btn('tut', `${icon('mask', 'emblem')}${T('ctl.reveal')}`, { cls: 'hidden-card' }),
      2: () => pickBruno() + roleCard('seer'),
      3: () => cards(v, { picked: ['b'] }),
      4: () => note(T('news.seen', { name: 'Bruno', role: 'wolf' }), 'private') + pickBruno(),
      5: () => cards(v),
    }[s]();
    return page(top(T('tut.step', { n: s, m: 5 }), { back: s > 1 ? 'tutBack' : 'home' }), `<div class="steps" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</div><p class="lead">${T('tut.s' + s)}</p>${body}`,
      btn(s === 5 ? 'home' : 'tut', T(s === 5 ? 'tut.start' : s === 3 ? 'confirm' : 'next'), { cls: 'main' }));
  },
};
function error() { return A.error ? `<p class="error" role="alert">${esc(find('err.' + A.error) ?? A.error)}</p>` : ''; }

const singlePlan = () => resolve(A.form.rules, A.form.names.length, A.match);
const rulesPicker = (act, now) => `<h2>${T('setup.mode')}</h2>${RULES.map((r) => choice(act, r, now === r, T('setup.' + r), T(`setup.${r}Text`))).join('')}`;
const presetName = (id) => (id === 'custom' ? T('presets.custom') : T('presets.names.' + id));
const chips = (counts) => `<span class="chips">${Object.entries(counts).filter(([, k]) => k).map(([r, k]) => `<i class="${teamOf(r)}">${icon(r)}${k > 1 ? `${k} × ` : ''}${roleName(r)}</i>`).join('')}</span>`;
const chipRow = (list) => `<span class="chips">${list.map((r) => `<i class="${teamOf(r)}">${icon(r)}${roleName(r)}</i>`).join('')}</span>`;
const people = (a, b) => (a === b ? T('rules.exactly', { n: a }) : T('rules.people', { a, b }));
const forHowMany = (rules, id) => { const s = spanOf(rules, id), [a, b] = s[s.length - 1]; return [...s.slice(0, -1).map(([x, y]) => (x === y ? x : `${x}–${y}`)), people(a, b)].join(', '); };
/** The special roles of a match at a glance; the full list opens with a tap. */
const glance = (counts) => `<span class="glance">${Object.keys(counts).filter((r) => counts[r] && !['villager', 'nVillager'].includes(r)).map((r) => `<i class="${teamOf(r)}">${icon(r)}</i>`).join('')}</span>`;
const randomText = (p) => T(p.draw === 'mix' ? 'presets.mixText' : 'presets.random');
const level = (p) => `<i class="level l${p.level}">${T('presets.level' + p.level)}</i>`;
/** Ready-made matches for this many players, plus the hand-made one. */
function matchPicker(rules, n, plan, minutes) {
  const item = (id, sub, more = '', less = '') => `<button class="choice ${plan.preset === id ? 'on' : ''}" aria-pressed="${plan.preset === id}" data-do="preset" data-x="${id}"><b>${presetName(id)}</b><span>${sub}</span>${plan.preset === id ? more : less}</button>`;
  return `<h2>${T('rules.matches', { n })}</h2><p class="dim">${T('setup.' + rules)} · ${people(minFor(rules), maxPlayersFor(rules))}</p><div class="presets">${item('custom', T('presets.customText'))}${plan.preset === 'custom' ? roleEditor(rules, plan, n) : ''}
    ${plan.presets.map((p) => item(p.id, `${level(p)} ${forHowMany(rules, p.id)}`, ...(p.draw ? [`<span>${randomText(p)}</span>`] : [chips(p.roles), glance(p.roles)]))).join('')}</div>
    ${rules === 'one' ? stepper('talkTime', minutes, T('presets.minutes')) : ''}`;
}
const eyesPicker = (now) => `<h2>${T('eyes.title')}</h2><div class="trio">${NIGHTS.map((x) => choice('eyes', x, now === x, T('eyes.' + x), T(`eyes.${x}Text`))).join('')}</div>`;
const ballotPicker = (now) => `<h2>${T('ballot.title')}</h2><div class="trio">${BALLOTS.map((b) => choice('ballot', b, now === b, T('ballot.' + b), T(`ballot.${b}Text`))).join('')}</div>`;
/** Every role of these rules, team by team. Only an impossible match is refused: the rest is advice. */
function roleEditor(rules, plan, n) {
  const one = rules === 'one', ids = roleIds(rules), counts = plan.roles, total = ids.reduce((a, r) => a + counts[r], 0), bad = plan.problems[0];
  const row = (r) => `<div class="row line ${counts[r] ? 'in' : ''}">${icon(r)}<span class="grow"><b>${roleName(r)}</b><small>${T(`role.${r}.short`)}</small></span>
      <button class="round" data-do="setRole" data-x="${r}:-1" aria-label="${T('roleSetup.less')}: ${roleName(r)}" ${counts[r] <= 0 ? 'disabled' : ''}>−</button><b class="num">${counts[r]}</b>
      <button class="round" data-do="setRole" data-x="${r}:1" aria-label="${T('roleSetup.more')}: ${roleName(r)}" ${counts[r] >= maxOf(rules, r, n) ? 'disabled' : ''}>+</button></div>`;
  return `<div class="editor"><div class="tally ${bad ? 'bad' : ''}"><b>${one ? T('one.cards', { n: total, m: n + CENTER }) : T('roleSetup.assigned', { n: total, m: n })}</b>${bad ? `<span role="alert">${T('roleSetup.problems.' + bad)}</span>` : ''}</div>
    ${plan.advice.length ? note(`<h3>${T('roleSetup.advice')}</h3>${plan.advice.map((x) => `<p>${T('roleSetup.tips.' + x.k, x.p)}</p>`).join('')}`, 'event') : ''}
    <p class="dim"><small>${T('roleSetup.filler')}</small></p>
    ${[...new Set(ids.map(teamOf))].map((team) => `<h4 class="${team}">${T('teams.' + team)}</h4>${ids.filter((r) => teamOf(r) === team).map(row).join('')}`).join('')}</div>`;
}

// ---------- lobby ----------
const gameUrl = () => {
  const ip = A.net.addresses.some((a) => a.ip === A.ip) ? A.ip : A.net.addresses[0]?.ip;
  return ip ? `http://${ip}:${A.net.port}/?c=${room.code}` : null;
};
function connectBox() {
  const url = gameUrl(), others = A.net.addresses;
  if (!url) return `${note(T('lobby.noNet'), 'warn')}${btn('sheet', T('lobby.noWifi'), { x: 'net' })}`;
  return `<section class="connect">${A.wifi ? `<div><h3>${T('net.wifiQr')}</h3>${svgQr(wifiCode(A.wifi))}<p>${T('net.network', A.wifi)}<br>${T('net.password', A.wifi)}</p></div>` : ''}
    <div><h3>${T(A.wifi ? 'net.gameQr' : 'lobby.scan')}</h3>${svgQr(url)}<p>${T('lobby.or')} <b class="url">${esc(url.slice(7).split('/')[0])}</b><br>${T('lobby.code')} <b class="big-code">${room.code}</b></p></div></section>
    <p class="dim">${T('lobby.sameNet')}</p>
    ${others.length > 1 ? `<label class="field"><span>${T('lobby.address')}</span><select data-in="ip">${others.map((a) => `<option value="${a.ip}" ${url.includes(`//${a.ip}:`) ? 'selected' : ''}>${T('lobby.kinds.' + a.kind)} · ${a.ip}</option>`).join('')}</select></label>` : ''}
    ${btn('sheet', T('lobby.noWifi'), { x: 'net' })}`;
}
const wifiCode = ({ ssid, pass }) => `WIFI:T:WPA;S:${ssid.replace(/([\\;,:"])/g, '\\$1')};P:${pass.replace(/([\\;,:"])/g, '\\$1')};;`;

function lobby(v) {
  const n = v.players.length, isHost = !!room;
  const list = `<h2>${T('lobby.players', { n })}</h2><div class="cards wide">${v.players.map((p) => `<div class="card still"><span class="face">${esc([...p.name][0]?.toUpperCase())}</span><span class="who"><b>${esc(p.name)}</b><small>${[p.id === v.me?.id && T('you'), p.id === v.hostId && T('host'), p.bot && T('bot'), !p.on && T('offline')].filter(Boolean).join(' · ')}</small></span>
    ${isHost && p.id !== v.hostId ? `<button class="round" data-do="kick" data-x="${p.id}" aria-label="${T('lobby.remove', { name: p.name })}">${icon('close')}</button>` : ''}</div>`).join('')}</div>`;
  if (!isHost) return page(top(T('lobby.title'), { back: 'askLeave' }), `<p class="lead">${T('lobby.wait')}</p><p><b>${T('setup.' + v.opts.rules)}</b> · ${T('rules.exactly', { n })}${v.plan.preset ? ` · ${presetName(v.plan.preset)}` : ''}<br><small class="dim">${v.opts.rules === 'one' ? '' : `${T('eyes.title')} ${T('eyes.' + v.opts.eyes)}<br>`}${T('ballot.title')} ${T('ballot.' + v.opts.ballot)}</small></p>${v.plan.roles ? chips(v.plan.roles) : ''}${list}<button class="link" data-do="sheet" data-x="rules">${T('home.rules')}</button><p class="dim">${T('join.hint')}</p>`);
  const few = n < v.min, many = n > v.max;
  return page(top(T('lobby.title'), { back: 'askClose' }), `<div class="split"><div>${connectBox()}</div><div>${list}${btn('addBot', T('lobby.addBot'))}
    ${rulesPicker('denRules', v.opts.rules)}
    ${few ? note(T('presets.none', { n: v.min })) : many ? '' : matchPicker(v.opts.rules, n, v.plan, v.opts.minutes)}${v.opts.rules === 'one' ? '' : eyesPicker(v.opts.eyes)}${v.opts.narrator === 'app' && !prefs.voice && (v.opts.rules === 'one' || v.opts.eyes === 'closed') ? note(T('eyes.needVoice'), 'warn') : ''}${ballotPicker(v.opts.ballot)}</div></div>`,
  btn('startDen', few ? T('lobby.need', { n: v.min }) : many ? T('setup.many', { n: v.max }) : T('lobby.start'), { cls: 'main', off: room.problems.length > 0 }));
}

// ---------- the game ----------
const DAY = ['dawn', 'day', 'vote', 'lastpick', 'vengeance', 'chain'];
const phaseTitle = (v) => (v.one ? T({ night: 'one.night', day: 'one.day' }[v.phase] ?? 'phase.' + v.phase) : T('phase.' + (v.vote && v.vote.kind !== 'main' ? v.vote.kind : v.phase), { n: v.round }));
const story = (v) => (v.story ? `<p class="story">${esc(storyText(v.story))}</p>` : '');
const newsList = (list) => (list.length ? note(`<h3>${T('task.private')}</h3>${list.map((n) => `<p>${T('news.' + n.k, n.p)}</p>`).join('')}`, 'private') : '');
const outsOf = (v, key) => (v.outs?.length ? `<div class="outs">${v.outs.map((id) => { const p = v.players.find((x) => x.id === id); return `<div class="out"><b>${esc(p.name)}</b><span>${T('out.' + key)}</span><small>${p.role ? roleName(p.role) : T('out.secret')}</small></div>`; }).join('')}</div>` : '');
const claims = (v) => (v.claims?.length ? `<ul class="claims">${v.claims.map((c) => `<li>${T('vote.accuses', { a: nameOf(v, c.from), b: nameOf(v, c.to) })}</li>`).join('')}</ul>` : '');
const ranking = (v) => (!v.result ? '' : !v.result.enough ? note(T('vote.notEnough')) : !v.result.rank ? note(T('vote.hidden'))
  : v.result.rank.length ? `<h3>${T('vote.ranking')}</h3><ol class="rank">${v.result.rank.map((r) => `<li><span class="grow"><b>${esc(nameOf(v, r.id))}</b>${v.result.votes ? `<small>← ${Object.keys(v.result.votes).filter((id) => v.result.votes[id] === r.id).map((id) => esc(nameOf(v, id))).join(', ')}</small>` : ''}</span><span>${r.n === 1 ? T('vote.one') : T('vote.n', { n: r.n })}</span></li>`).join('')}</ol>` : '');

/** What the minion and the masons learn with their card. */
const knows = (list) => list.filter((n) => ['minion', 'masons', 'masonAlone'].includes(n.k)).map((n) => `<p><b>${T('news.' + n.k, n.p)}</b></p>`).join('');
/** The witch: heal the prey, or poison somebody. */
function potionPart(v) {
  const k = v.task, on = !!v.pick?.heal, names = k.prey?.map((id) => nameOf(v, id));
  const heal = !k.heal ? '' : k.prey && !k.prey.length ? note(T('task.noPrey'), 'private')
    : `${k.prey ? note(T('task.attacked', { names }), 'private') : ''}<button class="btn ${on ? 'on' : ''}" aria-pressed="${on}" data-do="heal">${k.prey ? T('task.heal', { names }) : T('task.healBlind')}</button>`;
  return `${heal}${k.targets.length ? `<h3>${T('task.poison')}</h3>${cards(v, { can: k.targets, only: k.targets, picked: v.pick?.t ?? [] })}` : ''}`;
}

const pickAct = (t, extra = {}) => ({ a: 'pick', t, ...extra });

/** Den: whose call it is, and what comes next. */
const turnIcon = (call) => icon(call === 'village' ? 'villager' : call);
const turns = (v) => (!v.night?.calls || v.night.eyes === 'open' ? '' : `<ol class="turns" aria-label="${T('turn.step', { n: v.night.n, m: v.night.of })}">${v.night.calls.map((c, i) => {
  const now = !v.night.rest && i === v.night.n - 1;
  return `<li class="${now ? 'now' : i < v.night.n ? 'past' : ''}" ${now ? 'aria-current="step"' : ''}>${turnIcon(c)}<small>${T('turn.who.' + c)}</small></li>`;
}).join('')}</ol>`);
const answerOf = (v) => (v.pick?.answer ? note(`<p class="lead">${T('news.' + v.pick.answer.k, v.pick.answer.p)}</p>`, 'private') : '');

/** Night with closed eyes, and it is somebody else's call: the screen goes dark. One night is always played like this. */
const asleep = (v) => !table && v?.phase === 'night' && !!v.me && !v.card && (v.one ? !v.task : v.night?.eyes !== 'open' && v.task?.kind === 'wait' && !v.offer);
const shutEyes = () => `<div class="cover">${icon('shut', 'emblem')}<h2>${T('eyes.shut')}</h2><p class="dim">${T('eyes.shutHelp')}</p></div>`;

/** What the player can do at night. */
function nightPart(v) {
  const me = v.me;
  if (!me.alive) return turns(v) + note(T('task.out'));
  return newsList((me.news ?? []).filter((n) => n.k === 'promoted')) + nightTask(v);
}
function nightTask(v) {
  const k = v.task, me = v.me;
  const p = v.pick, picked = p?.t ?? [], pack = me.pack.map((id) => nameOf(v, id));
  const event = v.packEvent ? note(`<h3>${T('ev.' + v.packEvent + '.name')}</h3><p>${T('ev.' + v.packEvent + '.text')}</p>`, 'event') : '';
  const offer = v.offer ? note(`<h3>${T('ev.traitor.name')}</h3><p>${v.offer.yes === null ? T('task.offer') : T(v.offer.yes ? 'task.offerYes' : 'task.offerNo')}</p><div class="two">${btn('offer', T('task.yes'), { x: '1', cls: v.offer.yes === true ? 'on' : '' })}${btn('offer', T('task.no'), { cls: v.offer.yes === false ? 'on' : '' })}</div>`, 'event') : '';
  if (k.kind === 'wait' && !v.offer) return `<h2>${T('turn.pause')}</h2><p class="dim">${T('turn.pauseHelp')}</p>${answerOf(v)}`;
  const mine = turns(v);
  if (k.kind === 'wait') return mine + offer;
  if (k.kind === 'idle') return `${mine}${event}<h2>${T('task.idle')}</h2><p>${T('task.idle_' + k.why)}</p>${pack.length ? `<p class="dim">${T('task.pack', { names: pack })}</p>` : ''}${cards(v, { only: v.players.filter((x) => x.alive).map((x) => x.id) })}`;
  if (!k.targets) return `<h2>${T('task.sleep')}</h2>`;
  if (k.kind === 'brew') return `${mine}${offer}<h2>${T('task.brew')}</h2><p class="dim">${T('task.brewHelp')}</p>${potionPart(v)}`;
  const sniffing = k.sniff && A.mode === 'sniff';
  const marks = {};
  for (const [w, q] of Object.entries(v.packPicks ?? {})) for (const id of q.t) marks[id] = (marks[id] ? marks[id] + ', ' : '') + '← ' + esc(nameOf(v, w)) + (k.bite && q.bite ? ` (${T('task.bite')})` : '');
  if (p?.sniff && !sniffing) marks[p.sniff] = (marks[p.sniff] ?? '') + ' ' + T('task.sniff');
  // with open eyes every screen shows the same people, so that a glance at the neighbour's says little
  const shown = v.night?.eyes === 'open' && k.kind !== 'consult' ? v.players.filter((x) => x.alive).map((x) => x.id) : k.targets;
  const kindSwitch = k.bite ? `<div class="two">${btn('bite', T('task.kill'), { cls: !A.bite ? 'on' : '' })}${btn('bite', T('task.bite'), { x: '1', cls: A.bite ? 'on' : '' })}</div>`
    : k.sniff ? `<div class="two">${btn('mode', T('task.prey'), { x: 'prey', cls: sniffing ? '' : 'on' })}${btn('mode', T('task.sniff'), { x: 'sniff', cls: sniffing ? 'on' : '' })}</div>` : '';
  return `${mine}${event}${offer}<h2>${T('task.' + (k.kind === 'hunt' && k.n === 2 ? 'hunt2' : k.kind))}</h2><p class="dim">${T(`task.${k.kind}Help`)}${pack.length ? ` ${T('task.pack', { names: pack })}` : ''}</p>${kindSwitch}${answerOf(v)}
    ${cards(v, { can: p?.done ? [] : shown, only: shown, picked: sniffing ? [p?.sniff] : picked, marks })}
    ${k.confirm && !p?.done ? btn('confirmPick', picked.length ? `${T('confirm')}: ${esc(nameOf(v, picked[0]))}` : T('task.chooseFirst'), { cls: 'main', off: !picked.length }) : ''}`;
}

function votePart(v) {
  const q = v.vote, can = q.voters.includes(v.me?.id) && v.me.alive ? q.candidates.filter((id) => id !== v.me.id) : [];
  const marks = {};
  for (const [from, to] of Object.entries(q.votes ?? {})) marks[to] = (marks[to] ? marks[to] + ', ' : '') + esc(nameOf(v, from));
  for (const id of Object.keys(marks)) marks[id] = '← ' + marks[id];
  return `<h2>${T(q.slots > 1 ? 'vote.titleTwo' : 'vote.title')}</h2><p class="dim">${can.length ? T(v.mode === 'pass' ? 'pass.voteSecret' : q.secret ? 'vote.secret' : 'vote.open') : T('vote.out')}
    ${v.mode === 'pass' ? '' : `<br>${T('vote.count', { n: q.done, m: q.voters.length, k: q.need })}`}</p>${claims(v)}${cards(v, { can, only: q.candidates, picked: [v.myVote], marks })}`;
}

function eventCard(v, foot) {
  const e = EVENTS[v.card];
  return `<div class="overlay"><div class="big-card ${e.twist ? 'twist' : ''}" role="dialog" aria-label="${T(`ev.${v.card}.name`)}">${icon('event', 'emblem')}<small>${T(e.twist ? 'twistTag' : 'eventTag')}</small><h2>${T(`ev.${v.card}.name`)}</h2><p>${T(`ev.${v.card}.text`)}</p>${timerBar(v)}${foot}</div></div>`;
}

/** Middle of the screen for any phase, from one player's point of view. */
function gamePart(v) {
  if (v.one && v.phase !== 'deal') return onePart(v);
  const me = v.me;
  switch (v.phase) {
    case 'deal': return A.revealed || table
      ? `${roleCard(me.role, (me.pack.length ? `<p><b>${T('task.pack', { names: me.pack.map((id) => nameOf(v, id)) })}</b></p>` : '') + (v.one ? '' : knows(me.news)))}${v.one ? inPlay(v) : ''}${me.acked ? note(T('ctl.waitAll')) : table ? '' : btn('ack', T('ctl.ack'), { cls: 'main' })}`
      : `${btn('reveal', `${icon('mask', 'emblem')}<b>${esc(me.name)}</b>${T('ctl.reveal')}`, { cls: 'hidden-card' })}${me.acked ? note(T('ctl.waitAll')) : ''}`;
    case 'night': return nightPart(v);
    case 'dawn': return `${v.note ? note(`<h3>${T(`ev.${v.note}.name`)}</h3><p>${T(`ev.${v.note}.text`)}</p>`, 'event') : ''}${v.outs.length ? outsOf(v, 'night') : ''}${v.favour ? note(T('gift.others'), 'event') : ''}
      ${v.gift && v.gift.chosen === null ? note(`<h3>${T('gift.title')}</h3><p>${T('gift.text')}</p><div class="two">${[0, 1].map((i) => btn('gift', `${icon('mask', 'emblem')}${T('gift.card', { n: i + 1 })}`, { x: i, cls: 'hidden-card' })).join('')}</div>`, 'private') : ''}
      ${newsList(me?.news ?? [])}${cards(v)}`;
    case 'day': return `<p class="talk">${T('ctl.talk')}</p>${v.event ? note(`<h3>${T(`ev.${v.event}.name`)}</h3><p>${T(`ev.${v.event}.text`)}</p>`, 'event') : ''}${newsList(me?.news ?? [])}${claims(v)}${cards(v)}`;
    case 'vote': return votePart(v);
    case 'lastpick': return me?.id === v.accused && me.alive
      ? `<h2>${T('choose.last')}</h2>${cards(v, { can: v.players.filter((p) => p.alive && p.id !== me.id).map((p) => p.id), only: v.players.filter((p) => p.alive).map((p) => p.id), picked: v.choice })}${btn('lastOk', T('confirm'), { cls: 'main', off: v.choice.length !== 2 })}`
      : `<p class="lead">${T('choose.lastWait', { name: nameOf(v, v.accused) })}</p>${cards(v)}`;
    case 'vengeance': return me?.id === v.accused
      ? `<h2>${T('choose.vengeance')}</h2>${cards(v, { can: v.players.filter((p) => p.alive).map((p) => p.id), only: v.players.filter((p) => p.alive).map((p) => p.id), picked: A.sel })}${btn('vengeOk', A.sel.length ? `${T('confirm')}: ${esc(nameOf(v, A.sel[0]))}` : T('task.chooseFirst'), { cls: 'main', off: !A.sel.length })}`
      : `<p class="lead">${T('choose.lastWait', { name: nameOf(v, v.accused) })}</p>${cards(v)}`;
    case 'chain': {
      const mine = me?.id === v.chain.turn, alive = v.players.filter((p) => p.alive).map((p) => p.id);
      return `<h2>${mine ? T('choose.chain') : T('choose.chainWait', { name: nameOf(v, v.chain.turn) })}</h2><p class="dim">${v.chain.last > 1 ? T('choose.chainLast', { n: v.chain.last }) : T('choose.chainLast1')}</p>
        ${cards(v, { only: alive, can: mine ? alive.filter((id) => !v.chain.saved.includes(id)) : [], picked: v.chain.saved, marks: Object.fromEntries(v.chain.saved.map((id) => [id, T('choose.safe')])) })}`;
    }
    case 'dusk': return `${v.outs.length ? outsOf(v, 'day') : `<p class="lead">${T('out.none')}</p>`}${(v.spared ?? []).map((id) => note(T('diary.spared', { name: nameOf(v, id) }), 'event')).join('')}${ranking(v)}${cards(v)}`;
    case 'end': return `<h2 class="winner ${v.winner}">${T('end.' + v.winner)}</h2>${v.outs?.length && v.result ? outsOf(v, 'day') : ''}
      <div class="list">${[...v.players].sort((a, b) => ROLE_IDS.indexOf(a.role) - ROLE_IDS.indexOf(b.role)).map((p) => `<div class="row line ${teamOf(p.role) === 'wolves' ? 'wolfish' : ''}">${icon(p.role)}<span class="grow"><b>${esc(p.name)}</b><small>${p.alive ? T('end.survived') : T('dead')}${p.was ? ` · ${T('end.was', { role: p.was })}` : ''}</small></span><b>${roleName(p.role)}</b></div>`).join('')}</div>`;
    default: return '';
  }
}

// ---------- one night ----------
const tokenName = (id) => T('news.n_token_' + id).split(':')[0];
const inPlay = (v, open) => `<details ${open ? 'open' : ''}><summary>${T('one.inPlay')}</summary>${v.counts ? chips(v.counts) : `<p>${T('one.unknown')}</p>`}</details>`;
const centerCards = (can, picked, act) => `<h3>${T('one.centerTitle')}</h3><div class="cards three">${['c0', 'c1', 'c2'].map((c, i) => {
  const body = `<span class="face">${i + 1}</span><span class="who"><b>${T('one.center', { n: i + 1 })}</b></span>`;
  return can.includes(c) ? `<button class="card ${picked.includes(c) ? 'on' : ''}" aria-pressed="${picked.includes(c)}" data-do="${act}" data-x="${c}">${body}</button>` : `<div class="card still">${body}</div>`;
}).join('')}</div>`;
const saidList = (v) => {
  const list = v.players.filter((p) => p.claim).map((p) => `<li>${p.claim.say.length ? T('one.says', { name: p.name, role: p.claim.role, what: p.claim.say.map((n) => t('news.' + n.k, n.p)).join(' ') }) : T('one.claims', { name: p.name, role: p.claim.role })}</li>`);
  return list.length ? `<ul class="claims">${list.join('')}</ul>` : '';
};
function oneNight(v) {
  const place = `${placeOf(v)}${v.task?.kind}${v.task?.more}${v.task?.done}`, ids = v.players.map((p) => p.id);
  if (A.selAt !== place) { A.selAt = place; A.sel = []; }
  const step = `<p class="dim">${v.night.n ? T('one.step', { n: v.night.n, m: v.night.of }) : ''}</p>`, news = newsList(v.me?.news ?? []);
  if (table && !v.task) return `<div class="cover">${icon('mask', 'emblem')}<h2>${T('one.closed')}</h2></div>`;
  if (!v.task) return shutEyes();
  const k = v.task, center = k.targets.some((x) => /^c\d$/.test(x)), people = k.targets.some((x) => ids.includes(x)), more = k.more && find(`one.ask.${k.kind}More`) ? 'More' : '';
  if (k.done) return `${step}<h2>${T('one.awake')}: ${roleName(k.role)}</h2>${news}`;
  return `${step}<h2>${T('one.awake')}: ${roleName(k.role)}</h2>${k.more || v.me.news.length ? news : ''}<p class="lead">${T(`one.ask.${k.kind}${more}`)}</p>
    ${people ? cards(v, { can: k.targets, picked: A.sel, act: 'oneSel' }) : ''}${center ? centerCards(k.targets, A.sel, 'oneSel') : ''}
    ${k.kind === 'nIdiot' ? `<div class="two">${['left', 'right'].map((x) => btn('oneSel', T('one.' + x), { x, cls: A.sel.includes(x) ? 'on' : '' })).join('')}</div>` : ''}
    ${btn('oneOk', T(A.sel.length === k.n ? 'confirm' : 'task.chooseFirst'), { cls: 'main', off: A.sel.length !== k.n })}${k.must ? '' : btn('oneSkip', T(k.more ? 'one.stop' : 'one.skip'))}`;
}
function onePart(v) {
  const me = v.me, shown = (p) => (p.claim ? T('one.claims', { name: p.name, role: p.claim.role }) : null);
  switch (v.phase) {
    case 'night': return oneNight(v);
    case 'day': return `<p class="talk">${T('ctl.talk')}</p>${newsList(me?.news ?? [])}${me ? `<p class="dim">${T('one.changed')}</p>${btn('sheet', T('one.claim'), { x: 'claim' })}` : ''}${saidList(v)}${cards(v)}${inPlay(v)}`;
    case 'vote': return `<h2>${T('one.vote')}</h2><p class="dim">${T(v.ballot === 'open' ? 'one.voteHelp' : 'vote.secret')}${table ? '' : `<br>${T('one.voted', { n: v.vote.done, m: v.vote.of })}`}</p>
      ${cards(v, { can: v.players.filter((p) => p.id !== me?.id).map((p) => p.id), only: v.players.filter((p) => p.id !== me?.id).map((p) => p.id), picked: [v.myVote], marks: Object.fromEntries(v.players.filter(shown).map((p) => [p.id, roleName(p.claim.role)])) })}`;
    case 'end': {
      const r = v.result, mine = me ? `<p class="lead center"><b>${T(me.won ? 'one.youWin' : 'one.youLose')}</b></p>` : '';
      return `<h2 class="winner ${v.winner}">${T('one.winner.' + v.winner)}</h2>${mine}
        ${r.dead.length ? `<div class="outs">${r.dead.map((id) => `<div class="out"><b>${esc(nameOf(v, id))}</b><span>${T('one.dead')}</span><small>${roleName(r.role[id])}</small></div>`).join('')}</div>` : `<p class="lead center">${T('one.nobody')}</p>`}
        ${r.saved.length ? note(T('one.saved', { names: r.saved.map((id) => nameOf(v, id)) })) : ''}
        <div class="list">${v.players.map((p) => `<div class="row line ${NIGHT[p.role].wolf ? 'wolfish' : ''}">${icon(p.role)}<span class="grow"><b>${esc(p.name)}</b>${r.won.includes(p.id) ? ` · ${T('one.wins')}` : ''}<small>${[p.first !== p.role && T('one.started', { role: p.first }), p.tokenId && tokenName(p.tokenId), r.votes && (r.votes[p.id] ? T('one.votedFor', { name: nameOf(v, r.votes[p.id]) }) : T('one.noVote')), r.got && (r.got[p.id] === 1 ? T('vote.one') : T('vote.n', { n: r.got[p.id] }))].filter(Boolean).join(' · ')}</small></span><b>${roleName(p.role)}</b></div>`).join('')}</div>
        <h3>${T('one.centerTitle')}</h3>${chipRow(v.center)}`;
    }
    default: return '';
  }
}
function oneOverview(v) {
  const { roles, first, center } = v.narrator;
  return `<div class="list">${v.players.map((p) => `<div class="row line ${NIGHT[roles[p.id]].wolf ? 'wolfish' : ''}">${icon(roles[p.id])}<span class="grow"><b>${esc(p.name)}</b>${first[p.id] !== roles[p.id] ? `<small>${T('one.started', { role: first[p.id] })}</small>` : ''}</span><b>${roleName(roles[p.id])}</b></div>`).join('')}</div>
    <h3>${T('one.centerTitle')}</h3>${chipRow(center)}`;
}

const NEXT_LABEL = (v) => ({ dawn: v.shot ? 'phase.vengeance' : 'ctl.toDay', day: v.event === 'truce' ? 'ctl.toDusk' : v.event === 'chain' ? 'ctl.toChain' : 'ctl.toVote', dusk: 'ctl.toNight', night: 'ctl.closeNight', vote: 'ctl.closeVote', first: 'ctl.toNight' }[v.phase]);
/** Buttons that move the game on, for whoever leads it. */
function lead(v) {
  if (v.phase === 'end') return `${btn('again', T('ctl.again'), { cls: 'main' })}${btn('quit', T('ctl.quit'))}`;
  if (v.night?.calls) return v.narrator ? btn('next', T('turn.next'), { cls: 'main', off: !v.ready }) : ''; // only a person who tells the story may hurry
  const label = NEXT_LABEL(v);
  if (!label || (v.one && v.phase === 'night')) return ''; // the calls follow the clock
  const locked = ['night', 'vote'].includes(v.phase) && !v.ready;
  return `${v.phase === 'day' ? btn('more', T('ctl.more')) : ''}${btn('next', T(label), { cls: 'main', off: locked })}`;
}

function denGame(v) {
  const isHost = !!room, narrating = !!v.narrator;
  const right = `${v.me ? `<button class="round" data-do="sheet" data-x="role" aria-label="${T('ctl.role')}">${icon('mask')}</button>` : ''}<button class="round" data-do="sheet" data-x="diary" aria-label="${T('ctl.diary')}">${icon('book')}</button>`;
  const head = top(phaseTitle(v), { back: v.phase === 'end' ? null : isHost ? 'askClose' : 'askLeave', right });
  if (v.card) return head + eventCard(v, isHost ? btn('next', T('go'), { cls: 'main' }) : '');
  const body = narrating ? `<div class="read"><small>${T('nar.read')}</small>${story(v)}</div>${narratorPart(v)}` : `${story(v)}${asleep(v) ? shutEyes() : gamePart(v)}`;
  const foot = isHost ? lead(v) : ['dawn', 'dusk', 'end'].includes(v.phase) ? `<p class="dim">${T('ctl.waitHost')}</p>` : '';
  return page(head, (A.status === 'lost' ? note(T('join.lost'), 'warn') : '') + timerBar(v) + body, foot);
}

// ---------- human narrator ----------
function overview(v) {
  if (v.one) return oneOverview(v);
  const r = v.narrator.roles, alive = v.players.filter((p) => p.alive), w = alive.filter((p) => r[p.id] === 'wolf').length;
  return `<div class="score"><div><b>${w}</b>${T('nar.wolvesLeft')}</div><div><b>${alive.length - w}</b>${T('nar.othersLeft')}</div></div>
    <div class="list">${ROLE_IDS.flatMap((role) => v.players.filter((p) => r[p.id] === role)).map((p) => `<div class="row line ${p.alive ? '' : 'dead'} ${r[p.id] === 'wolf' ? 'wolfish' : ''}">${icon(r[p.id])}<b class="grow">${esc(p.name)}</b><span>${roleName(r[p.id])}${p.alive ? '' : ` · ${T('dead')}`}</span></div>`).join('')}</div>
    ${v.narrator.pairs.map(([a, b]) => `<p>${T('nar.lovers', { a: nameOf(v, a), b: nameOf(v, b) })}</p>`).join('')}`;
}
const privateNews = (v) => {
  const items = Object.entries(v.narrator.news).flatMap(([id, list]) => list.map((n) => `<p><b>${esc(nameOf(v, id))}</b>: ${T('news.' + n.k, n.p)}</p>`));
  return items.length ? note(`<h3>${T('nar.private')}</h3>${items.join('')}`, 'private') : '';
};
/** Den led by a person: everybody acts on their own device, the host sees everything. */
function narratorPart(v) {
  if (v.phase === 'end') return gamePart(v);
  if (v.one) return `${v.phase === 'night' ? `<p class="dim">${T('one.step', { n: v.night.n, m: v.night.of })}</p>` : v.phase === 'deal' ? note(T('ctl.waitAll')) : ''}${v.phase === 'day' ? saidList(v) : ''}${cards(v)}<details><summary>${T('nar.overview')} · ${T('nar.secret')}</summary>${overview(v)}</details>`;
  const doing = (p) => room.game.viewFor(p.id), chose = (p) => { const { pick } = doing(p); return !!(pick?.t.length || pick?.heal); };
  const chosen = v.narrator.picks ? `<h3>${T('nar.everyone')}</h3><div class="list">${v.players.filter((p) => p.alive && doing(p).task?.targets).map((p) => `<div class="row line"><b class="grow">${esc(p.name)}</b><span class="dim">${T(chose(p) ? 'nar.ready' : 'nar.waiting')}</span></div>`).join('')}</div>` : '';
  const ev = v.narrator.event && ['night', 'day'].includes(v.phase) ? note(`<h3>${T(`ev.${v.narrator.event}.name`)}</h3><p>${T(`ev.${v.narrator.event}.text`)}</p>`, 'event') : '';
  const mid = v.phase === 'night' ? turns(v) + (v.night?.rest ? '' : chosen) : v.phase === 'deal' ? note(T('ctl.waitAll')) : gamePart(v);
  return `${ev}${mid}<details><summary>${T('nar.overview')} · ${T('nar.secret')}</summary>${overview(v)}${privateNews(v)}</details>`;
}

// ---------- one device ----------
const MIN_TURN = 4000;
const g = () => table.game;
const queueFor = () => {
  const s = g().s;
  if (s.phase === 'deal') return s.players.map((p) => p.id);
  if (s.one) return s.phase === 'vote' ? s.players.map((p) => p.id) : []; // at night the device stays in the middle
  if (s.phase === 'night' && table.kind === 'pass') return g().alive.map((p) => p.id);
  if (s.phase === 'vote' && table.kind === 'pass') return [...s.vote.voters];
  return [];
};
/** Starts a new round of turns whenever the game enters a new phase. */
function sync() {
  const s = g().s;
  if (table.seq === s.seq) return;
  table.seq = s.seq;
  Object.assign(table, { queue: s.card ? [] : queueFor(), stage: 'cover', step: 0, counts: {}, news: false });
  Object.assign(A, { sel: [], mode: 'prey', bite: false, revealed: false });
}
const hasNews = () => g().s.phase === 'dawn' && !['shot', 'noShot'].includes(g().s.story.k) && (Object.keys(g().s.news).some((id) => g().p(id).alive) || g().s.suspect);

function chosenEnough(v) {
  if (v.phase === 'night') {
    if (v.offer && v.offer.yes === null) return false;
    if (!v.task.targets || v.task.optional) return true;
    const n = v.pick?.t.length ?? 0;
    return v.task.confirm ? !!v.pick?.done : n >= Math.min(v.task.n, v.task.targets.length);
  }
  if (v.phase === 'vote') return !!v.myVote;
  if (v.phase === 'dawn') return !v.gift || v.gift.chosen !== null;
  return true;
}
function passTurn() {
  const id = table.queue[0], name = g().p(id).name;
  const quit = { back: 'askQuit' };
  if (table.stage === 'cover') {
    return page(top(T('title'), quit), `<div class="cover">${icon('mask', 'emblem')}<p>${T('pass.give')}</p><h2 class="huge">${esc(name)}</h2></div>`, btn('iam', T('pass.iam', { name }), { cls: 'main' }));
  }
  const v = g().viewFor(id), ok = chosenEnough(v), waiting = Date.now() - table.at < MIN_TURN;
  const inner = v.one && v.phase === 'day' ? `<h2>${T('one.token')}</h2>${newsList(v.me.news.filter((n) => n.k.startsWith('n_token_')))}` : v.phase === 'dawn' ? `<h2>${T('pass.news')}</h2>${v.gift && v.gift.chosen === null ? note(`<h3>${T('gift.title')}</h3><p>${T('gift.text')}</p><div class="two">${[0, 1].map((i) => btn('gift', T('gift.card', { n: i + 1 }), { x: i, cls: 'hidden-card' })).join('')}</div>`, 'private') : ''}${v.me.news.length ? newsList(v.me.news) : note(T('pass.noNews'))}` : gamePart(v);
  const right = v.phase === 'deal' || v.one ? '' : `<button class="round" data-do="sheet" data-x="role" aria-label="${T('ctl.role')}">${icon('mask')}</button>`;
  return page(top(esc(name), { ...quit, right }), inner, btn('turnDone', T(!ok ? 'pass.choose' : waiting ? 'pass.wait' : 'done'), { cls: 'main', off: !ok || waiting }));
}
function passScreen() {
  const s = g().s;
  if (table.queue.length) return passTurn();
  const actor = { chain: s.chain?.turn, lastpick: s.accused, vengeance: s.accused }[s.phase];
  const v = s.one ? g().tableView() : { ...g().publicView(), choice: s.choice };
  if (actor) v.me = { id: actor, name: g().p(actor).name, alive: s.phase !== 'vengeance', news: [], pack: [] };
  const head = top(phaseTitle(v), { back: v.phase === 'end' ? null : 'askQuit', right: `<button class="round" data-do="sheet" data-x="diary" aria-label="${T('ctl.diary')}">${icon('book')}</button>` });
  if (v.card) return head + eventCard(v, btn('next', T('go'), { cls: 'main' }));
  if (s.one) return page(head, timerBar(v) + story(v) + gamePart(v), `${s.phase === 'day' && Object.keys(s.tokens).length ? btn('tokenRound', T('one.tokenNews')) : ''}${lead(v)}`);
  const foot = s.phase === 'dawn' && hasNews() && !table.news ? btn('newsRound', T('pass.news'), { cls: 'main' })
    : s.phase === 'vengeance' ? btn('next', T('choose.vengeanceNo')) : lead(v);
  return page(head, timerBar(v) + story(v) + gamePart(v), foot);
}

const read = (key, p) => `<div class="read"><small>${T('nar.read')}</small><p class="story">${T(key, p)}</p></div>`;
const stepper = (act, value, label) => `<div class="row line"><b class="grow">${label}</b><button class="round" data-do="${act}" data-x="-1" aria-label="${T('roleSetup.less')}: ${label}">−</button><b class="num">${value}</b><button class="round" data-do="${act}" data-x="1" aria-label="${T('roleSetup.more')}: ${label}">+</button></div>`;
function narratorScreen() {
  const s = g().s;
  if (table.queue.length) return passTurn();
  const v = g().narratorView(), head = top(phaseTitle(v), { back: s.phase === 'end' ? null : 'askQuit', right: `<button class="round" data-do="sheet" data-x="overview" aria-label="${T('nar.overview')}">${icon('mask')}</button><button class="round" data-do="sheet" data-x="diary" aria-label="${T('ctl.diary')}">${icon('book')}</button>` });
  const opening = `<div class="read"><small>${T('nar.read')}</small>${story(v)}</div>`;
  if (v.card) return head + eventCard(v, btn('next', T('go'), { cls: 'main' }));
  const alive = v.players.filter((p) => p.alive).map((p) => p.id);
  switch (s.phase) {
    case 'deal': return page(head, note(T('nar.giveBack')), btn('next', T('lobby.start'), { cls: 'main' }));
    case 'first': {
      const cupid = v.narrator.cupids.find((c) => !c.done);
      if (!cupid) return page(head, read('nar.sleep_cupid') + overview(v), btn('next', T('ctl.toNight'), { cls: 'main' }));
      return page(head, `${opening}${read('nar.wake_cupid')}${note(T('nar.awake', { names: [nameOf(v, cupid.id)] }), 'private')}${cards(v, { only: alive.filter((id) => id !== cupid.id), can: alive, picked: A.sel, act: 'sel2' })}`, btn('lovers', T('confirm'), { cls: 'main', x: cupid.id, off: A.sel.length !== 2 }));
    }
    case 'night': return narratorNight(v, head, opening);
    case 'dawn': return page(head, `${opening}${v.note ? note(`<h3>${T(`ev.${v.note}.name`)}</h3><p>${T(`ev.${v.note}.text`)}</p>`, 'event') : ''}${outsOf(v, 'night')}${privateNews(v)}`, lead(v));
    case 'day': return page(head, table.talking
      ? `${timerBar(v)}${opening}${v.event ? note(`<h3>${T(`ev.${v.event}.name`)}</h3><p>${T(`ev.${v.event}.text`)}</p>`, 'event') : ''}${v.narrator.witness ? note(T('nar.tell', { name: nameOf(v, v.narrator.witness.id), other: v.narrator.witness.name }), 'private') : ''}${cards(v)}`
      : `${stepper('minutes', table.minutes, T('nar.minutes'))}${['truce', 'chain', 'double'].includes(v.event) ? '' : stepper('outs', table.outs, T('nar.outs'))}`,
    table.talking ? lead(v) : btn('talk', T('nar.startTalk'), { cls: 'main' }));
    case 'vote': {
      const mayors = v.players.filter((p) => p.alive && v.narrator.roles[p.id] === 'mayor' && v.vote.voters.includes(p.id)).map((p) => p.name);
      return page(head, `${opening}${v.vote.kind === 'main' ? read('nar.count3') : ''}<h2>${T('nar.enterVotes')}</h2>${mayors.length ? note(T('nar.mayorTip', { names: mayors }), 'private') : ''}
        <div class="list">${v.vote.candidates.map((id) => stepper('count:' + id, table.counts[id] ?? 0, esc(nameOf(v, id)))).join('')}</div>`, btn('countVotes', T('nar.endVote'), { cls: 'main' }));
    }
    case 'lastpick': case 'vengeance': case 'chain': {
      const actor = s.phase === 'chain' ? s.chain.turn : s.accused;
      const w = { ...v, choice: s.choice, me: { id: actor, alive: s.phase !== 'vengeance', news: [], pack: [] } };
      return page(head, opening + gamePart(w), s.phase === 'vengeance' ? btn('next', T('choose.vengeanceNo')) : '');
    }
    default: return page(head, opening + gamePart(v), lead(v));
  }
}
function narratorNight(v, head, opening) {
  const steps = v.narrator.steps, i = Math.min(table.step, steps.length - 1), st = steps[i];
  const w = { ...v, me: { id: st.ids[0], alive: true, pack: [], news: [] }, task: st.task, pick: g().s.night.picks[st.ids[0]] ?? null, packPicks: {}, packEvent: null };
  const names = st.ids.map((id) => nameOf(v, id)), ev = st.role === 'wolf' && !['traitor', 'immunity'].includes(v.narrator.event) ? v.narrator.event : null;
  const body = st.dead ? note(T('nar.deadRole'), 'private')
    : st.role === 'traitor' ? note(`<p>${T('nar.traitorHelp', { name: names[0] })}</p><div class="two">${btn('offer', T('task.yes'), { x: '1', cls: g().s.night.offer.yes === true ? 'on' : '' })}${btn('offer', T('task.no'), { cls: g().s.night.offer.yes === false ? 'on' : '' })}</div>`, 'private')
      : `${note(`<h3>${T('nar.secret')}</h3><p>${T('nar.awake', { names })}</p>${ev ? `<p><b>${T(`ev.${ev}.name`)}</b>: ${ev === 'lonewolf' ? T('nar.lonewolfHelp', { name: names[0] }) : T(`ev.${ev}.text`)}</p>` : ''}`, 'private')}${nightPart(w)}`;
  const last = i === steps.length - 1;
  const need = !st.dead && (st.role === 'traitor' ? g().s.night.offer.yes === null : st.task.confirm && w.pick?.t.length && !w.pick.done);
  const empty = !st.dead && st.task?.targets && !w.pick?.t.length && !w.pick?.heal;
  return page(head, `<p class="dim">${T('nar.step', { n: i + 1, m: steps.length })}</p>${i === 0 ? opening + privateNews(v) : ''}${read('nar.wake_' + st.role)}${body}${read('nar.sleep_' + st.role)}`,
    `${i > 0 ? btn('step', T('back'), { x: -1 }) : ''}${btn(last ? 'endNight' : 'step', empty ? T('nar.skipStep') : T(last ? 'ctl.closeNight' : 'next'), { x: 1, cls: empty ? '' : 'main', off: need })}`);
}

// ---------- sheets ----------
const rulesNow = () => (table ? (g().s.one ? 'one' : 'classic') : room ? room.opts.rules : A.view ? (A.view.one ? 'one' : A.view.opts?.rules ?? 'classic') : ['names', 'roles'].includes(A.screen) ? A.form.rules : null);
const peopleNow = () => (table ? g().s.players.length : (room ? room.members : A.view?.players)?.length) ?? (A.screen === 'roles' ? A.form.names.length : 6);
/** How many players the rulebook shows matches for, within what these rules allow. */
const rulesCount = () => { const r = A.tab === 'one' ? 'one' : 'classic'; return Math.min(maxPlayersFor(r), Math.max(minFor(r), A.rulesN || 6)); };
const part = (id, title, html) => `<section id="part-${id}"><h3>${title}</h3>${html}</section>`;
const paragraphs = (list) => list.map((p) => `<p>${esc(p)}</p>`).join('');
const chapter = (id) => { const [title, list] = find('rules.' + id); return part(id, esc(title), paragraphs(list)); };
const roleTiles = (ids) => [...new Set(ids.map(teamOf))].map((team) => `<h4>${T('teams.' + team)}</h4><div class="tiles">${ids.filter((r) => teamOf(r) === team).map((r) => `<details class="tile ${team}"><summary>${icon(r)}<span><b>${roleName(r)}</b><small>${T(`role.${r}.short`)}</small></span></summary><p>${T(`role.${r}.long`)}</p></details>`).join('')}</div>`).join('');
const order = (items) => `<ol class="order">${items.map(([pic, name, sec]) => `<li>${pic}<b>${name}</b><small>${T('rules.seconds', { n: sec })}</small></li>`).join('')}</ol>`;
function matchList(rules) {
  const n = rulesCount();
  return `${stepper('rulesN', n, T('rules.howMany'))}<div class="matches">${presetsFor(rules, n).map((p) => `<article><header><b>${presetName(p.id)}</b>${level(p)}</header><small>${forHowMany(rules, p.id)}</small>${p.draw ? `<p>${randomText(p)}</p>` : chips(p.roles)}</article>`).join('')}</div>`;
}
const TABS = {
  start: () => `<h3>${T('rules.which')}</h3><div class="trio">${RULES.map((r) => `<button class="choice" data-do="rulesTab" data-x="${r === 'one' ? 'one' : 'classic'}"><b>${T('setup.' + r)}</b><span class="count">${people(minFor(r), maxPlayersFor(r))}</span><span>${esc(t(`setup.${r}Text`).replace(/^[^.]*\. /, ''))}</span></button>`).join('')}</div>
    ${chapter('connect')}${chapter('bots')}${chapter('tips')}`,
  classic: () => `${facts([[T('setup.classic'), people(minFor('classic'), maxPlayersFor('classic'))], [T('setup.twisted'), people(minFor('twisted'), maxPlayersFor('twisted'))]])}
    ${jumps([['night', find('rules.night')[0]], ['day', find('rules.day')[0]], ['roles', t('rules.roles')], ['matches', t('rules.matches', { n: rulesCount() })], ['events', t('rules.events')]])}
    ${part('goal', T('rules.goal'), `<div class="pair"><div class="note"><h4>${T('teams.village')}</h4><p>${T('rules.goalVillage')}</p></div><div class="note wolfside"><h4>${T('teams.wolves')}</h4><p>${T('rules.goalWolves')}</p></div></div><p>${T('rules.goalNote')}</p>`)}
    ${chapter('night')}${part('order', T('rules.order'), order(Object.entries(TURNS).map(([c, sec]) => [turnIcon(c), T('turn.who.' + c), sec])))}
    ${chapter('day')}${part('roles', T('rules.roles'), roleTiles(ROLE_IDS))}${part('matches', T('rules.matches', { n: rulesCount() }), matchList('classic'))}
    ${part('events', T('rules.events'), `<p class="dim">${T('rules.eventsIntro')}</p>${['night', 'dawn', 'day', 'postvote', 'dusk'].map((s) => `<h4>${T('slot.' + s)}</h4><div class="tiles">${Object.entries(EVENTS).filter(([, e]) => e.slot === s).map(([id, e]) => `<div class="tile plain"><b>${T(`ev.${id}.name`)}</b><p>${T(`ev.${id}.text`)}</p>${e.turn ? `<small>${T('turnTag')}</small>` : ''}</div>`).join('')}</div>`).join('')}`)}`,
  one: () => `${facts([[T('setup.one'), people(minFor('one'), maxPlayersFor('one'))]])}
    ${jumps([['play', t('one.title')], ['order', t('rules.order')], ['roles', t('rules.roles')], ['matches', t('rules.matches', { n: rulesCount() })], ['tokens', t('one.artifacts')]])}
    ${part('play', T('one.title'), `<ol class="numbered">${find('one.rules').map((p) => `<li>${esc(p)}</li>`).join('')}</ol>`)}
    ${part('order', T('rules.order'), order(CALLS.map((c) => [icon(c.role), roleName(c.role), c.sec])))}
    ${part('roles', T('one.rolesTitle'), roleTiles(NIGHT_IDS))}${part('matches', T('rules.matches', { n: rulesCount() }), matchList('one'))}
    ${part('tokens', T('one.artifacts'), `<p>${T('one.artifactsIntro')}</p><div class="tiles">${Object.keys(ARTIFACTS).map((a) => `<div class="tile plain"><p>${T('news.n_token_' + a)}</p></div>`).join('')}</div>`)}`,
};
const facts = (list) => `<div class="facts">${list.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>`;
const jumps = (list) => `<div class="jumps">${list.map(([id, title]) => `<button data-do="jump" data-x="${id}">${esc(title)}</button>`).join('')}</div>`;
const onOff = (key, title, text, more = '') => `<div class="setting"><button class="switch" role="switch" aria-checked="${prefs[key]}" data-do="pref" data-x="${key}"><span class="grow"><b>${title}</b><small>${text}</small></span><i></i></button>${prefs[key] ? more : ''}</div>`;
const volume = (key, what) => `<input type="range" min="5" max="100" step="5" value="${Math.round(prefs[key] * 100)}" data-in="vol-${key}" aria-label="${T('settings.volume', { what })}">`;
const sheets = {
  settings() {
    const list = voices(), said = { ok: 'ok', none: 'none', failed: 'failed', blocked: 'blocked' }[voiceState];
    return `<h2>${T('settings.title')}</h2><p class="dim">${T('settings.note')}</p>
      <h3>${T('settings.lang')}</h3>${langRow()}
      <h3>${T('settings.sound')}</h3>
      ${onOff('voice', T('settings.voice'), T('settings.voiceText'), `${volume('voiceVol', t('settings.voice'))}
        ${list.length > 1 ? `<label class="field"><span>${T('settings.voiceName')}</span><select data-in="voiceName"><option value="">${T('settings.auto')}</option>${list.map((v) => `<option value="${esc(v.name)}" ${prefs.voices[lang()] === v.name ? 'selected' : ''}>${esc(v.label ?? v.name)}</option>`).join('')}</select></label>` : ''}
        ${btn('testVoice', T('settings.test'))}${said ? `<p class="${said === 'ok' ? 'dim' : 'error'}" role="status">${T('settings.' + said)}</p>` : ''}`)}
      ${onOff('music', T('settings.music'), T('settings.musicText'), volume('musicVol', t('settings.music')))}
      ${onOff('effects', T('settings.effects'), T('settings.effectsText'), volume('effectsVol', t('settings.effects')))}
      <h3>${T('settings.alerts')}</h3>${canVibrate() ? onOff('vibrate', T('settings.vibrate'), T('settings.vibrateText')) : `<p class="dim">${T('settings.noVibrate')}</p>`}`;
  },
  rules: () => `<h2>${T('rules.title')}</h2><div class="tabs" role="group">${Object.keys(TABS).map((x) => `<button class="${A.tab === x ? 'on' : ''}" aria-pressed="${A.tab === x}" data-do="rulesTab" data-x="${x}">${T('rules.tabs.' + x)}</button>`).join('')}</div>${TABS[A.tab]()}`,
  claim: () => { const v = currentView(), mine = v.players.find((p) => p.id === v.me.id)?.claim?.role; return `<h2>${T('one.claim')}</h2><p>${T('one.claimHelp')}</p>${btn('claim', T('one.claimNone'), { cls: mine ? '' : 'on' })}<div class="two">${Object.keys(v.counts ?? NIGHT).map((r) => btn('claim', roleName(r), { x: r, cls: mine === r ? 'on' : '' })).join('')}</div>`; },
  role() {
    const v = currentView();
    if (v?.one) return v.me?.role ? `${roleCard(v.me.copied ?? v.me.role, `<p>${T(`role.${v.me.copied ?? v.me.role}.long`)}</p>`)}${v.phase === 'deal' ? '' : `<p>${T('one.changed')}</p>`}${newsList(v.me.news)}` : '';
    return v?.me?.role ? `${roleCard(v.me.role, `<p>${T(`role.${v.me.role}.long`)}</p>${knows(v.me.journal ?? [])}`)}${v.me.pack.length ? `<p>${T('task.pack', { names: v.me.pack.map((id) => nameOf(v, id)) })}</p>` : ''}${v.me.lovers.map((id) => `<p>${T('news.lover', { name: nameOf(v, id) })}</p>`).join('')}` : '';
  },
  diary() {
    const v = currentView();
    if (!v) return '';
    const line = (e) => (e.k.startsWith('ev_') ? `${T(`ev.${e.k.slice(3)}.name`)}${e.p.name ? `: ${esc(e.p.name)}` : ''}` : T('diary.' + e.k, e.p));
    const mine = v.me?.journal ?? [];
    return `<h2>${T('diary.title')}</h2>${v.one ? `${inPlay(v, true)}${saidList(v)}` : v.log.length ? [...new Set(v.log.map((e) => e.r))].map((r) => `<h3>${T('diary.round', { n: r })}</h3>${v.log.filter((e) => e.r === r).map((e) => `<p>${line(e)}</p>`).join('')}`).join('') : `<p>${T('diary.empty')}</p>`}
      ${mine.length ? note(`<h3>${T('diary.private')}</h3>${mine.map((n) => `<p>${T('news.' + n.k, n.p)}</p>`).join('')}`, 'private') : ''}`;
  },
  overview: () => `<h2>${T('nar.overview')}</h2>${note(T('nar.secret'), 'private')}${overview(g().narratorView())}`,
  net() {
    const android = A.net.native === 'android';
    return `<h2>${T('net.title')}</h2><h3>${T('net.hotspot')}</h3><p>${T('net.hotspotText')}</p>${android && !A.hotspotFailed ? btn('hotspot', T('net.startHotspot'), { cls: 'main' }) : btn('settings', T('net.openHotspot'), { x: 'hotspot', cls: 'main' })}
      ${A.hotspotFailed ? note(T('net.hotspotFail'), 'warn') : ''}<h3>${T('net.bluetooth')}</h3><ol>${find(android ? 'net.btAndroid' : 'net.btWindows').map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${btn('settings', T('net.openBluetooth'), { x: 'bluetooth' })}<p class="dim">${T('net.btNote')}</p>${btn('refresh', T('net.refresh'))}`;
  },
  ask: () => `<p class="lead">${T(A.ask.text)}</p><div class="two">${btn('closeSheet', T('cancel'))}${btn(A.ask.act, T(A.ask.label), { cls: 'main' })}</div>`,
};
function currentView() {
  if (room) return room.hostView();
  if (table) {
    const id = table.queue[0];
    return id && table.stage === 'turn' ? g().viewFor(id) : g().publicView();
  }
  return A.view;
}

// ---------- drawing ----------
let lastHtml = '', lastSheet = '', lastKind = '', shownTimer = null, lastStory = '', lastPhase = '', lastBeep = -1;
function draw() {
  let html;
  if (room && lastPhase !== placeOf(room.hostView())) Object.assign(A, { sel: [], mode: 'prey', bite: false });
  if (table) { sync(); html = table.kind === 'pass' ? passScreen() : narratorScreen(); }
  else {
    const v = room ? room.hostView() : A.view;
    html = v ? (v.phase === 'lobby' ? lobby(v) : denGame(v)) : screens[A.screen]();
  }
  const v = currentView();
  const mood = v && DAY.includes(v.phase) && !(table && table.stage === 'cover' && table.queue.length) ? 'day' : 'night';
  const look = mood + (asleep(v) ? ' asleep' : '');
  if (document.body.className !== look || !lastHtml) {
    document.body.className = look;
    $('meta[name=theme-color]').content = mood === 'day' ? '#f3efe4' : '#0d1b22';
    window.LupusNative?.theme(mood === 'day');
  }
  if (html !== lastHtml) {
    const focus = document.activeElement?.dataset, y = window.scrollY, samePlace = lastPhase === placeOf(v), open = !!$('#app details')?.open;
    $('#app').innerHTML = lastHtml = html;
    if (open && $('#app details')) $('#app details').open = true;
    window.scrollTo(0, samePlace ? y : 0);
    if (focus?.do) $(`#app [data-do="${CSS.escape(focus.do)}"][data-x="${CSS.escape(focus.x ?? '')}"]`)?.focus({ preventScroll: true });
    else if (focus?.in) { const el = $(`#app [data-in="${focus.in}"]${focus.i ? `[data-i="${focus.i}"]` : ''}`); if (el) { el.focus(); el.setSelectionRange?.(el.value.length, el.value.length); } }
  }
  lastPhase = placeOf(v);
  const sheet = A.sheet ? `<div class="veil" data-do="closeSheet"></div><section class="sheet ${A.sheet === 'rules' ? 'wide' : ''}" role="dialog" aria-modal="true"><button class="round" data-do="closeSheet" aria-label="${T('close')}">${icon('close')}</button>${sheets[A.sheet]()}</section>` : '';
  if (sheet !== lastSheet) {
    const opened = [...document.querySelectorAll('#sheet details')].map((d) => d.open), y = $('#sheet .sheet')?.scrollTop ?? 0, kind = A.sheet + A.tab, fresh = !lastSheet || kind !== lastKind, focus = document.activeElement?.closest('#sheet') && document.activeElement.dataset;
    $('#sheet').innerHTML = lastSheet = sheet;
    lastKind = kind;
    if (!fresh) { document.querySelectorAll('#sheet details').forEach((d, i) => { d.open = !!opened[i]; }); if ($('#sheet .sheet')) $('#sheet .sheet').scrollTop = y; }
    const same = focus?.do && $(`#sheet [data-do="${CSS.escape(focus.do)}"][data-x="${CSS.escape(focus.x ?? '')}"]`);
    if (same) same.focus({ preventScroll: true }); else if (fresh) $('#sheet .round')?.focus();
  }
  shownTimer = v && v.left !== null && v.left !== undefined ? { end: performance.now() + v.left - (room || table ? 0 : performance.now() - A.viewAt), total: v.total } : null;
  clock();
  narrate(v);
  alertTurn(v);
  cues(v);
  music(momentOf(v, narratorStep(v)), castOf(v));
}
/** The role that a narrator with a single device is calling now. */
function narratorStep(v) {
  if (table?.kind !== 'narrator' || v?.phase !== 'night') return null;
  const steps = g().nightSteps();
  return steps[Math.min(table.step, steps.length - 1)].role;
}
const placeOf = (v) => (v ? `${v.phase}${v.round}${v.card}${v.vote?.kind}${v.night?.n}${v.night?.rest}${v.night?.late}${table?.queue[0]}${table?.stage}${table?.step}` : A.screen + A.tut);

function clock() {
  if (!shownTimer) return;
  const left = Math.max(0, shownTimer.end - performance.now()), sec = Math.ceil(left / 1000);
  document.querySelectorAll('[data-bar]').forEach((e) => { e.style.width = `${Math.min(100, (left / Math.max(1, shownTimer.total)) * 100)}%`; });
  document.querySelectorAll('[data-clock]').forEach((e) => { e.textContent = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : sec; e.classList.toggle('late', sec <= 5); });
  if ((room || table) && sec <= 5 && sec > 0 && sec !== lastBeep) play('tick');
  lastBeep = sec;
}

/** Voice, sounds and screen-reader text when the public story changes. */
function narrate(v) {
  if (!v?.story) { lastStory = ''; return; }
  const id = `${v.story.k}${v.story.v}${v.story.n}`;
  if (id === lastStory) return;
  const first = lastStory === '';
  lastStory = id;
  const text = storyText(v.story);
  $('#live').textContent = text;
  if (first && v.phase !== 'deal') return; // just joined, or came back
  const stage = `${v.phase}${v.round}${v.card}${v.vote?.kind}`;
  if (room || table) {
    if (stage !== lastStage) play(soundFor(v));
    else if (table && v.night && !v.night.rest) play(momentOf(v), nthCall(v));
  }
  lastStage = stage;
  if (room?.opts.narrator !== 'me' && table?.kind !== 'narrator') speak(text); // where a person tells the story the app keeps quiet
}
let lastStage = '', lastTurn = '';
/** Which version of the sound a call of the night uses: counted from the match, so it is the same on every device. */
const nthCall = (v) => v.round + v.night.n - 2;
let before = {};
/** The device that hosts also plays the small sounds of the table: arrivals, votes, steps. Only what everybody can see. */
function cues(v) {
  const now = {
    people: room && v.phase === 'lobby' ? v.players.filter((p) => p.on !== false).length : null,
    said: (room || table) && v?.phase === 'day' && !v.one ? Object.keys(v.claims ?? {}).length : null,
    votes: room && v.phase === 'vote' && v.vote ? v.vote.done : null,
    turn: (room || table) && v?.phase === 'chain' ? v.chain.turn : null,
    step: table && v?.phase === 'night' && narratorStep(v) ? table.step : null,
  };
  const was = before, both = (k) => was[k] !== null && was[k] !== undefined && now[k] !== null && was[k] !== now[k];
  before = now;
  if (both('people')) play(now.people > was.people ? 'knock' : 'leave');
  if (both('said') && now.said > was.said) play('gossip');
  if (both('votes') && now.votes > was.votes) play('ballot');
  if (both('turn')) play('chain');
  if (both('step')) play(momentOf(v, narratorStep(v)));
}
/** Each player on their own device: one buzz whenever a phase or a call begins, the same for everybody, so it tells nothing. */
function alertTurn(v) {
  if (table || !v || v.phase === 'lobby') { lastTurn = ''; return; }
  const n = v.night, key = [v.phase, v.round, n?.n, v.vote?.kind].join();
  if (key === lastTurn) return;
  const first = lastTurn === '';
  lastTurn = key;
  if (first) return;
  buzz();
  if (n?.n && !n.rest) { if (room || !canVibrate()) play(momentOf(v), nthCall(v)); } else if (!room && !canVibrate()) play('turn');
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (room) store.set('save', { at: Date.now(), room: room.snapshot() });
    else if (table && g().s.phase !== 'end') store.set('save', { at: Date.now(), table: { ...table, game: g().s } });
    else if (table) store.set('save', null);
  }, 300);
}
function changed() { save(); draw(); }

// ---------- network ----------
let ws = null;
const tell = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
function connectHost() {
  const mine = ws = new WebSocket(`ws://${location.host}/host?key=${encodeURIComponent(HOST_KEY)}`);
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.t === 'info') { A.net = m; draw(); }
    if (m.t === 'msg') room ? room.receive(m.c, m.d) : tell({ c: m.c, d: { t: 'err', k: 'noHost' } });
    if (m.t === 'close') room?.closed(m.c);
    if (m.t === 'replaced') { // the game goes on in the newest window, from the saved copy
      mine.onclose = null;
      clearTimeout(saveTimer);
      room = null;
      Object.assign(A, { screen: 'home', sheet: null, error: t('bye.elsewhere') });
      hush();
      draw();
    }
  };
  mine.onclose = () => setTimeout(connectHost, 1500);
}
let retry = null;
function connectGuest() {
  clearTimeout(retry);
  A.status = A.view ? 'lost' : 'connecting';
  const mine = ws = new WebSocket(`ws://${location.host}/ws`);
  mine.onopen = () => tell({ t: 'join', code: A.form.code, name: A.form.name, key: guestKey() });
  A.heard = Date.now();
  mine.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    A.heard = Date.now();
    if (m.t === 'beat') { if (m.r !== A.rev) tell({ t: 'sync' }); return; } // a change got lost on the way
    if (m.t === 'view') {
      if (A.view && placeOf(A.view) !== placeOf(m.v)) Object.assign(A, { sel: [], mode: 'prey', bite: false, revealed: false });
      Object.assign(A, { view: m.v, rev: m.r, viewAt: performance.now(), status: 'on', error: '' });
      store.set('seat', { code: A.form.code, at: Date.now() });
    } else if (m.t === 'err') {
      if (m.k === 'noHost') { A.error = 'noHost'; retry = setTimeout(connectGuest, 2000); mine.onclose = null; mine.close(); }
      else { A.error = m.k; A.view = null; A.status = 'idle'; mine.onclose = null; mine.close(); store.set('seat', null); }
    } else if (m.t === 'bye') {
      Object.assign(A, { view: null, status: 'idle', error: t('bye.' + m.k), sheet: null });
      mine.onclose = null; mine.close(); store.set('seat', null);
    }
    draw();
  };
  mine.onclose = () => { if (ws === mine) { if (A.view) A.status = 'lost'; retry = setTimeout(connectGuest, 1500); draw(); } };
  draw();
}
/** The line went silent, or the phone woke up: do not wait for the browser to notice, connect again. */
function renew() {
  if (ws) { ws.onclose = ws.onmessage = null; ws.close(); }
  connectGuest();
}
function wake() {
  if (document.hidden) return;
  stayAwake();
  if (HOST_KEY || !A.view) return;
  if (ws?.readyState !== 1 || Date.now() - A.heard > 3000) renew(); else tell({ t: 'sync' });
}
function guestKey() {
  let k = store.get('key');
  if (!k) store.set('key', k = randomId(16));
  return k;
}

// ---------- actions ----------
function act(m) {
  if (room) return room.hostAct(m);
  if (table) { const id = table.queue[0] ?? (g().s.one ? g().tableView().me?.id : null) ?? { chain: g().s.chain?.turn, lastpick: g().s.accused, vengeance: g().s.accused }[g().s.phase]; if (g().submit(id, m)) changed(); return; }
  tell({ t: 'act', m });
}
/** The narrator acts for whoever is awake; everybody else acts for themselves. */
function nightAct(m) {
  if (table?.kind === 'narrator' && g().s.phase === 'night') {
    const steps = g().nightSteps(), st = steps[Math.min(table.step, steps.length - 1)];
    g().narrate(st.ids, m);
    return changed();
  }
  act(m);
}
function nightView() {
  if (table?.kind === 'narrator') {
    const steps = g().nightSteps(), st = steps[Math.min(table.step, steps.length - 1)];
    return { task: st.task, pick: g().s.night.picks[st.ids[0]] };
  }
  return currentView();
}
const toggle = (list, id, n) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-n));
const reset = () => { hush(); room = null; table = null; A.screen = 'home'; A.sheet = null; A.error = ''; store.set('save', null); };

const DO = {
  lang(x) { setLang(x); },
  pref(x) { setPref(x, !prefs[x]); if (prefs[x]) ({ voice: () => speak(t('settings.sample')), effects: () => play('turn'), vibrate: buzz })[x]?.(); },
  testVoice() { speak(t('settings.sample'), true); },
  rulesTab(x) { A.tab = x; },
  rulesN(x) { A.rulesN = rulesCount() + Number(x); },
  jump(x) { document.getElementById('part-' + x)?.scrollIntoView(); },
  home() { A.screen = 'home'; A.error = ''; },
  single() { A.screen = 'single'; },
  names() { A.screen = 'names'; },
  go(x) { A.screen = x; A.error = ''; if (x === 'names') while (A.form.names.length < minFor(A.form.rules)) A.form.names.push(''); },
  sheet(x) { A.sheet = x; if (x === 'rules') Object.assign(A, { tab: { classic: 'classic', twisted: 'classic', one: 'one' }[rulesNow()] ?? 'start', rulesN: peopleNow() }); if (x === 'net') tell({ t: 'info' }); },
  closeSheet() { A.sheet = null; },
  tutorial() { A.screen = 'tutorial'; A.tut = 1; A.tutHint = false; },
  tut() { A.tut++; A.tutHint = false; },
  tutBack() { A.tut--; A.tutHint = false; },
  tutPick(x) { if (x === 'b') DO.tut(); else A.tutHint = true; },
  narrator(x) { A.form.narrator = x; },
  rules(x) { A.form.rules = x; A.match = {}; },
  // den
  openDen() {
    if (A.form.narrator === 'app' && !cleanName(A.form.name)) { A.error = 'noName'; return; }
    store.set('name', cleanName(A.form.name));
    room = new Room({ name: A.form.name, narrator: A.form.narrator, send: (c, d) => tell({ c, d }), change: changed });
    A.error = '';
    if (ws.readyState > 1) connectHost(); // another window had taken over
    tell({ t: 'info' });
    save();
  },
  resume() {
    const s = store.get('save');
    A.error = '';
    if (ws.readyState > 1) connectHost();
    if (s?.room) room = new Room({ saved: s.room, send: (c, d) => tell({ c, d }), change: changed });
    else if (s?.table) table = { ...s.table, game: (s.table.game.one ? OneNight : Game).restore(s.table.game) };
    tell({ t: 'info' });
  },
  addBot() { room.addBot(); },
  kick(x) { room.remove(x); },
  denRules(x) { room.setRules(x); },
  eyes(x) { room.setEyes(x); },
  ballot(x) { if (room) room.setBallot(x); else A.form.ballot = x; },
  startDen() { A.revealed = false; room.start(); },
  refresh() { tell({ t: 'info' }); A.sheet = null; },
  settings(x) { window.LupusNative ? window.LupusNative.openSettings(x) : tell({ t: 'cmd', what: x }); },
  hotspot() { window.LupusNative?.startHotspot(); },
  openAddress() {
    const m = A.form.address.trim().match(/^(?:http:\/\/)?((?:\d{1,3}\.){3}\d{1,3}):(\d{2,5})/);
    if (!m) { A.error = t('join.badAddress'); return; }
    const url = `http://${m[1]}:${m[2]}/`;
    window.LupusNative ? window.LupusNative.openUrl(url) : window.open(url, '_blank', 'noopener');
  },
  join() {
    if (!cleanName(A.form.name)) { A.error = 'noName'; return; }
    A.form.name = cleanName(A.form.name);
    A.form.code = A.form.code.trim().toUpperCase();
    store.set('name', A.form.name);
    A.error = '';
    connectGuest();
  },
  // one device
  addName() { A.form.names.push(''); },
  dropName(x) { A.form.names.splice(Number(x), 1); },
  toRoles() {
    const names = A.form.names.map(cleanName).filter(Boolean), min = minFor(A.form.rules), max = maxPlayersFor(A.form.rules);
    A.error = names.length < min ? t('setup.few', { n: min }) : names.length > max ? t('setup.many', { n: max }) : new Set(names.map((n) => n.toLowerCase())).size < names.length ? t('setup.dup') : '';
    if (A.error) return;
    A.form.names = names;
    if (A.match.preset === 'custom') A.match.roles = fit(A.form.rules, names.length, A.match.roles);
    A.matchFor = names.length;
    A.screen = 'roles';
  },
  // choosing a match, in the den or on one device
  preset(x) { if (room) room.choose(x); else A.match = x === 'custom' ? customFrom(A.form.rules, A.form.names.length, singlePlan()) : { preset: x }; },
  setRole(x) {
    const [r, d] = x.split(':');
    if (room) return room.setRole(r, Number(d));
    A.match.roles = tweak(A.form.rules, A.form.names.length, A.match.roles, r, Number(d));
  },
  talkTime(x) { if (room) room.setMinutes(Number(x)); else A.form.minutes = Math.min(15, Math.max(1, A.form.minutes + Number(x))); },
  startSingle() {
    const one = A.form.rules === 'one', kind = one || A.form.narrator === 'app' ? 'pass' : 'narrator', plan = singlePlan(), { draw } = plan, roles = rolesToDeal(plan, A.form.names.length);
    const o = { players: A.form.names.map((name, i) => ({ id: 's' + i, name })), roles, mode: kind, ballot: kind === 'pass' ? A.form.ballot : 'open' };
    table = {
      kind, minutes: 5, outs: 1, seq: 0, queue: [],
      game: one ? new OneNight({ ...o, draw, times: { discuss: A.form.minutes * 60 } }) : new Game({ ...o, draw, twisted: A.form.rules === 'twisted' }),
    };
    save();
  },
  iam() { table.stage = 'turn'; table.at = Date.now(); A.sel = []; A.mode = 'prey'; A.bite = false; setTimeout(draw, MIN_TURN + 50); },
  turnDone() {
    if (g().s.phase === 'deal') g().submit(table.queue[0], { a: 'ack' });
    table.queue.shift();
    table.stage = 'cover';
    A.sheet = null;
    if (!table.queue.length && !(g().s.one && g().s.phase === 'day') && !(table.kind === 'narrator' && g().s.phase === 'deal')) g().next();
    save();
  },
  tokenRound() { table.queue = Object.keys(g().s.tokens); table.stage = 'cover'; },
  newsRound() { table.news = true; table.queue = g().alive.map((p) => p.id); table.stage = 'cover'; },
  // one night
  oneSel(id) { A.sel = toggle(A.sel, id, (table ? g().tableView() : currentView()).task?.n ?? 1); },
  oneOk() { const t = A.sel; A.sel = []; act(pickAct(t)); },
  oneSkip() { A.sel = []; act({ a: 'skip' }); },
  claim(x) { act({ a: 'claim', role: x || null }); A.sheet = null; },
  // choices
  reveal() { A.revealed = true; },
  ack() { A.revealed = false; act({ a: 'ack' }); },
  pick(id) {
    const v = nightView() ?? {}, phase = (table ? g().s : currentView()).phase;
    if (phase === 'night') {
      const cur = v.pick?.t ?? [], extra = { bite: A.bite, sniff: v.pick?.sniff ?? null };
      if (A.mode === 'sniff' && v.task.sniff) return nightAct(pickAct(cur, { ...extra, sniff: id }));
      return nightAct(pickAct(toggle(cur, id, v.task.n), extra));
    }
    if (phase === 'vengeance') { A.sel = toggle(A.sel, id, 1); return; }
    if (phase === 'lastpick') return act(pickAct(toggle(table ? g().s.choice : v.choice, id, 2)));
    if (phase === 'chain') return act(pickAct([id]));
    act(pickAct(v.myVote === id ? [] : [id]));
  },
  heal() { nightAct(pickAct([], { heal: !nightView().pick?.heal })); },
  confirmPick() { nightAct({ a: 'confirm' }); },
  bite(x) { A.bite = !!x; const p = nightView().pick; if (p?.t.length) nightAct(pickAct(p.t, { bite: A.bite })); },
  mode(x) { A.mode = x; },
  offer(x) { nightAct({ a: 'offer', yes: !!x }); },
  gift(x) { act({ a: 'gift', i: Number(x) }); },
  lastOk() { act(pickAct(table ? g().s.choice : currentView().choice, { ok: true })); },
  vengeOk() { act(pickAct(A.sel)); },
  // leading
  next() { if (room) room.next(); else { g().next(); table.talking = false; save(); } },
  more() { if (room) room.more(); else { g().moreTime(); save(); } },
  again() {
    if (room) return room.again();
    const names = g().s.players.map((p) => p.name), kind = table.kind;
    A.form.names = names; A.form.narrator = kind === 'pass' ? 'app' : 'me'; A.form.rules = g().s.one ? 'one' : g().s.twisted ? 'twisted' : 'classic';
    reset();
    A.matchFor = names.length; A.screen = 'roles';
  },
  quit() { if (room) A.ask = { text: 'lobby.closeAsk', act: 'closeDen', label: 'close' }, A.sheet = 'ask'; else reset(); },
  askClose() { A.ask = { text: 'lobby.closeAsk', act: 'closeDen', label: 'close' }; A.sheet = 'ask'; },
  askLeave() { A.ask = { text: 'ctl.leaveAsk', act: 'leaveDen', label: 'ctl.leave' }; A.sheet = 'ask'; },
  askQuit() { A.ask = { text: 'ctl.quitAsk', act: 'quitTable', label: 'ctl.leave' }; A.sheet = 'ask'; },
  closeDen() { room.close(); clearTimeout(saveTimer); reset(); },
  quitTable() { clearTimeout(saveTimer); reset(); },
  leaveDen() { A.sheet = null; tell({ t: 'leave' }); },
  // narrator on one device
  sel2(id) { A.sel = toggle(A.sel, id, 2); },
  lovers(cupid) { if (g().narrateLovers(cupid, A.sel)) { A.sel = []; save(); } },
  step(x) { table.step = Math.max(0, table.step + Number(x)); A.mode = 'prey'; A.bite = false; save(); },
  endNight() { g().next(true); save(); },
  minutes(x) { table.minutes = Math.min(30, Math.max(1, table.minutes + Number(x))); },
  outs(x) { table.outs = Math.min(3, Math.max(1, table.outs + Number(x))); },
  talk() { g().narrateDay(table.minutes, table.outs); table.talking = true; save(); },
  countVotes() { g().narrateVotes(table.counts); save(); },
};

document.addEventListener('click', (e) => {
  unlock(); // browsers allow sound only from inside a tap
  stayAwake();
  const el = e.target.closest('[data-do]');
  if (!el || el.disabled) return;
  const [name, arg] = el.dataset.do.split(':'), phase = currentView()?.phase;
  // During the game a tap is silent: at night the noise would tell who is playing.
  if ((name === 'reveal' && phase === 'deal') || (name === 'tut' && A.tut === 1)) play('flip'); else if (!phase || phase === 'lobby') play('tap');
  if (name === 'count') table.counts[arg] = Math.max(0, (table.counts[arg] ?? 0) + Number(el.dataset.x));
  else DO[name]?.(el.dataset.x);
  draw();
});
document.addEventListener('input', (e) => {
  const { in: key, i } = e.target.dataset;
  if (key?.startsWith('vol-')) setPref(key.slice(4), Number(e.target.value) / 100);
  else if (key === 'voiceName') { setPref('voices', { ...prefs.voices, [lang()]: e.target.value }); speak(t('settings.sample'), true); }
  else if (key === 'names') A.form.names[Number(i)] = e.target.value;
  else if (key === 'ip') { A.ip = e.target.value; draw(); }
  else if (key) A.form[key] = e.target.value;
});
document.addEventListener('change', (e) => { // released after dragging: let it be heard
  if (e.target.dataset.in === 'vol-voiceVol') speak(t('settings.sample'), true);
  if (e.target.dataset.in === 'vol-effectsVol') play('turn');
});
document.addEventListener('pointerdown', () => { delete document.documentElement.dataset.keys; }, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' || e.key.startsWith('Arrow')) document.documentElement.dataset.keys = ''; // show where the focus is
  if (e.key === 'Escape' && A.sheet) { A.sheet = null; draw(); }
  if (e.key === 'Enter' && e.target.matches?.('input')) $('footer .main')?.click();
});

// Messages from the Android shell.
window.onNative = (m) => {
  if (m.t === 'hotspot') { A.wifi = m.ok ? { ssid: m.ssid, pass: m.pass } : null; A.hotspotFailed = !m.ok; if (m.ok) { A.sheet = null; A.ip = null; } tell({ t: 'info' }); setTimeout(() => tell({ t: 'info' }), 1500); }
  if (m.t === 'back') {
    const back = A.sheet ? $('#sheet [data-do=closeSheet]') : ($('.top > button') ?? $('[data-do=quit]'));
    if (back) back.click(); else if (A.screen === 'home' && !room && !table) window.LupusNative.exit();
  }
  beat();
  draw();
};

function beat() {
  room?.tick();
  if (table && g().tick()) changed();
  clock();
  musicBeat();
  if (++beats % 6 === 0) {
    room?.pulse();
    filmTick?.();
    if (!HOST_KEY && A.view && ws?.readyState === 1 && Date.now() - A.heard > 6000) renew();
  }
}
let beats = 0;
let film = null, filmTick = null;
/** Keeps the screen on. Browsers allow the direct way only on https; elsewhere a playing video does the same job. */
function stayAwake() {
  if (window.LupusNative || !(room || table || A.view)) return;
  if (navigator.wakeLock) { navigator.wakeLock.request('screen').catch(() => {}); return; }
  try {
    if (!film) {
      const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
      canvas.width = canvas.height = 16;
      film = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: canvas.captureStream(2) });
      film.className = 'film';
      filmTick = () => { pen.fillStyle = beats % 12 ? '#0d1b22' : '#0d1b23'; pen.fillRect(0, 0, 16, 16); };
      filmTick();
      document.body.append(film);
    }
    if (film.paused) film.play().catch(() => {});
  } catch { filmTick = null; /* the phone may go to sleep: it rejoins by itself */ }
}
document.addEventListener('visibilitychange', wake);
for (const e of ['pageshow', 'online', 'focus']) window.addEventListener(e, wake);

detectLang();
onVoice(() => { if (A.sheet === 'settings') draw(); });
stayAwake();
try {
  const pulse = new Worker(new URL('pulse.js', import.meta.url));
  pulse.onmessage = beat;
  pulse.onerror = () => setInterval(beat, 250);
} catch { setInterval(beat, 250); }
// In the lobby the network may change (Wi-Fi or hotspot switched on): keep the QR code current.
setInterval(() => { if (room && !room.game) tell({ t: 'info' }); }, 4000);
const saved = store.get('save');
if (saved && Date.now() - saved.at > 12 * 3600e3) store.set('save', null);
if (HOST_KEY) connectHost();
else {
  const seat = store.get('seat');
  if (seat && Date.now() - seat.at < 12 * 3600e3 && (!A.form.code || seat.code === A.form.code)) { A.form.code = seat.code; connectGuest(); }
}
draw();
