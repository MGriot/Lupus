// Ready-made matches for any rules and number of players. Used by the den and by one-device games.
import { MAX_PLAYERS, ROLE_IDS, maxFor, minPlayers, mixRoles, roleAdvice, roleProblems, suggestRoles, wolvesFor } from './rules.js';
import { CENTER, NIGHT, NIGHT_IDS, NIGHT_MAX, NIGHT_MIN, nightAdvice, nightPresets, nightProblems } from './night-rules.js';

export const RULES = ['classic', 'twisted', 'one'];
export const minFor = (rules) => (rules === 'one' ? NIGHT_MIN : minPlayers(rules === 'twisted'));
export const maxPlayersFor = (rules) => (rules === 'one' ? NIGHT_MAX : MAX_PLAYERS);
export const roleIds = (rules) => (rules === 'one' ? NIGHT_IDS : ROLE_IDS);

export const maxOf = (rules, id, n) => (rules === 'one' ? NIGHT[id].max : maxFor(id, n));
/** Adds or removes villagers until the roles are as many as needed, as far as possible. */
export function fit(rules, n, roles) {
  const id = rules === 'one' ? 'nVillager' : 'villager', need = n + (rules === 'one' ? CENTER : 0);
  const total = roleIds(rules).reduce((sum, r) => sum + (roles[r] ?? 0), 0);
  return { ...roles, [id]: Math.min(maxOf(rules, id, n), Math.max(0, (roles[id] ?? 0) + need - total)) };
}
/** One role more or less in a hand-made match: the villagers make room, or fill the gap. */
export function tweak(rules, n, roles, id, delta) {
  const next = { ...roles, [id]: Math.min(maxOf(rules, id, n), Math.max(0, (roles[id] ?? 0) + delta)) };
  return id === 'villager' || id === 'nVillager' ? next : fit(rules, n, next);
}

// from: smallest table. roles: what is added to the wolves and the seer; the villagers fill the rest. wolves: more than usual.
const MATCHES = [
  { id: 'simple', level: 1, from: 4, roles: () => ({}) },
  { id: 'potions', level: 2, from: 7, roles: (n) => ({ witch: 1, hunter: 1, cupid: +(n >= 9) }) },
  { id: 'lovers', level: 2, from: 6, roles: (n) => ({ guard: 1, cupid: 1, medium: +(n >= 9) }) },
  { id: 'spirits', level: 2, from: 7, roles: (n) => ({ guard: 1, medium: 1, mayor: 1, minion: +(n >= 10) }) },
  { id: 'brothers', level: 2, from: 9, roles: (n) => ({ mason: 2, minion: 1, guard: +(n >= 11), hunter: +(n >= 13) }) },
  { id: 'court', level: 2, from: 8, roles: (n) => ({ prince: 1, mayor: 1, minion: 1, witch: +(n >= 11) }) },
  { id: 'gallows', level: 3, from: 8, roles: (n) => ({ tanner: 1, hunter: 1, guard: +(n >= 10), medium: +(n >= 12) }) },
  { id: 'heirs', level: 3, from: 9, roles: (n) => ({ apprentice: 1, minion: 1, witch: +(n >= 11) }) },
  { id: 'pack', level: 3, from: 6, wolves: 1, roles: (n) => ({ guard: 1, witch: 1, hunter: +(n >= 8), apprentice: +(n >= 10) }) },
  { id: 'everyone', level: 3, from: 18, roles: () => ({ apprentice: 1, guard: 1, witch: 1, hunter: 1, medium: 1, mason: 2, mayor: 1, prince: 1, cupid: 1, minion: 1, tanner: 1 }) },
];
function classicPresets(n) {
  const none = Object.fromEntries(ROLE_IDS.map((r) => [r, 0]));
  const fixed = MATCHES.filter((m) => n >= m.from).map((m) => ({ id: m.id, level: m.level, roles: fit('classic', n, { ...none, wolf: wolvesFor(n) + (m.wolves ?? 0), seer: 1, ...m.roles(n) }) }));
  const all = [{ id: 'usual', level: n < 9 ? 1 : 2, roles: suggestRoles(n) }, ...(n >= 6 ? [{ id: 'mix', level: 2, draw: 'mix' }] : []), ...fixed];
  const seen = new Set();
  return all.filter((p) => {
    if (p.draw) return true;
    const key = JSON.stringify(p.roles);
    if (seen.has(key) || !p.roles.villager || roleProblems(p.roles, n).length) return false;
    seen.add(key);
    return true;
  });
}

export const presetsFor = (rules, n) => (rules === 'one' ? nightPresets(n) : n >= minFor(rules) && n <= MAX_PLAYERS ? classicPresets(n) : []);

const spans = {};
/** For how many players a ready-made match exists: [[from, to], …]. */
export function spanOf(rules, id) {
  return spans[rules + id] ??= Array.from({ length: maxPlayersFor(rules) - minFor(rules) + 1 }, (_, i) => minFor(rules) + i)
    .filter((n) => presetsFor(rules, n).some((p) => p.id === id))
    .reduce((out, n) => { if (out.length && out[out.length - 1][1] === n - 1) out[out.length - 1][1] = n; else out.push([n, n]); return out; }, []);
}

/**
 * What will be played with this choice. An unknown preset falls back to the first one for n players.
 * @param {{preset?:string|null, roles?:object|null}} choice preset id, or 'custom' with its own roles
 */
export function resolve(rules, n, choice = {}) {
  const presets = presetsFor(rules, n);
  if (choice.preset === 'custom' && choice.roles) {
    const roles = { ...Object.fromEntries(roleIds(rules).map((r) => [r, 0])), ...choice.roles };
    return { preset: 'custom', roles, draw: null, presets, problems: rules === 'one' ? nightProblems(roles, n) : roleProblems(roles, n), advice: rules === 'one' ? nightAdvice(roles) : roleAdvice(roles, n) };
  }
  const p = presets.find((x) => x.id === choice.preset) ?? presets[0];
  return { preset: p?.id ?? null, roles: p?.roles ?? null, draw: p?.draw ?? null, presets, advice: [], problems: p ? [] : [n < minFor(rules) ? 'few' : 'many'] };
}
/** The roles to deal: a random mix is drawn only when the match starts. */
export const rolesToDeal = (plan, n, rng) => (plan.draw === 'mix' ? mixRoles(n, rng) : plan.roles);
/** Where a hand-made match starts from: the current preset, or something sensible for a random one. */
export const customFrom = (rules, n, now) => ({ preset: 'custom', roles: { ...(now.roles ?? presetsFor(rules, n)[0].roles) } });
