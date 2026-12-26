// The rules engine. Runs only on the host device.
// State (`this.s`) is plain JSON so a game can be saved and restored.
// It never produces sentences: only keys and parameters, translated on each device.

import { ROLES, EVENTS, EVENT_CHANCE, GIFTS, OPEN_TURNS, TIMES, TURNS, roleProblems } from './rules.js';
import { botAct } from './bots.js';

/** The call in which each kind of night task is done. */
const TURN_OF = { hunt: 'wolf', idle: 'wolf', guard: 'guard', see: 'seer', consult: 'medium', brew: 'witch', link: 'cupid', suspect: 'village', immune: 'village' };
const HURRY = 6000; // with open eyes: what is left once everybody has chosen, to change one's mind
const count = (list) => list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());

export class Game {
  /**
   * @param {object} o
   * @param {{id:string,name:string,bot?:boolean}[]} o.players
   * @param {Record<string,number>} o.roles      how many of each role
   * @param {'online'|'pass'|'narrator'} o.mode  who drives the choices
   * @param {'closed'|'open'} o.eyes            den: one call after the other, or everybody at once
   * @param {boolean} o.twisted                  random events on or off
   * @param {boolean} o.autoTalk                 open the vote when the discussion time is over
   * @param {'open'|'count'|'secret'} o.ballot  what is told about votes
   * @param {Record<string,string[]>} o.force    test hook: events to draw first, by slot
   */
  constructor(o, env = {}) {
    this.rng = env.rng ?? Math.random;
    this.now = env.now ?? Date.now;
    if (o.state) { this.s = o.state; this.s.potions ??= { heal: true, poison: true }; return; }
    const problems = roleProblems(o.roles, o.players.length);
    if (problems.length) throw new Error('Invalid roles: ' + problems.join(', '));
    const deck = this.shuffle(Object.entries(o.roles).flatMap(([r, n]) => Array(n).fill(r)));
    this.s = {
      mode: o.mode ?? 'online',
      twisted: !!o.twisted,
      autoTalk: o.autoTalk ?? true,
      ballot: o.ballot ?? 'open',
      eyes: o.eyes ?? 'closed',
      force: o.force ?? {},
      times: { ...TIMES, ...o.times },
      start: { ...o.roles },
      cast: o.draw ? null : Object.keys(o.roles).filter((r) => o.roles[r]), // the roles dealt, if they were agreed in the open
      players: o.players.map((p, i) => ({
        id: p.id, name: p.name, bot: !!p.bot, role: deck[i], first: deck[i],
        alive: true, on: true, offAt: 0, auto: false, cause: null, round: 0,
      })),
      phase: 'deal', round: 0, deadline: null, seq: 1,
      acks: [], pairs: [], used: [], shown: {}, news: {}, journal: {}, log: [], outs: [],
      flags: {}, card: null, story: null, night: null, vote: null, winner: null,
      event: null, botAt: {}, sus: {}, potions: { heal: true, poison: true }, spared: [], shot: null,
    };
    const first = (role) => this.s.players.filter((x) => x.role === role);
    for (const x of first('minion')) this.give(x.id, 'minion', { names: first('wolf').map((w) => w.name) });
    for (const x of first('mason')) {
      const names = first('mason').filter((o) => o !== x).map((o) => o.name);
      this.give(x.id, names.length ? 'masons' : 'masonAlone', { names });
    }
    this.tell('deal');
    this.scheduleBots();
  }

  static restore(state, env) { return new Game({ state }, env); }

  // ---------- helpers ----------
  pick(list) { return list[Math.floor(this.rng() * list.length)]; }
  shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  p(id) { return this.s.players.find((x) => x.id === id); }
  get alive() { return this.s.players.filter((x) => x.alive); }
  get wolves() { return this.alive.filter((x) => x.role === 'wolf'); }
  get others() { return this.alive.filter((x) => x.role !== 'wolf'); }
  /** Somebody (person or stand-in bot) can act for this player right now. */
  present(x) { return x.bot || x.auto || x.on; }
  timer(sec) { this.s.deadline = this.s.mode === 'online' ? this.now() + sec * 1000 : null; }
  tell(k, p = {}) { this.s.story = { k, p, v: Math.floor(this.rng() * 1000), n: this.s.seq }; }
  note(k, p = {}) { this.s.log.push({ k, p, r: this.s.round }); }
  give(id, k, p = {}) {
    const item = { k, p, r: this.s.round };
    (this.s.news[id] ??= []).push(item);
    (this.s.journal[id] ??= []).push(item);
  }
  enter(phase) { this.s.phase = phase; this.s.seq++; this.s.deadline = null; this.s.card = null; }

  draw(slot) {
    const s = this.s;
    if (!s.twisted) return null;
    const c = { alive: this.alive.length, wolves: this.wolves.length, others: this.others.length };
    const fits = (id) => EVENTS[id].slot === slot && !s.used.includes(id) && EVENTS[id].ok(c)
      && !(s.mode === 'narrator' && EVENTS[id].turn) && !(id === 'secret' && s.ballot === 'secret');
    let id = null;
    if (s.force[slot]?.length) {
      const wanted = s.force[slot].shift();
      if (wanted && fits(wanted)) id = wanted;
    } else if (this.rng() < EVENT_CHANCE[slot]) {
      const options = Object.keys(EVENTS).filter(fits);
      if (options.length) id = this.pick(options);
    }
    if (id) s.used.push(id);
    return id;
  }

  /** Shows a public event card over the current phase; `then` runs when it closes. */
  showCard(id, then) {
    this.s.card = { id, then };
    this.s.seq++;
    this.tell('ev_' + id);
    this.s.deadline = this.s.mode === 'narrator' ? null : this.now() + this.s.times.card * 1000;
  }
  closeCard() {
    const then = this.s.card?.then;
    this.s.card = null;
    this.s.deadline = null;
    if (then) this[then]();
  }

  /** Kills players and, in a chain, their lovers. Returns everybody who died. */
  kill(ids, cause) {
    const dead = [];
    const queue = ids.map((id) => [id, cause]);
    while (queue.length) {
      const [id, why] = queue.shift();
      const x = this.p(id);
      if (!x?.alive) continue;
      x.alive = false; x.cause = why; x.round = this.s.round;
      dead.push(id);
      for (const pair of this.s.pairs) {
        if (pair.includes(id)) queue.push([pair.find((o) => o !== id), 'heart']);
      }
    }
    return dead;
  }

  outcome() {
    if (this.s.players.some((x) => x.role === 'tanner' && x.cause === 'vote')) return 'tanner';
    const w = this.wolves.length, o = this.others.length;
    if (w === 0) return o === 0 ? 'none' : 'village';
    return w >= o ? 'wolves' : null;
  }
  finished() {
    const winner = this.outcome();
    if (!winner) return false;
    this.enter('end');
    this.s.winner = winner;
    this.tell('win_' + winner);
    this.note('win_' + winner);
    return true;
  }

  // ---------- night ----------
  beginFirst() { // human narrator only: Cupid links the lovers, nobody dies
    this.enter('first');
    this.tell('first');
  }

  beginNight() {
    const s = this.s;
    s.round++;
    s.news = {}; s.spared = []; s.outs = []; s.result = null; s.slots = 1;
    this.enter('night');
    const heir = this.alive.find((x) => x.role === 'apprentice');
    if (heir && !this.alive.some((x) => x.role === 'seer')) { heir.role = 'seer'; this.give(heir.id, 'promoted'); }
    const immunity = !!s.flags.immunity;
    s.flags = { safe: s.flags.safe ?? null };
    const event = immunity ? null : this.draw('night');
    s.event = immunity ? 'immunity' : event;
    s.night = { event: s.event, tasks: {}, picks: {}, lone: null, offer: null };
    if (event === 'lonewolf') s.night.lone = this.pick(this.wolves).id;
    if (event === 'traitor') s.night.offer = { to: this.pick(this.others).id, yes: null };
    for (const x of this.alive) s.night.tasks[x.id] = this.taskFor(x);
    const shut = s.mode === 'online' && s.eyes !== 'open';
    this.tell((shut ? 'shut' : 'night') + (s.round === 1 ? '1' : ''));
    if (s.mode === 'online') {
      // The village question is for everybody, so that it does not tell who has a power. Its answers are kept apart.
      s.night.poll = event === 'immunity' || immunity ? 'immune' : 'suspect';
      s.night.answers = {};
      for (const [id, t] of Object.entries(s.night.tasks)) if (t.must) s.night.tasks[id] = { kind: 'sleep' };
      const calls = !shut ? ['all', ...(this.called('witch') ? ['again'] : [])] : Object.keys(TURNS).filter((k) => k === 'wolf' || k === 'village' || (this.called(k)
        && (k !== 'cupid' || s.round === 1) && (k !== 'medium' || this.consultable.length)));
      Object.assign(s.night, { calls, call: -1, rest: true }); // first a pause, so that everybody settles down
      this.timer(s.times.settle);
    } else this.scheduleBots();
  }

  /** Den: the night goes one call at a time, with a pause between two calls. */
  nextCall() {
    const s = this.s, n = s.night;
    if (!n.rest) {
      if (n.call === n.calls.length - 1) return this.endNight();
      n.rest = true;
      s.seq++;
      this.tell('rest_' + n.calls[n.call]);
      return this.timer(s.times.rest);
    }
    Object.assign(n, { call: n.call + 1, rest: false });
    s.seq++;
    if (['witch', 'again'].includes(n.calls[n.call])) n.fate = this.fate(); // from now on ties are settled: she must see the real prey
    this.tell('call_' + n.calls[n.call]);
    this.timer(this.nightSpan());
    this.scheduleBots();
  }
  /** This role is called at night in this match, whoever is still alive. */
  called(role) { return !!(this.s.start[role] || (role === 'seer' && this.s.start.apprentice)); }
  /** May this player act now? On a single device the turns follow the person who holds it. */
  awake(id, what = null) {
    const n = this.s.night;
    if (!n.calls) return true;
    if (n.rest) return false;
    const call = n.calls[n.call], open = !!OPEN_TURNS[call];
    return (what !== 'offer' && (open || (call === 'village' && !!n.poll) || TURN_OF[n.tasks[id].kind] === call))
      || (what !== 'task' && n.call === n.calls.length - 1 && n.offer?.to === id);
  }
  /** Is this player answering the village question, instead of using a power? */
  polled(id) {
    const n = this.s.night;
    if (!n.poll || n.rest) return false;
    const call = n.calls[n.call], { kind } = n.tasks[id];
    return OPEN_TURNS[call] ? kind === 'sleep' || (kind === 'brew') !== (call === 'again') : call === 'village';
  }
  /** What this player has to do right now, and where the answer goes. */
  taskNow(id) {
    const { poll, tasks } = this.s.night;
    return this.polled(id)
      ? { kind: poll, targets: this.alive.map((o) => o.id).filter((o) => poll === 'immune' || o !== id), n: 1, must: true }
      : tasks[id];
  }
  pickNow(id) { return this.bookOf(id)[id]; }
  bookOf(id) { return this.polled(id) ? this.s.night.answers : this.s.night.picks; }
  /** Everybody who was asked the village question tonight. */
  get asked() {
    const { poll, calls, tasks } = this.s.night;
    if (!poll) return [];
    return Object.keys(tasks).filter((id) => calls.at(-1) !== 'all' || tasks[id].kind === 'sleep');
  }

  /** Dead players voted out so far: the only ones a medium can ask about. */
  get consultable() { return this.s.players.filter((x) => !x.alive && x.cause === 'vote'); }

  taskFor(x) {
    const s = this.s, ev = s.night.event;
    const rest = this.alive.filter((o) => o.id !== x.id).map((o) => o.id);
    if (x.role === 'wolf') {
      if (ev === 'quiet') return { kind: 'idle', why: 'quiet' };
      if (ev === 'lonewolf' && s.night.lone !== x.id) return { kind: 'idle', why: 'lonewolf' };
      const task = { kind: 'hunt', targets: this.others.map((o) => o.id), n: ev === 'bloodmoon' ? 2 : 1 };
      if (ev === 'bite') task.bite = true;
      if (ev === 'scent') task.sniff = true;
      return task;
    }
    if (x.role === 'seer') return { kind: 'see', targets: rest, n: 1, confirm: true };
    if (x.role === 'guard') return { kind: 'guard', targets: this.alive.map((o) => o.id), n: 1 };
    if (x.role === 'witch' && (s.potions.heal || s.potions.poison)) {
      return { kind: 'brew', targets: s.potions.poison ? rest : [], n: 1, optional: true, heal: s.potions.heal };
    }
    if (x.role === 'medium' && this.consultable.length) {
      return { kind: 'consult', targets: this.consultable.map((o) => o.id), n: 1, confirm: true };
    }
    if (x.role === 'cupid' && s.mode !== 'narrator' && (s.mode === 'pass' || s.round === 1) && !s.shown['cupid_' + x.id] && rest.length >= 2) {
      return { kind: 'link', targets: rest, n: 2 };
    }
    if (s.mode === 'narrator') return { kind: 'sleep' };
    if (ev === 'immunity') return { kind: 'immune', targets: this.alive.map((o) => o.id), n: 1, must: true };
    return { kind: 'suspect', targets: rest, n: 1, must: true };
  }

  answer(x, target) { // what the seer or the medium learns
    const t = this.p(target);
    return x.role === 'seer'
      ? { k: 'seen', p: { name: t.name, role: t.role } }
      : { k: t.role === 'wolf' ? 'askedWolf' : 'askedGood', p: { name: t.name } };
  }

  /** Whom the pack kills or bites, once the guard has done his part. */
  fate() {
    const { tasks, picks, event } = this.s.night, of = (kind) => Object.keys(tasks).filter((id) => tasks[id].kind === kind);
    const chosen = (id) => picks[id]?.t ?? [], hunters = of('hunt');
    const safe = new Set([...of('guard').flatMap(chosen), this.s.flags.safe]);
    const victims = this.top(hunters.flatMap(chosen), event === 'bloodmoon' ? 2 : 1);
    let bitten = null;
    if (event === 'bite' && victims.length) {
      const voters = hunters.filter((id) => chosen(id).includes(victims[0]));
      if (voters.filter((id) => picks[id].bite).length * 2 > voters.length) bitten = victims.pop();
    }
    return { prey: victims.filter((id) => !safe.has(id)), bitten: safe.has(bitten) ? null : bitten };
  }
  /** The prey the witch may heal. Null when the device goes round: the wolves may not have chosen yet. */
  preyNow() { return this.s.mode === 'pass' ? null : (this.s.night.fate ?? this.fate()).prey; }

  endNight() {
    const s = this.s, { tasks, picks, event } = s.night;
    const of = (kind) => Object.keys(tasks).filter((id) => tasks[id].kind === kind);
    const chosen = (id) => picks[id]?.t ?? [];
    const village = (kind) => (s.night.poll === kind ? Object.values(s.night.answers).flatMap((a) => a.t) : of(kind).flatMap(chosen));

    // 1. lovers
    for (const id of of('link')) {
      if (chosen(id).length === 2) this.link(id, chosen(id));
    }
    // 2. the pack, the guard and the amulet
    const hunters = of('hunt'), amulet = event === 'immunity' ? this.top(village('immune'), 1)[0] : null;
    const fate = s.night.fate ?? this.fate(), bitten = fate.bitten === amulet ? null : fate.bitten;
    let prey = fate.prey.filter((id) => id !== amulet);
    // 3. the witch: one potion a night, each once in the whole game
    const poisoned = [];
    for (const id of of('brew')) {
      if (picks[id]?.heal) { prey = []; s.potions.heal = false; }
      else if (chosen(id).length) { poisoned.push(...chosen(id)); s.potions.poison = false; }
    }
    // 4. a missing survey answer costs the life of whoever was really there
    const silent = s.mode !== 'online' ? [] : (s.night.poll ? this.asked : Object.keys(tasks).filter((id) => tasks[id].must)).filter((id) => {
      const x = this.p(id);
      return !(s.night.poll ? s.night.answers : picks)[id]?.t.length && !x.bot && !x.auto && x.on;
    });
    // 5. knowledge (roles as they were during the night)
    for (const id of [...of('see'), ...of('consult')]) {
      if (chosen(id).length) {
        const a = this.answer(this.p(id), chosen(id)[0]);
        this.give(id, a.k, a.p);
      }
    }
    if (event === 'scent') {
      const nose = this.top(hunters.map((id) => picks[id]?.sniff).filter(Boolean), 1)[0];
      if (nose) for (const w of this.wolves) this.give(w.id, 'sniffed', { name: this.p(nose).name, role: this.p(nose).role });
    }
    const survey = village('suspect');
    // 6. deaths, then changes of side for whoever survived
    s.outs = [...this.kill(prey, 'wolves'), ...this.kill(poisoned, 'poison'), ...this.kill(silent, 'survey')];
    if (bitten && this.p(bitten).alive) this.convert(bitten, 'bitten');
    if (s.night.offer?.yes && this.p(s.night.offer.to).alive) this.convert(s.night.offer.to, 'turned');
    s.flags = {};
    this.dawn(survey);
  }

  /** The n most chosen ids; ties are broken at random. */
  top(ids, n) {
    const votes = [...count(ids)];
    return this.shuffle(votes).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id);
  }

  link(cupid, [a, b]) {
    this.s.shown['cupid_' + cupid] = true;
    this.s.pairs.push([a, b]);
    this.give(cupid, 'linked', { a: this.p(a).name, b: this.p(b).name });
    this.give(a, 'lover', { name: this.p(b).name });
    this.give(b, 'lover', { name: this.p(a).name });
  }

  convert(id, how) {
    const x = this.p(id);
    if (x.role === 'wolf') return;
    const pack = this.wolves;
    x.role = 'wolf';
    this.give(id, how, { names: pack.map((w) => w.name) });
    for (const w of pack) this.give(w.id, 'joined', { name: x.name });
  }

  dawn(survey) {
    const s = this.s, names = s.outs.map((id) => this.p(id).name);
    const ev = s.night.event;
    this.enter('dawn');
    s.dawn = { note: ev === 'bloodmoon' || ev === 'quiet' ? ev : null };
    this.tell(names.length === 0 ? 'dawn0' : names.length === 1 ? 'dawn1' : 'dawnMany', { names });
    if (s.dawn.note) this.note('ev_' + ev);
    this.note(names.length ? 'nightDeaths' : 'nightQuiet', { names });
    s.suspect = null;
    if (this.fires(s.outs)) { s.shot = 'ready'; return this.scheduleBots(); } // the last shot may still change who wins
    if (this.finished()) return;
    const suspected = this.top(survey.filter((id) => this.p(id).alive), 1)[0];
    if (suspected && this.draw('dawn')) {
      s.suspect = { id: suspected, gifts: this.shuffle(GIFTS).slice(0, 2), chosen: null };
    }
    this.scheduleBots();
  }

  /** A hunter killed by the pack or by the vote takes somebody along, unless the game is already decided. */
  fires(dead) {
    const x = dead.map((id) => this.p(id)).find((o) => o.role === 'hunter' && ['wolves', 'vote'].includes(o.cause));
    if (!x || !this.alive.length || ['village', 'tanner'].includes(this.outcome())) return false;
    this.s.accused = x.id;
    this.s.shown[x.id] = 'hunter';
    this.note('hunter', { name: x.name });
    return true;
  }

  openGift(i) {
    const s = this.s, g = s.suspect;
    if (!g || g.chosen !== null) return;
    g.chosen = i;
    const gift = g.gifts[i];
    if (gift === 'clue') {
      const about = this.pick(this.alive.filter((x) => x.id !== g.id));
      this.give(g.id, about.role === 'wolf' ? 'clueWolf' : 'clueGood', { name: about.name });
    } else {
      this.give(g.id, 'gift_' + gift);
      s.flags[{ shield: 'shield', extravote: 'extra', safenight: 'safe' }[gift]] = g.id;
    }
  }

  // ---------- day ----------
  beginDay() {
    const s = this.s;
    if (s.suspect && s.suspect.chosen === null) this.openGift(this.rng() < 0.5 ? 0 : 1);
    this.enter('day');
    s.spared = [];
    s.event = this.draw('day');
    s.vote = null;
    s.claims = [];
    if (s.event === 'witness') {
      const who = this.pick(this.alive);
      const good = this.pick(this.others.filter((x) => x.id !== who.id));
      this.give(who.id, 'witness', { name: good.name });
      s.witness = { id: who.id, name: good.name };
    }
    if (s.event === 'immunity') s.flags.immunity = true;
    if (s.event && !EVENTS[s.event].secret) {
      this.note('ev_' + s.event);
      this.showCard(s.event, 'talk');
    } else this.talk();
  }

  talk() {
    this.s.seq++;
    this.tell('day');
    this.s.deadline = this.now() + this.s.times.discuss * 1000;
    this.s.talkTotal = this.s.times.discuss;
    this.scheduleBots();
  }

  afterTalk() {
    if (this.s.event === 'truce') return this.dusk([]);
    if (this.s.event === 'chain') return this.beginChain();
    this.openVote('main', this.alive.map((x) => x.id), this.alive.map((x) => x.id), this.s.slots);
  }

  openVote(kind, candidates, voters, slots, sure = []) {
    const s = this.s;
    this.enter('vote');
    s.vote = {
      kind, candidates, voters, slots: s.event === 'double' && kind === 'main' ? 2 : slots,
      sure, votes: {}, counts: null, secret: s.event === 'secret',
    };
    this.tell(kind === 'main' ? 'vote' : kind === 'runoff' ? 'runoff' : 'lastvote',
      { names: candidates.map((id) => this.p(id).name) });
    this.timer(s.times.vote);
    this.scheduleBots();
  }

  quorum() {
    const n = this.s.vote.voters.filter((id) => this.present(this.p(id))).length;
    return Math.max(1, Math.ceil(n / 2));
  }

  weight(id) {
    return (this.p(id).role === 'mayor' ? 2 : 1) + (this.s.flags.extra === id ? 1 : 0);
  }

  ranking() {
    const { vote, flags } = this.s;
    const sum = new Map();
    if (vote.counts) for (const [id, n] of Object.entries(vote.counts)) sum.set(id, n);
    else for (const [from, to] of Object.entries(vote.votes)) sum.set(to, (sum.get(to) ?? 0) + this.weight(from));
    if (flags.shield) sum.delete(flags.shield);
    return [...sum].filter(([id, n]) => n > 0 && vote.candidates.includes(id))
      .sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
  }

  endVote() {
    const s = this.s, v = s.vote;
    const enough = v.counts ? true : Object.keys(v.votes).length >= this.quorum();
    const rank = enough ? this.ranking() : [];
    const quiet = v.secret || s.ballot === 'secret';
    s.result = { rank: quiet ? null : rank, enough, kind: v.kind, votes: quiet || v.counts || s.ballot !== 'open' ? null : { ...v.votes } };

    if (v.kind === 'last') {
      const winner = rank.length && (rank.length === 1 || rank[0].n > rank[1].n) ? rank[0].id : v.candidates[0];
      return this.lynch([winner], false);
    }
    let out = rank.map((r) => r.id);
    if (rank.length > v.slots) {
      const edge = rank[v.slots - 1].n;
      const sure = rank.filter((r) => r.n > edge).map((r) => r.id);
      const tied = rank.filter((r) => r.n === edge).map((r) => r.id);
      if (sure.length + tied.length === v.slots) out = [...sure, ...tied];
      else if (v.kind === 'runoff') out = sure;
      else {
        this.note('tie', { names: tied.map((id) => this.p(id).name) });
        return this.openVote('runoff', tied, v.voters, v.slots - sure.length, [...v.sure, ...sure]);
      }
    }
    this.lynch([...v.sure, ...out], true);
  }

  lynch(ids, twistAllowed) {
    const s = this.s;
    s.spared = ids.filter((id) => this.p(id).alive && this.p(id).role === 'prince');
    for (const id of s.spared) { s.shown[id] = 'prince'; this.note('spared', { name: this.p(id).name }); }
    ids = ids.filter((id) => !s.spared.includes(id));
    const twist = ids.length === 1 && twistAllowed && this.p(ids[0]).role !== 'hunter' ? this.draw('postvote') : null;
    if (twist === 'lastchance') {
      s.accused = ids[0];
      this.note('ev_lastchance', { name: this.p(ids[0]).name });
      return this.showCard('lastchance', 'askLastChance');
    }
    s.outs = this.kill(ids, 'vote');
    if (this.fires(s.outs)) return this.askVengeance();
    if (twist === 'vengeance' && !this.outcome()) {
      s.accused = ids[0];
      this.note('ev_vengeance', { name: this.p(ids[0]).name });
      return this.showCard('vengeance', 'askVengeance');
    }
    this.dusk(s.outs, ids);
  }

  askLastChance() {
    this.enter('lastpick');
    this.s.choice = [];
    this.tell('lastpick', { name: this.p(this.s.accused).name });
    this.timer(this.s.times.pick);
    this.scheduleBots();
  }
  endLastPick() {
    const { accused, choice } = this.s;
    if (choice.length < 2) return this.lynch([accused], false);
    const three = [accused, ...choice];
    this.openVote('last', three, this.alive.map((x) => x.id).filter((id) => !three.includes(id)), 1);
  }

  askVengeance() {
    this.enter('vengeance');
    this.s.choice = [];
    this.tell('vengeance', { name: this.p(this.s.accused).name });
    this.timer(this.s.times.pick);
    this.scheduleBots();
  }
  endVengeance() {
    const s = this.s;
    const taken = s.choice.length ? this.kill(s.choice, 'vengeance') : [];
    if (s.shot) return this.afterShot(taken);
    s.outs = [...s.outs, ...taken];
    this.dusk(s.outs, [s.accused]);
  }

  /** The hunter fell at night: a second look at the morning, then the day begins. */
  afterShot(taken) {
    const s = this.s, p = { name: this.p(s.accused).name, names: taken.map((id) => this.p(id).name) };
    s.shot = null;
    s.outs = taken;
    this.enter('dawn');
    s.dawn = { note: null };
    this.tell(taken.length ? 'shot' : 'noShot', p);
    if (taken.length) this.note('shot', p);
    if (!this.finished()) this.scheduleBots();
  }

  beginChain() {
    const s = this.s;
    this.enter('chain');
    const first = this.pick(this.alive).id;
    s.chain = { saved: [first], turn: first, last: this.alive.length >= 12 ? 2 : 1 };
    this.tell('chain', { name: this.p(first).name });
    this.timer(s.times.chain);
    this.scheduleBots();
  }
  get unsaved() { return this.alive.map((x) => x.id).filter((id) => !this.s.chain.saved.includes(id)); }
  chainSave(id) {
    const s = this.s, c = s.chain;
    c.saved.push(id);
    c.turn = id;
    s.seq++;
    if (this.unsaved.length <= c.last) {
      s.result = null;
      s.outs = this.kill(this.unsaved, 'chain');
      return this.dusk(s.outs);
    }
    this.timer(s.times.chain);
    this.scheduleBots();
  }

  /** End of the day. `voted`: who was chosen by the village (not the lovers dragged along). */
  dusk(outs, voted = []) {
    const s = this.s, names = outs.map((id) => this.p(id).name);
    this.enter('dusk');
    if (!outs.length && (s.event === 'truce' || s.event === 'chain')) s.result = null;
    s.outs = outs;
    this.tell(s.event === 'truce' ? 'duskTruce' : s.spared?.length && !names.length ? 'duskPrince' : names.length === 0 ? 'dusk0' : names.length === 1 ? 'dusk1' : 'duskMany',
      { names: names.length ? names : (s.spared ?? []).map((id) => this.p(id).name) });
    this.note(names.length ? 'dayDeaths' : 'dayQuiet', { names });
    if (this.finished()) return;
    if (voted.length && this.draw('dusk')) {
      for (const id of voted) {
        s.shown[id] = this.p(id).role;
        this.note('revealed', { name: this.p(id).name, role: this.p(id).role });
      }
      this.showCard('reveal', null);
    }
  }

  // ---------- driving ----------
  /** Everyone who has something to do has done it at least once. */
  allChosen() {
    const s = this.s;
    if (s.phase === 'deal') return s.players.every((x) => !this.present(x) || s.acks.includes(x.id));
    if (s.phase === 'night') {
      return this.alive.every((x) => {
        const t = this.taskNow(x.id);
        return !t.targets || t.optional || !this.awake(x.id, 'task') || !this.present(x) || (this.pickNow(x.id)?.t.length ?? 0) > 0;
      });
    }
    if (s.phase === 'vote') {
      return s.vote.counts !== null || s.vote.voters.every((id) => !this.present(this.p(id)) || s.vote.votes[id]);
    }
    return true;
  }

  /** The host (or a timer) moves the game on. */
  next(forced = false) {
    const s = this.s;
    if (s.card) return this.closeCard();
    if (!forced && ['deal', 'night', 'vote'].includes(s.phase) && !this.allChosen()) return;
    if (!forced && s.phase === 'night' && s.night.calls && s.autoTalk) return; // the calls follow the clock
    // on separate devices nobody may skip another player's personal choice
    if (!forced && s.mode === 'online' && ['lastpick', 'vengeance', 'chain'].includes(s.phase)) return;
    switch (s.phase) {
      case 'deal':
        if (s.mode === 'narrator' && s.players.some((x) => x.role === 'cupid')) return this.beginFirst();
        return this.beginNight();
      case 'first': return this.beginNight();
      case 'night': return s.night.calls ? this.nextCall() : this.endNight();
      case 'dawn': return s.shot ? this.askVengeance() : this.beginDay();
      case 'day': return this.afterTalk();
      case 'vote': return this.endVote();
      case 'lastpick': return this.endLastPick();
      case 'vengeance': return this.endVengeance();
      case 'chain': return this.chainSave(this.pick(this.unsaved));
      case 'dusk': return this.beginNight();
      default:
    }
  }

  moreTime(sec = 60) {
    if (this.s.phase !== 'day' || this.s.card || !this.s.deadline) return;
    this.s.deadline = Math.max(this.s.deadline, this.now()) + sec * 1000;
    this.s.talkTotal += sec;
  }

  setOnline(id, on) {
    const x = this.p(id);
    if (!x) return;
    x.on = on;
    x.offAt = on ? 0 : this.now();
    if (on) x.auto = false;
  }

  scheduleBots() {
    const s = this.s, now = this.now();
    s.botAt = {};
    for (const x of s.players) if (x.bot || x.auto) s.botAt[x.id] = now + 1000 + this.rng() * 7000;
  }

  /** Call often. Returns true when something changed. */
  tick() {
    const s = this.s, now = this.now(), before = s.seq;
    let changed = false;
    if (s.phase === 'end') return false;
    for (const x of s.players) {
      if (!x.on && !x.auto && !x.bot && now - x.offAt > s.times.offline * 1000) {
        x.auto = true;
        s.botAt[x.id] = now + 1500;
        changed = true;
      }
    }
    if (!s.card) {
      for (const x of s.players) {
        if ((x.bot || x.auto) && s.botAt[x.id] && now >= s.botAt[x.id]) {
          delete s.botAt[x.id];
          const act = botAct(this, x);
          if (act && this.submit(x.id, act)) changed = true;
          if (s.seq !== before) return true;
        }
      }
      if (s.phase === 'deal' && s.mode === 'online' && this.allChosen()) { this.next(); return true; }
    }
    if (s.deadline && now >= s.deadline) {
      if (s.phase === 'day' && !s.card && (!s.autoTalk || s.mode === 'narrator')) return changed;
      this.next(true);
      return true;
    }
    return changed;
  }

  // ---------- choices ----------
  /** Applies a choice after checking it. Returns true when it was accepted. */
  submit(id, m) {
    const s = this.s, x = this.p(id);
    if (!x || !m || s.card) return false;
    const targets = Array.isArray(m.t) ? [...new Set(m.t)].filter((t) => typeof t === 'string') : [];

    if (s.phase === 'deal' && m.a === 'ack') {
      if (!s.acks.includes(id)) s.acks.push(id);
      return true;
    }
    if (s.phase === 'vengeance' && id === s.accused && m.a === 'pick') {
      if (targets.length !== 1 || !this.p(targets[0])?.alive) return false;
      s.choice = targets;
      this.endVengeance();
      return true;
    }
    if (!x.alive) return false;

    switch (s.phase) {
      case 'night': {
        if (!this.submitNight(x, m, targets)) return false;
        const { calls, call, rest } = s.night;
        if (calls && !rest && calls[call] === 'all' && this.allChosen()) s.deadline = Math.min(s.deadline, this.now() + HURRY);
        return true;
      }
      case 'dawn':
        if (m.a !== 'gift' || s.suspect?.id !== id || s.suspect.chosen !== null || ![0, 1].includes(m.i)) return false;
        this.openGift(m.i);
        return true;
      case 'day': // only bots: people accuse each other out loud
        if (m.a !== 'accuse' || !(x.bot || x.auto) || !this.p(m.to)?.alive || m.to === id) return false;
        s.claims.push({ from: id, to: m.to });
        return true;
      case 'vote':
        if (m.a !== 'pick' || !s.vote.voters.includes(id) || targets.length > 1) return false;
        if (!targets.length) { delete s.vote.votes[id]; return true; }
        if (targets[0] === id || !s.vote.candidates.includes(targets[0])) return false;
        s.vote.votes[id] = targets[0];
        return true;
      case 'lastpick':
        if (m.a !== 'pick' || id !== s.accused || targets.length > 2) return false;
        if (targets.some((t) => t === id || !this.p(t)?.alive)) return false;
        s.choice = targets;
        if (m.ok && targets.length === 2) this.endLastPick();
        return true;
      case 'chain':
        if (m.a !== 'pick' || id !== s.chain.turn || targets.length !== 1 || !this.unsaved.includes(targets[0])) return false;
        this.chainSave(targets[0]);
        return true;
      default: return false;
    }
  }

  submitNight(x, m, targets) {
    const n = this.s.night, task = this.taskNow(x.id), book = this.bookOf(x.id), old = book[x.id];
    if (m.a === 'offer') {
      if (n.offer?.to !== x.id || !this.awake(x.id, 'offer')) return false;
      n.offer.yes = !!m.yes;
      return true;
    }
    if (!task.targets || old?.done || !this.awake(x.id, 'task')) return false;
    if (m.a === 'pick') {
      if (task.kind === 'brew' && m.heal) {
        const prey = this.preyNow();
        if (!task.heal || (prey && !prey.length)) return false;
        book[x.id] = { t: [], heal: true };
        return true;
      }
      if (targets.length > task.n || targets.some((t) => !task.targets.includes(t))) return false;
      book[x.id] = {
        t: targets,
        bite: !!(task.bite && m.bite),
        sniff: task.sniff && task.targets.includes(m.sniff) ? m.sniff : null,
      };
      return true;
    }
    if (m.a === 'confirm' && task.confirm && old?.t.length) {
      old.done = true;
      old.answer = this.answer(x, old.t[0]);
      return true;
    }
    return false;
  }

  // ---------- human narrator on one device ----------
  /** Who to wake, in order. Roles whose players are all dead are still called. */
  nightSteps() {
    const s = this.s, steps = [];
    const holders = (role) => this.alive.filter((x) => x.role === role).map((x) => x.id);
    const wolves = s.night.lone ? [s.night.lone] : holders('wolf');
    steps.push({ role: 'wolf', ids: wolves, task: s.night.tasks[wolves[0]] });
    for (const role of ['guard', 'witch', 'seer', 'medium']) {
      if (!this.called(role) || (role === 'medium' && !this.consultable.length)) continue;
      const ids = holders(role);
      if (!ids.length) steps.push({ role, ids: [], dead: true });
      for (const id of ids) {
        const task = s.night.tasks[id];
        steps.push(task.targets ? { role, ids: [id], task: task.kind === 'brew' ? { ...task, prey: this.preyNow() } : task } : { role, ids: [], dead: true });
      }
    }
    if (s.night.offer) steps.push({ role: 'traitor', ids: [s.night.offer.to], task: { kind: 'offer' } });
    return steps;
  }
  /** The narrator records what the woken players pointed at. */
  narrate(ids, m) { return ids.map((id) => this.submit(id, m)).every(Boolean); }
  narrateLovers(cupid, pair) {
    const ok = this.s.phase === 'first' && this.p(cupid)?.role === 'cupid' && !this.s.shown['cupid_' + cupid]
      && pair.length === 2 && pair[0] !== pair[1] && pair.every((id) => this.p(id) && id !== cupid);
    if (ok) this.link(cupid, pair);
    return ok;
  }
  narrateDay(minutes, out) {
    if (this.s.phase !== 'day') return;
    this.s.slots = Math.max(1, Math.min(3, out | 0));
    const sec = Math.max(1, Math.min(60, minutes | 0)) * 60;
    this.s.deadline = this.now() + sec * 1000;
    this.s.talkTotal = sec;
  }
  narrateVotes(counts) {
    if (this.s.phase !== 'vote') return;
    this.s.vote.counts = Object.fromEntries(Object.entries(counts).map(([id, n]) => [id, Math.max(0, n | 0)]));
    this.endVote();
  }

  // ---------- what each device may see ----------
  nightSpan() {
    const { calls, call, rest } = this.s.night ?? {}, t = this.s.times;
    return !calls ? t.night : call < 0 ? t.settle : rest ? t.rest : TURNS[calls[call]] ?? OPEN_TURNS[calls[call]];
  }
  /** Public facts only. */
  publicView() {
    const s = this.s, over = s.phase === 'end';
    const v = {
      phase: s.phase, round: s.round, seq: s.seq, story: s.story, mode: s.mode, twisted: s.twisted, ballot: s.ballot, cast: s.cast ?? null,
      left: s.deadline ? Math.max(0, s.deadline - this.now()) : null,
      total: (s.card ? s.times.card : { night: this.nightSpan(), vote: s.times.vote, chain: s.times.chain, lastpick: s.times.pick, vengeance: s.times.pick, day: s.talkTotal }[s.phase] ?? 0) * 1000,
      card: s.card?.id ?? null,
      log: s.log,
      ready: s.phase === 'night' && s.night.calls ? false : this.allChosen(), // it would tell whether anybody is awake
      players: s.players.map((x) => ({
        id: x.id, name: x.name, bot: x.bot, alive: x.alive, on: x.on, auto: x.auto,
        role: over ? x.role : s.shown[x.id] ?? null,
        was: over && x.first !== x.role ? x.first : null,
      })),
    };
    if (s.phase === 'night' && s.night.calls) {
      const { calls, call, rest } = s.night;
      v.night = { eyes: s.eyes ?? 'closed', calls, n: call + 1, of: calls.length, call: calls[call] ?? null, rest };
    }
    if (['dawn', 'dusk', 'end'].includes(s.phase)) v.outs = s.outs;
    if (s.phase === 'dawn') { v.note = s.dawn.note; v.favour = !!s.suspect; }
    if (s.phase === 'dusk' || (s.phase === 'end' && s.result)) v.result = s.result ?? null;
    if (s.phase === 'dusk') v.spared = s.spared ?? [];
    if (s.phase === 'dawn') v.shot = !!s.shot;
    if (s.phase === 'day' && s.event && !EVENTS[s.event].secret) v.event = s.event;
    if (['day', 'vote'].includes(s.phase)) v.claims = s.claims;
    if (s.phase === 'vote') {
      const t = s.vote;
      v.vote = {
        kind: t.kind, candidates: t.candidates, voters: t.voters, slots: t.slots, secret: t.secret || s.ballot !== 'open',
        done: Object.keys(t.votes).length, need: this.quorum(),
        votes: t.secret || s.ballot !== 'open' || s.mode === 'pass' ? null : t.votes,
      };
    }
    if (s.phase === 'lastpick' || s.phase === 'vengeance') v.accused = s.accused;
    if (s.phase === 'chain') v.chain = { saved: s.chain.saved, turn: s.chain.turn, last: s.chain.last };
    if (over) v.winner = s.winner;
    return v;
  }

  /** Public facts plus what this player privately knows. */
  viewFor(id) {
    const s = this.s, x = this.p(id), v = this.publicView();
    if (!x) return v;
    const wolf = x.role === 'wolf';
    v.me = {
      id, name: x.name, role: x.role, alive: x.alive, acked: s.acks.includes(id),
      pack: wolf ? this.s.players.filter((w) => w.role === 'wolf' && w.id !== id).map((w) => w.id) : [],
      lovers: s.pairs.filter((p) => p.includes(id)).map((p) => p.find((o) => o !== id)),
      journal: s.journal[id] ?? [],
      news: s.news[id] ?? [],
    };
    if (s.phase === 'night' && x.alive) {
      v.task = this.awake(id, 'task') ? { ...this.taskNow(id) } : { kind: 'wait' };
      if (v.task.kind === 'brew') v.task.prey = this.preyNow();
      v.pick = this.pickNow(id) ?? null;
      if (s.night.offer?.to === id && this.awake(id, 'offer')) v.offer = { yes: s.night.offer.yes };
      if (wolf && this.awake(id, 'task') && !this.polled(id)) {
        v.packEvent = ['immunity', 'traitor'].includes(s.night.event) ? null : s.night.event;
        v.packPicks = Object.fromEntries(this.wolves.filter((w) => w.id !== id && s.night.picks[w.id])
          .map((w) => [w.id, s.night.picks[w.id]]));
      }
    }
    if (s.phase === 'dawn' && s.suspect?.id === id) v.gift = { chosen: s.suspect.chosen };
    if (s.phase === 'vote') v.myVote = s.vote.votes[id] ?? null;
    if (s.phase === 'lastpick' && s.accused === id) v.choice = s.choice;
    return v;
  }

  /** Everything, for a human narrator. */
  narratorView() {
    const s = this.s, v = this.publicView();
    v.ready = this.allChosen();
    v.narrator = {
      roles: Object.fromEntries(s.players.map((x) => [x.id, x.role])),
      pairs: s.pairs, news: s.news, event: s.event,
      picks: s.phase === 'night' ? s.night.picks : null,
      witness: s.phase === 'day' && s.event === 'witness' ? s.witness : null,
      steps: s.phase === 'night' && s.mode === 'narrator' ? this.nightSteps() : null,
      cupids: s.phase === 'first'
        ? s.players.filter((x) => x.role === 'cupid').map((x) => ({ id: x.id, done: !!s.shown['cupid_' + x.id] })) : null,
    };
    return v;
  }
}

export const teamOf = (role) => ROLES[role].team;
