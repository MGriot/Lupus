// Bots play from their role, their journal and public votes, plus a small "intuition" (see below).

const nameToId = (g, name) => g.s.players.find((x) => x.name === name)?.id;

/** What this player has learned for certain: ids of wolves and of innocents. */
function facts(g, x) {
  const bad = new Set(), good = new Set([x.id, ...g.alive.filter((o) => g.s.shown[o.id] === 'prince').map((o) => o.id)]);
  for (const { k, p } of g.s.journal[x.id] ?? []) {
    if (k === 'masons' || k === 'minion') p.names.forEach((name) => good.add(nameToId(g, name))); // people on my side
    const id = p.name && nameToId(g, p.name);
    if (!id) continue;
    if (k === 'seen' || k === 'sniffed') (p.role === 'wolf' ? bad : good).add(id);
    if (k === 'clueWolf') bad.add(id);
    if (k === 'clueGood' || k === 'witness') good.add(id);
  }
  return { bad, good };
}

/**
 * A stable personal suspicion, so that a bot does not change its mind at random.
 * `intuition` stands in for the tells people read at the table: without it wolves win almost every
 * bot game. It only tilts the guess; the bot never learns a role from it.
 */
export const tuning = { intuition: 0.3 };
/** The minion plays for the pack too, but only knows the wolves of the first night. */
const wolfish = (x) => x.role === 'wolf' || x.role === 'minion';
const isFriend = (g, x, id) => (x.role === 'wolf' ? g.p(id).role === 'wolf' : facts(g, x).good.has(id));
function suspicion(g, x, id) {
  const mine = (g.s.sus[x.id] ??= {});
  mine[id] ??= g.rng() + (!wolfish(x) && g.p(id).role === 'wolf' ? tuning.intuition : 0);
  return mine[id];
}

function mostSuspect(g, x, ids) {
  const { bad, good } = facts(g, x);
  const known = ids.filter((id) => bad.has(id));
  if (known.length) return g.pick(known);
  const open = ids.filter((id) => !good.has(id));
  const pool = open.length ? open : ids;
  return [...pool].sort((a, b) => suspicion(g, x, b) - suspicion(g, x, a))[0];
}

/** During the discussion: a seer who found a wolf speaks up, wolves bluff now and then. */
function accuse(g, x) {
  const ids = g.alive.map((o) => o.id).filter((id) => id !== x.id);
  const known = ids.filter((id) => facts(g, x).bad.has(id));
  if (wolfish(x)) {
    const prey = ids.filter((id) => !isFriend(g, x, id));
    return prey.length && g.rng() < 0.2 ? { a: 'accuse', to: g.pick(prey) } : null;
  }
  if (known.length) return g.rng() < 0.85 ? { a: 'accuse', to: g.pick(known) } : null;
  return g.rng() < 0.08 ? { a: 'accuse', to: mostSuspect(g, x, ids) } : null;
}

function chooseVote(g, x) {
  const v = g.s.vote;
  const ids = v.candidates.filter((id) => id !== x.id);
  if (!ids.length) return null;
  const crowd = v.secret || g.s.ballot !== 'open' ? [] : g.top(Object.values(v.votes).filter((id) => ids.includes(id)), 1);
  if (wolfish(x)) {
    const prey = ids.filter((id) => !isFriend(g, x, id) && g.s.shown[id] !== 'prince');
    if (crowd.length && (prey.includes(crowd[0]) || g.rng() < 0.25)) return crowd[0]; // sometimes betrays the pack to blend in
    return g.pick(prey.length ? prey : ids);
  }
  const { bad, good } = facts(g, x);
  const claims = (g.s.claims ?? []).filter((c) => ids.includes(c.to) && c.from !== x.id && !bad.has(c.from) && !good.has(c.to));
  if (claims.length && !ids.some((id) => bad.has(id)) && g.rng() < 0.75) return g.top(claims.map((c) => c.to), 1)[0];
  if (crowd.length && !good.has(crowd[0]) && !ids.some((id) => bad.has(id)) && g.rng() < 0.45) return crowd[0];
  return mostSuspect(g, x, ids);
}

/** Returns the message a bot would send in the current phase, or null. */
export function botAct(g, x) {
  const s = g.s;
  const one = (id) => (id ? { a: 'pick', t: [id] } : null);
  if (s.phase === 'deal') return { a: 'ack' };
  if (s.phase === 'vengeance' && s.accused === x.id) {
    return one(mostSuspect(g, x, g.alive.map((o) => o.id).filter((id) => !wolfish(x) || !isFriend(g, x, id))));
  }
  if (!x.alive) return null;
  switch (s.phase) {
    case 'night': {
      const task = s.night.tasks[x.id];
      if (s.night.offer?.to === x.id && s.night.offer.yes === null) g.submit(x.id, { a: 'offer', yes: g.rng() < 0.5 });
      if (!task.targets || !g.awake(x.id, 'task') || s.night.picks[x.id]?.t.length) return null;
      if (task.kind === 'hunt') {
        const mates = Object.entries(s.night.picks).filter(([id]) => g.p(id).role === 'wolf').map(([, p]) => p);
        const t = [...new Set([...mates.flatMap((p) => p.t), ...g.shuffle(task.targets)])].slice(0, task.n);
        return { a: 'pick', t, bite: mates.length ? mates[0].bite : g.rng() < 0.5, sniff: g.pick(task.targets) };
      }
      if (task.kind === 'brew') {
        const prey = g.preyNow() ?? [], known = task.targets.filter((id) => facts(g, x).bad.has(id));
        if (task.heal && prey.length && (prey.includes(x.id) || g.rng() < 0.6)) return { a: 'pick', t: [], heal: true };
        if (known.length) return one(g.pick(known));
        return task.targets.length && s.round > 2 && g.rng() < 0.3 ? one(mostSuspect(g, x, task.targets)) : null;
      }
      if (task.kind === 'suspect') return one(mostSuspect(g, x, task.targets));
      if (task.kind === 'link') return { a: 'pick', t: g.shuffle(task.targets).slice(0, 2) };
      if (task.kind === 'see') {
        const { bad, good } = facts(g, x);
        const fresh = task.targets.filter((id) => !bad.has(id) && !good.has(id));
        return one(g.pick(fresh.length ? fresh : task.targets));
      }
      return one(g.pick(task.targets));
    }
    case 'dawn':
      return s.suspect?.id === x.id ? { a: 'gift', i: g.rng() < 0.5 ? 0 : 1 } : null;
    case 'day': return accuse(g, x);
    case 'vote':
      return s.vote.voters.includes(x.id) && !s.vote.votes[x.id] ? one(chooseVote(g, x)) : null;
    case 'lastpick': {
      if (s.accused !== x.id) return null;
      const ids = g.alive.map((o) => o.id).filter((id) => id !== x.id);
      const ordered = g.shuffle(ids).sort((a, b) => suspicion(g, x, b) - suspicion(g, x, a));
      return { a: 'pick', t: ordered.slice(0, 2), ok: true };
    }
    case 'chain':
      return s.chain.turn === x.id ? one(g.pick(g.unsaved)) : null;
    default: return null;
  }
}
