// The den: who is in it, the lobby, and the running game. Lives on the host device.
import { Game } from './engine.js';
import { OneNight } from './night.js';
import { BALLOTS, MAX_BOTS, NIGHTS } from './rules.js';
import { RULES, customFrom, fit, maxPlayersFor, minFor, resolve, roleIds, rolesToDeal, tweak } from './presets.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: easy to confuse with digits
const BOT_NAMES = ['Argo', 'Brina', 'Corvo', 'Dafne', 'Elmo', 'Fosca', 'Gelso'];

export const cleanName = (raw) => String(raw ?? '').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim().slice(0, 16).trim();

export function randomId(n = 16) {
  return [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Room {
  rev = 0; // counts the changes sent out: a device that missed one asks for it
  /** @param {{send:(conn:string,msg:object)=>void, change?:()=>void, saved?:object, now?:()=>number, rng?:()=>number}} o */
  constructor(o) {
    this.send = o.send;
    this.change = o.change ?? (() => {});
    this.env = { now: o.now ?? Date.now, rng: o.rng ?? Math.random };
    if (o.saved) {
      const { game, ...rest } = o.saved;
      Object.assign(this, rest);
      this.members.forEach((m) => { m.conn = null; });
      this.opts.rules ??= this.opts.twisted === false ? 'classic' : 'twisted'; // saved by an older version
      this.match ??= {};
      this.opts.ballot ??= 'open';
      this.opts.eyes ??= 'closed';
      this.game = game ? (game.one ? OneNight : Game).restore(game, this.env) : null;
      if (this.game) for (const m of this.members) if (!m.bot && m.id !== this.hostId) this.game.setOnline(m.id, false);
      return;
    }
    this.code = Array.from({ length: 4 }, () => LETTERS[Math.floor(this.env.rng() * LETTERS.length)]).join('');
    this.opts = { rules: 'twisted', narrator: o.narrator === 'me' ? 'me' : 'app', minutes: 5, ballot: 'open', eyes: 'closed' };
    this.members = [];
    this.match = {}; // { preset, roles }: a ready-made match or a hand-made one
    this.game = null;
    this.hostId = null;
    if (this.opts.narrator === 'app') {
      this.hostId = 'h' + randomId(4);
      this.members.push({ id: this.hostId, name: cleanName(o.name) || 'Host', key: null, conn: null, bot: false });
    }
  }

  snapshot() {
    return {
      code: this.code, opts: this.opts, match: this.match, hostId: this.hostId,
      members: this.members.map((m) => ({ ...m, conn: null })), game: this.game?.s ?? null,
    };
  }

  get min() { return minFor(this.opts.rules); }
  get max() { return maxPlayersFor(this.opts.rules); }
  get plan() { return resolve(this.opts.rules, this.members.length, this.match); }
  /** People came or went: a ready-made match adapts by itself, a hand-made one by adding or removing villagers. */
  resized() { if (this.match.preset === 'custom') this.match = { ...this.match, roles: fit(this.opts.rules, this.members.length, this.match.roles) }; }
  online(m) { return m.bot || m.id === this.hostId || !!m.conn; }
  freeName(name) { return !this.members.some((m) => m.name.toLowerCase() === name.toLowerCase()); }

  // ---------- messages from other devices ----------
  receive(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    const m = this.members.find((x) => x.conn === conn);
    if (msg.t === 'join') return this.join(conn, msg);
    if (!m) return this.send(conn, { t: 'err', k: 'joinFirst' });
    if (msg.t === 'act' && this.game?.submit(m.id, msg.m)) return this.update();
    if (msg.t === 'leave') return this.leave(m);
    this.send(conn, { t: 'view', r: this.rev, v: this.viewOf(m) }); // it asked to be brought up to date, or its choice was refused
  }

  join(conn, { code, name, key }) {
    const fail = (k) => this.send(conn, { t: 'err', k });
    if (String(code ?? '').toUpperCase() !== this.code) return fail('badCode');
    if (typeof key !== 'string' || key.length < 16 || key.length > 64) return fail('badKey');
    let m = this.members.find((x) => x.key === key);
    if (m) {
      if (m.conn && m.conn !== conn) this.send(m.conn, { t: 'bye', k: 'elsewhere' });
      m.conn = conn;
      this.game?.setOnline(m.id, true);
      return this.update();
    }
    if (this.game) return fail('started');
    if (this.members.length >= this.max) return fail('full');
    const clean = cleanName(name);
    if (!clean) return fail('noName');
    if (!this.freeName(clean)) return fail('nameTaken');
    m = { id: 'p' + randomId(4), name: clean, key, conn, bot: false };
    this.members.push(m);
    this.resized();
    this.update();
  }

  closed(conn) {
    const m = this.members.find((x) => x.conn === conn);
    if (!m) return;
    m.conn = null;
    this.game?.setOnline(m.id, false);
    this.update();
  }

  leave(m) {
    if (m.conn) this.send(m.conn, { t: 'bye', k: 'left' });
    m.conn = null;
    if (this.game) {
      this.game.setOnline(m.id, false);
      this.game.p(m.id).auto = this.game.s.phase !== 'end';
      this.game.scheduleBots();
    } else {
      this.members = this.members.filter((x) => x !== m);
      this.resized();
    }
    this.update();
  }

  // ---------- host only ----------
  addBot() {
    const bots = this.members.filter((m) => m.bot).length;
    if (this.game || bots >= MAX_BOTS || this.members.length >= this.max) return;
    const name = BOT_NAMES.find((n) => this.freeName(n)) ?? 'Bot ' + randomId(1);
    this.members.push({ id: 'b' + randomId(4), name, key: null, conn: null, bot: true });
    this.resized();
    this.update();
  }
  remove(id) {
    const m = this.members.find((x) => x.id === id);
    if (!m || this.game || id === this.hostId) return;
    if (m.conn) this.send(m.conn, { t: 'bye', k: 'removed' });
    this.members = this.members.filter((x) => x !== m);
    this.resized();
    this.update();
  }
  setRules(rules) {
    if (this.game || !RULES.includes(rules) || rules === this.opts.rules) return;
    this.opts.rules = rules;
    this.match = {};
    this.update();
  }
  setMinutes(delta) { this.opts.minutes = Math.min(15, Math.max(1, this.opts.minutes + delta)); this.update(); }
  setBallot(x) { if (!this.game && BALLOTS.includes(x)) { this.opts.ballot = x; this.update(); } }
  setEyes(x) { if (!this.game && NIGHTS.includes(x)) { this.opts.eyes = x; this.update(); } }
  choose(preset) {
    if (this.game) return;
    this.match = preset === 'custom' ? customFrom(this.opts.rules, this.members.length, this.plan) : { preset };
    this.update();
  }
  setRole(id, delta) {
    const { roles } = this.match;
    if (this.game || !roles || !roleIds(this.opts.rules).includes(id)) return;
    this.match = { preset: 'custom', roles: tweak(this.opts.rules, this.members.length, roles, id, delta) };
    this.update();
  }
  get problems() {
    const n = this.members.length;
    return n < this.min ? ['few'] : n > this.max ? ['many'] : this.plan.problems;
  }
  start(extra = {}) {
    if (this.game || this.problems.length) return false;
    const { draw } = this.plan, roles = rolesToDeal(this.plan, this.members.length, this.env.rng), base = { players: this.members, roles, mode: 'online', autoTalk: this.opts.narrator === 'app', ballot: this.opts.ballot };
    this.game = this.opts.rules === 'one'
      ? new OneNight({ ...base, draw, times: { discuss: this.opts.minutes * 60 }, ...extra }, this.env)
      : new Game({ ...base, draw, twisted: this.opts.rules === 'twisted', eyes: this.opts.eyes, ...extra }, this.env);
    for (const m of this.members) if (!this.online(m)) this.game.setOnline(m.id, false);
    this.update();
    return true;
  }
  hostAct(m) { if (this.hostId && this.game?.submit(this.hostId, m)) this.update(); }
  next() { this.game?.next(); this.update(); }
  more() { this.game?.moreTime(); this.update(); }
  again() {
    this.game = null;
    this.members = this.members.filter((m) => this.online(m));
    this.resized();
    this.update();
  }
  close() { for (const m of this.members) if (m.conn) this.send(m.conn, { t: 'bye', k: 'closed' }); }

  tick() { if (this.game?.tick()) this.update(); }
  /** Call every second or two: tells the devices that the host is here, and which change is the latest. */
  pulse() { for (const m of this.members) if (m.conn) this.send(m.conn, { t: 'beat', r: this.rev }); }

  // ---------- views ----------
  lobbyView() {
    return {
      phase: 'lobby', opts: this.opts, min: this.min, max: this.max, plan: this.plan, hostId: this.hostId,
      players: this.members.map((m) => ({ id: m.id, name: m.name, bot: m.bot, on: this.online(m), alive: true })),
    };
  }
  viewOf(m) {
    const v = this.game ? this.game.viewFor(m.id) : { ...this.lobbyView(), me: { id: m.id, name: m.name } };
    return { ...v, hostId: this.hostId };
  }
  hostView() {
    const me = this.members.find((m) => m.id === this.hostId);
    if (me) return { ...this.viewOf(me), code: this.code };
    return { ...(this.game ? this.game.narratorView() : this.lobbyView()), code: this.code };
  }
  update() {
    this.rev++;
    for (const m of this.members) if (m.conn) this.send(m.conn, { t: 'view', r: this.rev, v: this.viewOf(m) });
    this.change();
  }
}
