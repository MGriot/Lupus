// Bots for the one-night game. They use only their own notes and what everybody can see, plus a small
// "intuition" that stands in for the tells people read at a table.
import { NIGHT, isWolf } from './night-rules.js';

export const nightTuning = { intuition: 0.1 };
const notesOf = (g, id) => g.s.notes[id] ?? [];

export function nightBot(g, id, task) {
  if (!task.targets.length) return { a: 'skip' };
  if (task.kind === 'nCurator' && g.rng() < 0.2) return { a: 'skip' };
  let from = task.targets;
  if (task.kind === 'nSeer' && !task.more) from = from.filter((t) => (g.rng() < 0.5) !== /^c\d$/.test(t));
  if (task.kind === 'nAlpha') from = from.filter((t) => !g.pack().includes(t));
  if (!from.length) from = task.targets;
  return { a: 'pick', t: g.shuffle(from).slice(0, task.n) };
}

/** The role a bot believes it has now. */
function belief(g, x) {
  let role = x.first;
  for (const { k, p } of notesOf(g, x.id)) {
    if (['n_copied', 'n_robbed', 'n_now', 'n_became'].includes(k)) role = p.role === 'nDoppel' ? role : p.role;
    if (k === 'n_token_claw') role = 'nWolf';
    if (k === 'n_token_brand') role = 'nVillager';
    if (k === 'n_token_cudgel') role = 'nTanner';
  }
  return role;
}
const mates = (g, x) => notesOf(g, x.id).filter((n) => ['n_pack', 'n_minion'].includes(n.k)).flatMap((n) => n.p.names);

/** What a bot says out loud during the discussion. */
export function dayBot(g, x) {
  if (g.s.claims[x.id]) return null;
  const role = belief(g, x), notes = notesOf(g, x.id);
  if (NIGHT[role].team === 'wolves') {
    const seen = notes.find((n) => n.k === 'n_center' && !isWolf(n.p.role)), taken = Object.values(g.s.claims).map((c) => c.role);
    const quiet = ['nVillager', 'nInsomniac', 'nHunter', 'nDrunk'].filter((r) => (g.s.hidden || g.s.counts[r]) && (r === 'nVillager' || !taken.includes(r)));
    return { a: 'claim', role: seen?.p.role ?? (quiet.length ? g.pick(quiet) : 'nVillager'), say: [] };
  }
  if (role === 'nTanner') return { a: 'claim', role: g.pick(['nVillager', 'nSeer']), say: [] };
  return { a: 'claim', role: x.first, say: notes.filter((n) => ['n_saw', 'n_center'].includes(n.k)).slice(0, 2) };
}

export function voteBot(g, x) {
  const ids = g.s.players.map((o) => o.id).filter((id) => id !== x.id), role = belief(g, x), claims = Object.entries(g.s.claims);
  const wolfTeam = NIGHT[role].team === 'wolves', friends = mates(g, x), notes = notesOf(g, x.id);
  const score = (id) => {
    const o = g.p(id), mine = g.s.claims[x.id]?.role, his = g.s.claims[id]?.role;
    let n = g.rng() * 0.6;
    for (const [from, c] of claims) for (const { p } of c.say) if (from !== id && p.name === o.name) n += isWolf(p.role) ? 1.2 : -0.3;
    if (wolfTeam) return n - (friends.includes(o.name) ? 5 : 0);
    if (isWolf(g.finalRole(id))) n += nightTuning.intuition;
    for (const { k, p } of notes) {
      if (['n_saw', 'n_robbed'].includes(k) && p.name === o.name) n += k === 'n_robbed' ? -1 : isWolf(p.role) ? 3 : -1.5;
      if (k === 'n_masons' && p.names.includes(o.name)) n -= 3;
    }
    if (o.id && g.s.open.includes(id)) n -= 2;
    if (his && NIGHT[his].max === 1) {
      if (his === mine) n += 1.5;
      if (claims.some(([from, c]) => from !== id && c.role === his)) n += 0.6;
    }
    return n;
  };
  const ranked = ids.map((id) => [score(id), id]).sort((a, b) => b[0] - a[0]);
  return { a: 'pick', t: [ranked[0][1]] };
}
