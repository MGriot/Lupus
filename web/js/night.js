// The one-night engine: a single night, one discussion, one vote. Cards move, and only the last card counts.
// Same outer shape as Game in engine.js, so the den and the screens can drive either. State is plain JSON.
import { ARTIFACTS, CALLS, CENTER, NIGHT, NIGHT_IDS, drawDeck, isWolf, nightProblems } from './night-rules.js';
import { nightBot, dayBot, voteBot } from './night-bots.js';

const TIMES = { discuss: 300, vote: 30, rest: 5, offline: 15, extra: 3, pace: 1 };
const MUST = ['nAlpha', 'nDrunk']; // these actions are not optional
const AT_ONCE = ['nSentinel', 'nAlpha', 'nMystic', 'nMinion', 'nSeer', 'nApprentice', 'nInvestigator', 'nRobber', 'nWitch', 'nTrouble', 'nIdiot', 'nDrunk'];
const AWAKE = ['nWolf', 'nAlpha', 'nMystic'];
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k); // Object.hasOwn is missing on older phones
const isCenter = (pos) => /^c\d$/.test(pos);

export class OneNight {
  /**
   * @param {{players:{id:string,name:string,bot?:boolean}[], roles?:Record<string,number>, draw?:string|null,
   *   mode?:'online'|'pass', autoTalk?:boolean, ballot?:'open'|'count'|'secret', times?:object, deck?:string[]}} o
   *   draw: random deck kind. deck: test hook, exact cards (players first, then the center).
   */
  constructor(o, env = {}) {
    this.rng = env.rng ?? Math.random;
    this.now = env.now ?? Date.now;
    if (o.state) { this.s = o.state; return; }
    const n = o.players.length;
    let deck = o.deck;
    if (!deck && o.draw) deck = this.shuffle(drawDeck(o.draw, n, (x) => this.shuffle(x)));
    if (!deck) {
      const bad = nightProblems(o.roles, n);
      if (bad.length) throw new Error('Invalid roles: ' + bad.join(', '));
      deck = this.shuffle(Object.entries(o.roles).flatMap(([r, k]) => Array(k).fill(r)));
    }
    const has = (r) => deck.includes(r);
    const steps = CALLS.flatMap((c) => {
      const on = c.role === 'nWolf' ? AWAKE.some(has) : has(c.role);
      return !on ? [] : [{ role: c.role, sec: c.sec }, ...(c.late && has('nDoppel') ? [{ role: c.role, sec: c.late, late: true }] : [])];
    });
    this.s = {
      one: true, mode: o.mode ?? 'online', autoTalk: o.autoTalk ?? true, ballot: o.ballot ?? 'open', times: { ...TIMES, ...o.times }, hidden: !!o.draw,
      counts: Object.fromEntries(NIGHT_IDS.filter(has).map((r) => [r, deck.filter((x) => x === r).length])),
      players: o.players.map((p, i) => ({ id: p.id, name: p.name, bot: !!p.bot, first: deck[i], copied: null, alive: true, on: true, offAt: 0, auto: false })),
      cards: Object.fromEntries([...o.players.map((p, i) => [p.id, deck[i]]), ...deck.slice(n).map((r, i) => ['c' + i, r]), ...(has('nAlpha') ? [['x', 'nWolf']] : [])]
        .map(([pos, role], uid) => [pos, { uid, role, as: null }])), // `as`: what a doppelgänger or investigator turned into
      steps, step: -1, rest: false, acts: {}, from: {}, acted: [], shields: [], tokens: {}, open: [], pile: this.shuffle(Object.keys(ARTIFACTS)),
      phase: 'deal', round: 1, seq: 1, deadline: null, total: 0, acks: [], votes: {}, claims: {}, notes: {}, botAt: {}, card: null, story: null, result: null, winner: null,
    };
    this.tell('n_deal');
    this.scheduleBots();
  }
  static restore(state, env) { return new OneNight({ state: JSON.parse(JSON.stringify(state)) }, env); }

  // ---------- small helpers ----------
  p(id) { return this.s.players.find((x) => x.id === id); }
  get alive() { return this.s.players; }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }
  shuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  tell(k, p = {}) { this.s.story = { k, p, v: Math.floor(this.rng() * 12), n: this.s.seq }; }
  give(id, k, p = {}) { (this.s.notes[id] ??= []).push({ r: 1, k, p }); }
  timer(sec) { this.s.total = sec * 1000; this.s.deadline = this.now() + this.s.total; }
  names(ids) { return ids.map((id) => this.p(id).name); }
  free(pos) { return !this.s.shields.includes(pos); }
  others(id) { return this.s.players.map((x) => x.id).filter((o) => o !== id && this.free(o)); }
  get centers() { return Array.from({ length: CENTER }, (_, i) => 'c' + i); }
  roleOf(card) { return card.as ?? card.role; }
  /** What a player is when the votes are counted. Artifacts win over cards. */
  finalRole(id) { return ARTIFACTS[this.s.tokens[id]] ?? this.roleOf(this.s.cards[id]); }

  // ---------- night ----------
  startNight() {
    const s = this.s;
    Object.assign(s, { phase: 'night', step: -1, seq: s.seq + 1 });
    if (s.mode === 'pass') { s.rest = true; this.timer(s.times.rest + 3); this.tell('n_close'); } else this.nextStep();
  }
  nextStep() {
    const s = this.s;
    Object.assign(s, { step: s.step + 1, rest: false, acts: {}, seq: s.seq + 1, from: Object.fromEntries(s.players.map((x) => [x.id, s.notes[x.id]?.length ?? 0])) });
    const st = s.steps[s.step];
    if (!st) return this.startDay();
    this.tell((st.late ? 'late_' : 'call_') + st.role);
    this.timer((st.sec + (s.mode === 'pass' ? s.times.extra : 0)) * s.times.pace);
    for (const id of this.actors(st)) this.wake(id, st.role);
    for (const id of Object.keys(s.acts)) if (this.p(id).bot) this.botNight(id);
  }
  botNight(id) {
    for (let i = 0; i < 6 && !this.s.acts[id].done; i++) if (!this.submit(id, nightBot(this, id, this.taskOf(id)))) this.submit(id, { a: 'skip' });
  }
  actors(st) {
    const want = st.role === 'nWolf' ? AWAKE : [st.role];
    const joins = ['nWolf', 'nMason'].includes(st.role); // a doppelgänger wakes together with these
    return this.s.players.filter((x) => (st.late ? want.includes(x.copied) : want.includes(x.first) || (joins && want.includes(x.copied)))).map((x) => x.id);
  }
  /** Ids of the wolves of this night. Sleepers do not wake, but the others can see them. */
  pack() { return this.s.players.filter((x) => isWolf(x.first) || isWolf(x.copied)).map((x) => x.id); }

  /** Opens a player's eyes for a role: tells what the role simply learns, or asks for a choice. */
  wake(id, role) {
    const s = this.s, info = (k, p) => { this.give(id, k, p); s.acts[id] = { kind: 'info', role, done: true }; };
    const list = (ids, some, none) => (ids.length ? info(some, { names: this.names(ids) }) : info(none));
    if (role === 'nWolf') {
      const mates = this.pack().filter((o) => o !== id);
      if (mates.length) return info('n_pack', { names: this.names(mates) });
      this.give(id, 'n_lone');
      s.acts[id] = { kind: 'nLone', role, got: [], done: false };
      return;
    }
    if (role === 'nMinion') return list(this.pack().filter((o) => o !== id), 'n_minion', 'n_minionNone');
    if (role === 'nMason') return list(s.players.filter((x) => x.id !== id && [x.first, x.copied].includes('nMason')).map((x) => x.id), 'n_masons', 'n_masonNone');
    if (role === 'nAura') return list(s.acted.filter((o) => o !== id), 'n_aura', 'n_auraNone');
    if (role === 'nInsomniac') return this.free(id) ? info('n_now', { role: s.cards[id].role }) : info('n_shielded');
    s.acts[id] = { kind: role, role, got: [], done: false };
    if (!this.targets(id).length) info(['nRobber', 'nDrunk'].includes(role) && !this.free(id) ? 'n_shielded' : 'n_nobody');
  }

  targets(id) {
    const a = this.s.acts[id];
    if (!a || a.done) return [];
    const mine = this.free(id);
    switch (a.kind) {
      case 'nLone': case 'nApprentice': return this.centers;
      case 'nSentinel': case 'nDoppel': case 'nAlpha': case 'nMystic': case 'nTrouble': return this.others(id);
      case 'nSeer': return a.got.length ? this.centers.filter((c) => !a.got.includes(c)) : [...this.others(id), ...this.centers];
      case 'nInvestigator': return this.others(id).filter((o) => !a.got.includes(o));
      case 'nRobber': return mine ? this.others(id) : [];
      case 'nWitch': return a.got.length ? [...(mine ? [id] : []), ...this.others(id)] : this.centers;
      case 'nIdiot': return this.others(id).length > 1 ? ['left', 'right'] : [];
      case 'nDrunk': return mine ? this.centers : [];
      case 'nRevealer': return this.others(id).filter((o) => !this.s.open.includes(o));
      case 'nCurator': return this.s.players.map((x) => x.id).filter((o) => this.free(o) && !this.s.tokens[o]);
      default: return [];
    }
  }
  must(id) { const a = this.s.acts[id]; return MUST.includes(a.kind) || a.kind === 'nDoppel' || (a.kind === 'nWitch' && a.got.length > 0); }
  taskOf(id) {
    const a = this.s.acts[id];
    if (!a) return null;
    return { kind: a.kind, role: a.role, done: a.done, n: a.kind === 'nTrouble' ? 2 : 1, more: a.got?.length ?? 0, targets: this.targets(id), must: !a.done && this.must(id) };
  }

  busy(id) { if (!this.s.acted.includes(id)) this.s.acted.push(id); } // looked at or moved a card: the aura seer notices
  look(id, pos) {
    const { role } = this.s.cards[pos];
    this.busy(id);
    if (isCenter(pos)) this.give(id, 'n_center', { n: Number(pos[1]) + 1, role }); else this.give(id, 'n_saw', { name: this.p(pos).name, role });
    return role;
  }
  swap(id, a, b) { const c = this.s.cards; this.busy(id); [c[a], c[b]] = [c[b], c[a]]; }

  perform(id, t) {
    const s = this.s, a = s.acts[id], [x, y] = t, name = this.p(x)?.name;
    const end = () => { a.done = true; };
    switch (a.kind) {
      case 'nSentinel': s.shields.push(x); this.give(id, 'n_shield', { name }); return end();
      case 'nLone': case 'nApprentice': case 'nMystic': this.look(id, x); return end();
      case 'nSeer':
        this.look(id, x);
        a.got.push(x);
        if (!isCenter(x) || a.got.length === 2) end();
        return;
      case 'nAlpha': this.swap(id, 'x', x); this.give(id, 'n_alpha', { name }); return end();
      case 'nInvestigator': {
        const role = this.look(id, x);
        a.got.push(x);
        if (isWolf(role) || role === 'nTanner') {
          const card = Object.values(s.cards).find((c) => c.uid === s.players.findIndex((o) => o.id === id)); // the card they started with
          card.as = isWolf(role) ? 'nWolf' : 'nTanner';
          this.give(id, 'n_became', { role: card.as });
          end();
        } else if (a.got.length === 2 || !this.targets(id).length) end();
        return;
      }
      case 'nRobber': this.swap(id, id, x); this.give(id, 'n_robbed', { name, role: s.cards[id].role }); return end();
      case 'nWitch':
        if (!a.got.length) { this.look(id, x); a.got.push(x); return; }
        this.swap(id, a.got[0], x);
        if (x === id) this.give(id, 'n_witchSelf'); else this.give(id, 'n_witch', { name });
        return end();
      case 'nTrouble': this.swap(id, x, y); this.give(id, 'n_swapped', { a: name, b: this.p(y).name }); return end();
      case 'nIdiot': {
        const ring = this.others(id), old = ring.map((o) => s.cards[o]), k = x === 'left' ? 1 : -1;
        ring.forEach((_, i) => { s.cards[ring[(i + k + ring.length) % ring.length]] = old[i]; });
        this.busy(id);
        this.give(id, x === 'left' ? 'n_left' : 'n_right');
        return end();
      }
      case 'nDrunk': this.swap(id, id, x); this.give(id, 'n_drunk', { n: Number(x[1]) + 1 }); return end();
      case 'nRevealer': {
        const role = this.look(id, x);
        if (!isWolf(role) && role !== 'nTanner') s.open.push(x);
        return end();
      }
      case 'nCurator': s.tokens[x] = s.pile.shift(); this.give(id, 'n_curated', { name }); return end();
      case 'nDoppel': {
        const role = s.cards[x].role;
        this.busy(id);
        this.p(id).copied = role;
        s.cards[id].as = role;
        this.give(id, 'n_copied', { name, role });
        if (AT_ONCE.includes(role)) this.wake(id, role); else end();
        return;
      }
      default: throw new Error('No action ' + a.kind);
    }
  }

  /** Time is over: compulsory choices are made at random, the others are lost. */
  closeStep() {
    for (const id of Object.keys(this.s.acts)) {
      for (let i = 0; i < 4 && !this.s.acts[id].done && this.must(id); i++) {
        const t = this.targets(id);
        this.perform(id, this.s.acts[id].kind === 'nWitch' && t.includes(id) ? [id] : [this.pick(t)]);
      }
    }
  }

  // ---------- day, vote, end ----------
  startDay() {
    const s = this.s;
    Object.assign(s, { phase: 'day', rest: false, acts: {}, seq: s.seq + 1 });
    for (const [id, token] of Object.entries(s.tokens)) this.give(id, 'n_token_' + token);
    this.timer(s.times.discuss);
    this.tell('n_day');
    this.scheduleBots();
  }
  restartTalk() { this.timer(this.s.times.discuss); }
  startVote() {
    const s = this.s;
    Object.assign(s, { phase: 'vote', votes: {}, seq: s.seq + 1 });
    if (s.mode === 'online') this.timer(s.times.vote); else s.deadline = null;
    this.tell('n_vote');
    this.scheduleBots();
  }
  finish() {
    const s = this.s, ids = s.players.map((x) => x.id), role = Object.fromEntries(ids.map((id) => [id, this.finalRole(id)]));
    const got = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const to of Object.values(s.votes)) got[to]++;
    const safe = new Set(ids.filter((id) => role[id] === 'nPrince'));
    for (const id of ids) if (role[id] === 'nBodyguard' && s.votes[id]) safe.add(s.votes[id]);
    const open = ids.filter((id) => !safe.has(id)), most = Math.max(0, ...open.map((id) => got[id]));
    const dead = most >= 2 ? open.filter((id) => got[id] === most) : []; // one vote each, or less: nobody dies
    for (let i = 0; i < dead.length; i++) { // grows while hunters fall
      const to = role[dead[i]] === 'nHunter' ? s.votes[dead[i]] : null;
      if (to && !safe.has(to) && !dead.includes(to)) dead.push(to);
    }
    const some = (list, r) => list.some((id) => (r === 'wolf' ? isWolf(role[id]) : role[id] === r));
    const winners = !dead.length ? [some(ids, 'wolf') ? 'wolves' : 'village']
      : some(dead, 'nTanner') ? ['tanner', ...(some(dead, 'wolf') ? ['village'] : [])]
        : some(dead, 'wolf') ? ['village']
          : some(dead, 'nMinion') ? [some(ids, 'wolf') ? 'wolves' : 'village']
            : some(ids, 'wolf') || some(ids, 'nMinion') ? ['wolves'] : [];
    const side = (id) => { const team = NIGHT[role[id]].team; return team === 'changing' ? 'village' : team; };
    for (const id of dead) this.p(id).alive = false;
    s.winner = winners.length === 2 ? 'both' : winners[0] ?? 'none';
    s.result = {
      got, dead, winners, votes: { ...s.votes }, role, saved: open.length === ids.length ? [] : ids.filter((id) => safe.has(id) && got[id] >= 2 && got[id] >= most),
      won: ids.filter((id) => (side(id) === 'tanner' ? winners.includes('tanner') && dead.includes(id) : winners.includes(side(id)))),
    };
    Object.assign(s, { phase: 'end', deadline: null, seq: s.seq + 1 });
    this.tell('n_win_' + s.winner);
  }

  // ---------- driving ----------
  get ready() {
    const s = this.s, all = (done) => s.players.every((x) => done(x.id));
    return s.phase === 'deal' ? s.mode === 'pass' || all((id) => s.acks.includes(id)) : s.phase === 'vote' ? all((id) => s.votes[id]) : s.phase !== 'night';
  }
  next() {
    if (!this.ready) return;
    const go = { deal: 'startNight', day: 'startVote', vote: 'finish' }[this.s.phase];
    if (go) this[go]();
  }
  moreTime(sec = 60) { if (this.s.phase === 'day') { this.s.deadline = Math.max(this.s.deadline, this.now()) + sec * 1000; this.s.total = Math.max(this.s.total, this.s.deadline - this.now()); } }
  setOnline(id, on) {
    const x = this.p(id);
    if (!x) return;
    Object.assign(x, { on, offAt: on ? 0 : this.now(), auto: on ? false : x.auto });
  }
  scheduleBots() {
    const s = this.s, now = this.now(), span = s.phase === 'day' ? Math.min(25000, s.times.discuss * 500) : 7000;
    for (const x of s.players) if (x.bot || x.auto) s.botAt[x.id] = now + 1000 + this.rng() * span;
  }
  tick() {
    const s = this.s, now = this.now();
    let changed = false;
    if (s.phase === 'end') return false;
    for (const x of s.players) {
      if (!x.on && !x.auto && x.offAt && now - x.offAt > s.times.offline * 1000) { x.auto = true; s.botAt[x.id] = now; changed = true; }
      if (!(x.bot || x.auto) || !(s.botAt[x.id] <= now)) continue;
      delete s.botAt[x.id];
      const m = s.phase === 'deal' ? { a: 'ack' } : s.phase === 'day' && x.bot ? dayBot(this, x) : s.phase === 'vote' && !s.votes[x.id] ? voteBot(this, x) : null;
      if (m && this.submit(x.id, m)) changed = true;
    }
    if (s.phase === 'deal' && s.mode === 'online' && this.ready) { this.startNight(); return true; }
    if (s.deadline === null || now < s.deadline) return changed;
    if (s.phase === 'night') {
      if (!s.rest) this.closeStep();
      if (!s.rest && s.mode === 'pass') { s.rest = true; s.seq++; this.timer(s.times.rest); this.tell('n_sleep'); } else this.nextStep();
      return true;
    }
    if (s.phase === 'day' && s.autoTalk) { this.startVote(); return true; }
    if (s.phase === 'vote') { this.finish(); return true; }
    return changed;
  }

  // ---------- choices ----------
  submit(id, m) {
    const s = this.s, x = this.p(id);
    if (!x || !m || typeof m !== 'object') return false;
    if (m.a === 'ack' && s.phase === 'deal' && !s.acks.includes(id)) { s.acks.push(id); return true; }
    if (m.a === 'claim' && ['day', 'vote'].includes(s.phase)) {
      if (m.role === null) { delete s.claims[id]; return true; }
      if (!own(NIGHT, m.role)) return false;
      s.claims[id] = { role: m.role, say: x.bot && Array.isArray(m.say) ? m.say : [] };
      return true;
    }
    if (s.phase === 'night' && !s.rest && own(s.acts, id) && !s.acts[id].done) {
      if (m.a === 'skip' && !this.must(id)) { s.acts[id].done = true; return true; }
      if (m.a !== 'pick' || !Array.isArray(m.t)) return false;
      const t = [...new Set(m.t)], ok = this.targets(id);
      if (t.length !== this.taskOf(id).n || !t.every((y) => ok.includes(y))) return false;
      this.perform(id, t);
      return true;
    }
    if (s.phase === 'vote' && m.a === 'pick' && Array.isArray(m.t)) {
      if (!m.t.length) { delete s.votes[id]; return true; }
      if (m.t.length !== 1 || m.t[0] === id || !this.p(m.t[0])) return false;
      s.votes[id] = m.t[0];
      return true;
    }
    return false;
  }

  // ---------- views: what each device may know ----------
  publicView() {
    const s = this.s, end = s.phase === 'end', st = s.steps[s.step];
    return {
      one: true, mode: s.mode, ballot: s.ballot, phase: s.phase, round: 1, seq: s.seq, card: null, story: s.story, log: [], outs: [], ready: this.ready, winner: s.winner,
      left: s.deadline === null ? null : Math.max(0, s.deadline - this.now()), total: s.total,
      counts: s.hidden && !end ? null : s.counts,
      night: s.phase === 'night' ? { n: s.step + 1, of: s.steps.length, role: st?.role ?? null, late: !!st?.late, rest: s.rest } : null,
      vote: s.phase === 'vote' ? { done: Object.keys(s.votes).length, of: s.players.length } : null,
      center: end ? this.centers.map((c) => s.cards[c].role) : null,
      result: end ? { ...s.result, votes: s.ballot === 'open' ? s.result.votes : null, got: s.ballot === 'secret' ? null : s.result.got } : null,
      players: s.players.map((x) => ({
        id: x.id, name: x.name, bot: x.bot, alive: x.alive, on: x.on, auto: x.auto, shield: s.shields.includes(x.id), token: own(s.tokens, x.id),
        claim: s.claims[x.id] ?? null, role: end ? s.result.role[x.id] : s.open.includes(x.id) ? s.cards[x.id].role : null,
        ...(end ? { first: x.first, tokenId: s.tokens[x.id] ?? null } : {}),
      })),
    };
  }
  viewFor(id) {
    const s = this.s, x = this.p(id), notes = s.notes[id] ?? [];
    return {
      ...this.publicView(), myVote: s.votes[id] ?? null, task: s.phase === 'night' && !s.rest ? this.taskOf(id) : null,
      me: { id, name: x.name, alive: x.alive, role: x.first, copied: x.copied, acked: s.acks.includes(id), pack: [], lovers: [], news: notes, journal: notes, won: s.result?.won.includes(id) ?? null },
    };
  }
  /** One shared device at night: what whoever has their eyes open should see during this call. */
  tableView() {
    const s = this.s, v = this.publicView(), ids = s.phase === 'night' && !s.rest ? Object.keys(s.acts) : [], id = ids[0];
    if (!id) return { ...v, task: null, me: null };
    const news = ids.length === 1 ? (s.notes[id] ?? []).slice(s.from[id])
      : [s.steps[s.step].role === 'nMason' ? { k: 'n_masonsAll', p: { names: this.names(ids) } } : { k: 'n_pack', p: { names: this.names(this.pack()) } }];
    return { ...v, task: this.taskOf(id), me: { id, name: this.p(id).name, alive: true, news, pack: [] } };
  }
  narratorView() {
    const s = this.s;
    return { ...this.publicView(), narrator: { roles: Object.fromEntries(s.players.map((x) => [x.id, this.finalRole(x.id)])), first: Object.fromEntries(s.players.map((x) => [x.id, x.first])), center: this.centers.map((c) => s.cards[c].role) } };
  }
}
